import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  getOverview,
  listSamples,
  getSampleDetail,
  getParameterCatalog,
  getParameterByCode,
  getTimeline,
  getComparative,
  getLegislations,
  getLimits,
  getDashboardKpis,
  getFailingVerdicts,
  hasDemoData,
} from "./lib/data.mjs";
import { renderOverview } from "./pages/overview.mjs";
import { renderSamples } from "./pages/samples.mjs";
import { renderSampleDetail } from "./pages/sample_detail.mjs";
import { renderTimeline } from "./pages/timeline.mjs";
import { renderComparative } from "./pages/comparative.mjs";
import { renderLimits } from "./pages/limits.mjs";
import { renderReport } from "./pages/report.mjs";
import { buildSampleReport, ReportError, NO_TARGET_TOKENS } from "./lib/report.mjs";
import { errorPage, notFoundPage } from "./lib/html.mjs";
import { adminRoutes } from "./routes/admin.mjs";
import { renderNewAnalysis } from "./pages/new_analysis.mjs";
import { getWizardContext, validateAnalysis, createAnalysis } from "./lib/new_analysis.mjs";
import { isReadOnly } from "./lib/config.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const stylesCss = readFileSync(join(here, "public", "styles.css"), "utf8");
// ícones de elementos e íons (gerados por `npm run icons`): só nomes simples .svg
const ELEMENT_DIR = join(here, "public", "img", "elementos");
const ELEMENT_ICONS = new Map(
  (existsSync(ELEMENT_DIR) ? readdirSync(ELEMENT_DIR) : [])
    .filter((f) => /^[A-Za-z0-9_]+\.svg$/.test(f))
    .map((f) => [f, readFileSync(join(ELEMENT_DIR, f))]),
);

const IMAGES = new Map(
  ["icone_pagina.png", "unisenai_logo.png"].map((name) => [
    name,
    readFileSync(join(here, "public", "img", name)),
  ]),
);

const HTML = { "content-type": "text/html; charset=utf-8" };
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function html(body, status = 200) {
  return { status, headers: HTML, body };
}

function pickParameter(catalog, requested) {
  if (requested) {
    const hit = catalog.find(
      (p) => p.code.toLowerCase() === requested.toLowerCase(),
    );
    if (hit) return hit;
  }
  const score = (p) =>
    (p.result_count > 0 ? 4 : 0) +
    (p.limit_count > 0 ? 2 : 0) +
    Math.min(Number(p.result_count) || 0, 3) / 10;
  return [...catalog].sort((a, b) => score(b) - score(a))[0] || null;
}

