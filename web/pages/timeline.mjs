import { escapeHtml, badge, table, layout, notice, parameterOptions } from "../lib/html.mjs";
import {
  formatDateTime,
  formatNumber,
  matrixLabel,
  verdictLabel,
  verdictKind,
  limitPhrase,
} from "../lib/format.mjs";
import { elementIcon } from "../lib/elements.mjs";
import { timeChart, SERIES_COLORS } from "../lib/chart.mjs";

function parameterForm(catalog, selected) {
  const options = parameterOptions(
    catalog,
    selected,
    (p) =>
      `${escapeHtml(p.name)} (${escapeHtml(p.unit || "s/un")})${p.result_count ? ` — ${p.result_count} resultado(s)` : ""}`,
  );
  if (!catalog.length) return "";
  return `<form class="filters" method="get" action="/resultados">
    <label>Parâmetro
      <select name="param">${options}</select>
    </label>
    <button type="submit">Traçar</button>
  </form>`;
}

function thresholdsFromLimits(limits) {
  const out = [];
  const add = (kind, value, ll) => {
    // limite com conversão pendente (valor canônico nulo) não vira linha no gráfico
    if (value === null || value === undefined || value === "") return;
    out.push({
      y: Number(value),
      kind,
      head: `${kind === "max" ? "máx" : "mín"} ${formatNumber(value)} ${ll.unit || ""}`.trim(),
      law: ll.law_short_name,
    });
  };
  for (const ll of limits) {
    if (ll.limit_kind === "max") add("max", ll.limit_value, ll);
    else if (ll.limit_kind === "min") add("min", ll.limit_value, ll);
    else if (ll.limit_kind === "range") {
      add("max", ll.limit_upper, ll);
      add("min", ll.limit_lower, ll);
    }
  }
  return out;
}

/** Mesma regra de limit_applies_to_matrix() no banco: 'any' vale para todas as matrizes. */
export const appliesTo = (ll, matrix) =>
  !ll.applies_to_matrix || ll.applies_to_matrix === "any" || ll.applies_to_matrix === matrix;

/**
 * Um gráfico por matriz (água superficial, tratada…): cada matriz tem seus
 * próprios limites, então misturar tudo numa linha só desenhava limites de
 * água tratada sobre amostras de rio. Dentro do gráfico, uma linha por ponto
 * de coleta; pontos vermelhos = reprovaram em alguma lei.
 */
export function matrixCharts({ numeric, limits, verdicts, parameter }) {
  if (!numeric.length) return "";
  const badSamples = new Set(
    verdicts.filter((v) => v.verdict === "non_compliant").map((v) => v.sample_code),
  );
  // indeterminado = nenhuma reprovação, mas pelo menos uma lei sem como julgar
  const unknownSamples = new Set(
    verdicts
      .filter((v) => v.verdict === "indeterminate" && !badSamples.has(v.sample_code))
      .map((v) => v.sample_code),
  );
  const verdictsBySample = new Map(
    verdicts.map((v) => [`${v.sample_code}|${v.law_short_name}`, v.verdict]),
  );
  const times = numeric.map((r) => new Date(r.collected_at).getTime());
  const tRange = [Math.min(...times), Math.max(...times)];

  const pointColor = new Map();
  for (const r of numeric) {
    if (!pointColor.has(r.point_name)) {
      pointColor.set(r.point_name, SERIES_COLORS[pointColor.size % SERIES_COLORS.length]);
    }
  }

  const matrices = [...new Set(numeric.map((r) => r.matrix))];
  return matrices
    .map((m) => {
      const rows = numeric.filter((r) => r.matrix === m);
      const byPoint = new Map();
      for (const r of rows) {
        if (!byPoint.has(r.point_name)) byPoint.set(r.point_name, []);
        byPoint.get(r.point_name).push(r);
      }
      const mLimits = limits.filter((ll) => appliesTo(ll, m));
      const unit = parameter.unit || "";
      const series = [...byPoint].map(([name, rs]) => ({
        name,
        color: pointColor.get(name),
        points: rs.map((r) => {
          const bad = badSamples.has(r.sample_code);
          const unknown = unknownSamples.has(r.sample_code);
          const value = `${formatNumber(r.value_numeric)} ${r.unit || unit}`.trim();
          // uma linha por lei que vale para esta matriz: limite + veredito desta amostra
          const laws = mLimits.map((ll) => {
            const v = verdictsBySample.get(`${r.sample_code}|${ll.law_short_name}`);
            return {
              law: ll.law_short_name,
              limit: limitPhrase(ll),
              verdict: v ? verdictLabel(v) : "sem veredito",
              kind: v ? verdictKind(v) : "neutral",
            };
          });
          return {
            t: r.collected_at,
            y: Number(r.value_numeric),
            bad,
            unknown,
            href: `/amostras/${encodeURIComponent(r.sample_code)}`,
            label: `${r.sample_code} · ${name} · ${formatDateTime(r.collected_at)} · ${value}${bad ? " · fora do limite" : ""}`,
            tip: {
              title: r.sample_code,
              value,
              status: bad ? "Fora do limite" : unknown ? "Indeterminado" : "Dentro dos limites",
              bad,
              unknown,
              rows: [
                ["Ponto", name],
                ["Coleta", formatDateTime(r.collected_at)],
                ["Matriz", matrixLabel(r.matrix)],
              ],
              laws,
            },
          };
        }),
      }));
      const thresholds = thresholdsFromLimits(mLimits);
      const svg = timeChart({ series, thresholds, yUnit: parameter.unit || "", tRange });
      const legend = series
        .map(
          (s) =>
            `<li><span class="legend-line" style="background:${s.color}"></span>${escapeHtml(s.name)}</li>`,
        )
        .join("");
      const outCount = rows.filter((r) => badSamples.has(r.sample_code)).length;
      const lawsNote = mLimits.length
        ? `Limites: ${mLimits
            .map((ll) => {
              const phrase = limitPhrase(ll);
              return `${escapeHtml(ll.law_short_name)} (${phrase && phrase !== "—" ? escapeHtml(phrase) : "sem valor numérico — não entra no gráfico"})`;
            })
            .join(" · ")}`
        : "Nenhuma lei carregada tem limite para esta matriz.";
      return `<div class="chart-panel">
        <div class="chart-panel-head">
          <h4>${escapeHtml(matrixLabel(m))}</h4>
          <span class="muted small">${rows.length} resultado(s)${outCount ? ` · <strong class="text-bad">${outCount} fora do limite</strong>` : ""}</span>
        </div>
        <ul class="chart-legend">${legend}<li><span class="legend-dot"></span>fora do limite</li>${
          rows.some((r) => unknownSamples.has(r.sample_code))
            ? `<li><span class="legend-dot legend-dot-unknown"></span>indeterminado</li>`
            : ""
        }</ul>
        <div class="chart-wrap">${svg}</div>
        <p class="muted small chart-panel-note">${lawsNote}</p>
      </div>`;
    })
    .join("");
}