export const routes = [
  {
    method: "GET",
    path: "/",
    handler: async ({ query }) => {
      const [overview, kpis, samples, demo, failures] = await Promise.all([
        getOverview(),
        getDashboardKpis(),
        listSamples({ limit: 500 }),
        hasDemoData(),
        getFailingVerdicts().catch(() => []),
      ]);
      return html(
        renderOverview({
          overview,
          kpis,
          samples,
          demo,
          failures,
          period: query.get("periodo"),
        }),
      );
    },
  },
  {
    method: "GET",
    path: "/health",
    handler: async () => {
      const data = await getOverview();
      const payload = {
        ok: data.ok,
        checkedAt: new Date().toISOString(),
        latencyMs: data.latencyMs,
        connection: data.connection,
        serverVersion: data.serverVersion,
        counts: data.counts,
        countsSource: data.countsSource,
        migrations: data.migrations.map((m) => m.name),
        views: data.views,
        hasSamples: data.hasSamples,
        error: data.error,
      };
      return {
        status: data.ok ? 200 : 503,
        headers: JSON_HEADERS,
        body: JSON.stringify(payload, null, 2),
      };
    },
  },
  {
    method: "GET",
    path: "/styles.css",
    handler: () => ({
      status: 200,
      headers: { "content-type": "text/css; charset=utf-8" },
      body: stylesCss,
    }),
  },
  {
    method: "GET",
    path: "/img/elementos/:file",
    handler: ({ params }) => {
      const svg = ELEMENT_ICONS.get(params.file);
      if (!svg) return notFound("GET", `/img/elementos/${params.file}`);
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
        body: svg,
      };
    },
  },
  {
    method: "GET",
    path: "/img/:file",
    handler: ({ params }) => {
      const img = IMAGES.get(params.file);
      if (!img) return notFound("GET", `/img/${params.file}`);
      return { status: 200, headers: { "content-type": "image/png" }, body: img };
    },
  },
  {
    method: "GET",
    path: "/amostras",
    handler: async ({ query }) => {
      const samples = await listSamples({ limit: 500 });
      const filters = {
        state: query.get("estado") || "",
        matrix: query.get("matriz") || "",
      };
      return html(renderSamples({ samples, filters }));
    },
  },
  {
    method: "GET",
    path: "/amostras/:code",
    handler: async ({ params, query }) => {
      const detail = await getSampleDetail(params.code);
      if (!detail) {
        return html(
          errorPage(
            "Amostra não encontrada",
            `Nenhuma amostra com o código "${params.code}" existe no banco.`,
          ),
          404,
        );
      }
      const demo = Boolean(detail.sample.metadata?.demo);
      return html(renderSampleDetail(detail, { demo, fresh: query.get("nova") === "1" }));
    },
  },
  {
    // PRO-19 / PRO-5 §3 — relatório por amostra. A lei vinculante é parâmetro
    // de renderização (`?lei=<codigo>`), nunca uma coluna do esquema (§5.2).
    method: "GET",
    path: "/amostras/:code/relatorio",
    handler: async ({ params, query }) => {
      const raw = query.get("lei");
      const target =
        raw === null
          ? undefined
          : NO_TARGET_TOKENS.has(raw.trim().toLowerCase())
            ? null
            : raw;
      let report;
      try {
        report = await buildSampleReport(params.code, { target });
      } catch (err) {
        if (err instanceof ReportError) {
          return html(errorPage("Relatório não emitido", err.message), err.status);
        }
        throw err;
      }
      if (!report) {
        return html(
          errorPage(
            "Amostra não encontrada",
            `Nenhuma amostra com o código "${params.code}" existe no banco.`,
          ),
          404,
        );
      }
      return html(renderReport(report));
    },
  },
  {
    method: "GET",
    path: "/resultados",
    handler: async ({ query }) => {
      const catalog = (await getParameterCatalog()).filter(
        (p) => p.result_count > 0 || p.limit_count > 0,
      );
      const requested = query.get("param");
      const picked = requested
        ? catalog.find((p) => p.code.toLowerCase() === requested.toLowerCase()) ||
          (await getParameterByCode(requested))
        : pickParameter(catalog, null);
      if (!picked) {
        if (requested) {
          return html(
            errorPage(
              "Parâmetro não encontrado",
              `Nenhum parâmetro com o código "${requested}" no catálogo.`,
            ),
            404,
          );
        }
      }
      if (!picked) {
        return html(
          errorPage(
            "Sem parâmetros",
            "Nenhum parâmetro com resultados ou limites foi encontrado. Carregue dados para explorar o dashboard.",
          ),
          404,
        );
      }
      const timeline = await getTimeline(picked.code);
      if (!timeline) {
        return html(
          errorPage("Parâmetro não encontrado", `Nenhum parâmetro com o código "${picked.code}".`),
          404,
        );
      }
      return html(renderTimeline({ timeline, catalog, selectedCode: picked.code }));
    },
  },
  {
    method: "GET",
    path: "/comparativo",
    handler: async ({ query }) => {
      const all = await getParameterCatalog();
      const catalog = all.filter((p) => p.limit_count > 0 || p.result_count > 0);
      const requested = query.get("param");
      let picked = requested
        ? catalog.find((p) => p.code.toLowerCase() === requested.toLowerCase()) ||
          (await getParameterByCode(requested))
        : pickParameter(catalog, null);
      if (!picked) {
        return html(
          errorPage(
            "Sem parâmetros",
            "Nenhum parâmetro com limites ou resultados foi encontrado no catálogo.",
          ),
          404,
        );
      }
      // B: o pedido, ou o parâmetro com mais resultados que não seja o A
      const requestedB = query.get("param2");
      const pickedB =
        (requestedB &&
          (catalog.find((p) => p.code.toLowerCase() === requestedB.toLowerCase()) ||
            (await getParameterByCode(requestedB)))) ||
        [...catalog]
          .filter((p) => p.code !== picked.code)
          .sort((x, y) => (y.result_count || 0) - (x.result_count || 0))[0] ||
        picked;
      const [a, b] = await Promise.all([
        getComparative(picked.code),
        getComparative(pickedB.code),
      ]);
      if (!a || !b) {
        return html(
          errorPage("Parâmetro não encontrado", `Nenhum parâmetro com o código "${picked.code}".`),
          404,
        );
      }
      return html(renderComparative({ a, b, catalog }));
    },
  },
  {
    method: "GET",
    path: "/limites",
    handler: async ({ query }) => {
      const [laws, catalog] = await Promise.all([
        getLegislations(),
        getParameterCatalog({ onlyWithLimits: true }),
      ]);
      const selectedLaw = query.get("lei") || null;
      const selectedParam = query.get("param") || null;
      const { rows, statsByLaw } = await getLimits({
        lawCode: selectedLaw,
        parameterCode: selectedParam,
      });
      return html(
        renderLimits({
          rows,
          statsByLaw,
          laws,
          selectedLaw,
          selectedParam,
        }),
      );
    },
  },
  {
    // assistente de cadastro guiado (amostra + resultados + vereditos)
    method: "GET",
    path: "/nova-analise",
    handler: async () => {
      const ctx = await getWizardContext();
      return html(renderNewAnalysis({ ctx, readOnly: isReadOnly() }));
    },
  },
  {
    method: "POST",
    path: "/nova-analise",
    handler: async ({ body }) => {
      const ctx = await getWizardContext();
      const values = body || {};
      if (isReadOnly()) {
        return html(
          renderNewAnalysis({
            ctx,
            values,
            readOnly: true,
            errors: [{ step: 4, message: "Modo somente leitura (READ_ONLY=1): o registro está desativado." }],
          }),
          403,
        );
      }
      const { input, errors } = validateAnalysis(values, ctx);
      if (errors.length) return html(renderNewAnalysis({ ctx, values, errors }), 422);
      const code = await createAnalysis(input, ctx);
      return {
        status: 303,
        headers: { location: `/amostras/${encodeURIComponent(code)}?nova=1` },
        body: "",
      };
    },
  },
  ...adminRoutes,
];

export function matchRoute(method, pathname) {
  for (const route of routes) {
    if (route.method !== method) continue;
    const params = matchPath(route.path, pathname);
    if (params) return { route, params };
  }
  return null;
}

function matchPath(pattern, pathname) {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;
  const params = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const p = patternParts[i];
    if (p.startsWith(":")) {
      params[p.slice(1)] = decodeURIComponent(pathParts[i]);
    } else if (p !== pathParts[i]) {
      return null;
    }
  }
  return params;
}

export function notFound(method, pathname) {
  return html(notFoundPage(method, pathname), 404);
}

export function internalError(err) {
  console.error("[web] handler error:", err);
  return html(
    errorPage("Erro no servidor", err.message || "falha interna"),
    500,
  );
}