export function renderTimeline({ timeline, catalog, selectedCode }) {
  const { parameter, results, limits, verdicts } = timeline;

  const numeric = results.filter(
    (r) => r.value_numeric !== null && r.value_numeric !== undefined,
  );
  const chart = matrixCharts({ numeric, limits, verdicts, parameter });

  // limites de matrizes sem nenhuma amostra: avisados à parte, fora dos gráficos
  const presentMatrices = new Set(numeric.map((r) => r.matrix));
  const unused = limits.filter(
    (ll) =>
      ll.applies_to_matrix &&
      ll.applies_to_matrix !== "any" &&
      !presentMatrices.has(ll.applies_to_matrix),
  );
  const limitLegend = !limits.length
    ? `<p class="muted">Nenhum limite carregado para este parâmetro.</p>`
    : unused.length
      ? `<p class="muted small">Sem amostras para comparar: ${unused
          .map(
            (ll) =>
              `${escapeHtml(ll.law_short_name)} — ${escapeHtml(limitPhrase(ll))} (${escapeHtml(matrixLabel(ll.applies_to_matrix))})`,
          )
          .join(" · ")}</p>`
      : "";

  const verdictBySampleLaw = new Map(
    verdicts.map((v) => [`${v.sample_code}|${v.law_code}`, v]),
  );

  const body = `
<section>
  <h2>Resultados ao longo do tempo</h2>
  <p class="muted">Um gráfico por matriz, cada um só com os limites que valem para ela; uma linha por ponto de coleta. Passe o mouse sobre um ponto para ver a amostra.</p>
  ${parameterForm(catalog, selectedCode)}
</section>

<section>
  <h3 class="param-title">${elementIcon(parameter.code, { size: 34 })}${escapeHtml(parameter.name)} <span class="muted">· ${escapeHtml(parameter.category)} · ${escapeHtml(parameter.unit || "sem unidade")}</span></h3>
  ${
    chart
      ? chart
      : notice({
          tone: "warn",
          title: "Sem valores numéricos para traçar.",
          body: "Este parâmetro ainda não tem resultados no banco. Carregue dados (<code>npm run demo:seed</code>) ou cadastre ensaios pela interface de CRUD.",
        })
  }
  ${limitLegend}
</section>

<section>
  <h2>Valores medidos (${results.length})</h2>
  ${table({
    head: ["Amostra", "Coleta", "Ponto", "Matriz", "Valor", "Veredito"],
    empty: "Nenhum resultado para este parâmetro.",
    rows: results.map((r) => {
      const lawChips = limits
        .map((ll) => {
          const v = verdictBySampleLaw.get(`${r.sample_code}|${ll.law_code}`);
          if (!v) return "";
          return `<span class="law-chip">${escapeHtml(ll.law_short_name)} ${badge(verdictKind(v.verdict), verdictLabel(v.verdict))}</span>`;
        })
        .filter(Boolean)
        .join(" ");
      return [
        `<a class="sample-code" href="/amostras/${encodeURIComponent(r.sample_code)}">${escapeHtml(r.sample_code)}</a>`,
        formatDateTime(r.collected_at),
        escapeHtml(r.point_name),
        matrixLabel(r.matrix),
        `<strong>${formatNumber(r.value_numeric)}</strong> <span class="unit">${escapeHtml(r.unit || parameter.unit || "")}</span>${r.censored ? ` <span class="muted">(${escapeHtml(r.censored)})</span>` : ""}`,
        lawChips || `<span class="muted">—</span>`,
      ];
    }),
  })}
</section>

<p><a href="/comparativo?param=${encodeURIComponent(selectedCode)}">Ver este parâmetro em todas as legislações →</a></p>`;

  return layout({
    title: `Projeto IST — ${parameter.name} no tempo`,
    active: "timeline",
    body,
  });
}
