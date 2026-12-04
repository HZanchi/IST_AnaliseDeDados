import { escapeHtml, badge, table, layout, parameterOptions } from "../lib/html.mjs";
import {
  formatDateTime,
  formatNumber,
  matrixLabel,
  verdictLabel,
  verdictKind,
  limitKindLabel,
  limitTierLabel,
  basisLabel,
  conversionLabel,
  canonicalMissing,
  limitPhrase,
} from "../lib/format.mjs";
import { elementIcon } from "../lib/elements.mjs";
import { matrixCharts, appliesTo } from "./timeline.mjs";

/* ------------------------------------------------------------------ */
/* formulário: parâmetro A × parâmetro B                               */
/* ------------------------------------------------------------------ */

function paramSelect(name, catalog, selected) {
  const label = (p) =>
    `${escapeHtml(p.name)}${Number(p.result_count) ? ` — ${p.result_count} resultado(s)` : ""}`;
  return `<select name="${name}">${parameterOptions(catalog, selected, label)}</select>`;
}

function compareForm(catalog, codeA, codeB) {
  if (!catalog.length) return "";
  return `<form class="filters cmp-form" method="get" action="/comparativo">
    <label>Parâmetro ${paramSelect("param", catalog, codeA)}</label>
    <a class="cmp-swap" href="/comparativo?param=${encodeURIComponent(codeB)}&amp;param2=${encodeURIComponent(codeA)}" title="Inverter os lados" aria-label="Inverter os lados">⇄</a>
    <label>Comparar com ${paramSelect("param2", catalog, codeB)}</label>
    <button type="submit">Comparar</button>
  </form>`;
}

/* ------------------------------------------------------------------ */
/* blocos de uma coluna                                                */
/* ------------------------------------------------------------------ */

const SEVERITY = { non_compliant: 3, indeterminate: 2, compliant: 1 };

/** Pior veredito de cada amostra para este parâmetro (regra do roll-up). */
function worstBySample(verdicts) {
  const out = new Map();
  for (const v of verdicts) {
    const cur = out.get(v.sample_code);
    if (!cur || (SEVERITY[v.verdict] || 0) > (SEVERITY[cur] || 0)) out.set(v.sample_code, v.verdict);
  }
  return out;
}

function summaryStats({ results, verdicts, parameter }) {
  const numeric = results.filter((r) => r.value_numeric !== null && r.value_numeric !== undefined);
  const worst = worstBySample(verdicts);
  const bad = [...worst.values()].filter((v) => v === "non_compliant").length;
  const last = numeric[0]; // resultados vêm do mais recente para o mais antigo
  const unit = parameter.unit || "";
  const item = (value, label, tone = "") =>
    `<div class="cmp-stat${tone ? ` cmp-stat-${tone}` : ""}"><strong>${value}</strong><span>${label}</span></div>`;
  return `<div class="cmp-stats">
    ${item(results.length, "resultados")}
    ${item(bad, "amostras fora do limite", bad ? "bad" : "ok")}
    ${item(
      last ? `${formatNumber(last.value_numeric)} <small>${escapeHtml(last.unit || unit)}</small>` : "—",
      last ? `último · ${escapeHtml(formatDateTime(last.collected_at).slice(0, 10))}` : "sem valor numérico",
    )}
  </div>`;
}

/**
 * Uma linha por lei: o limite e uma barra com o pior valor medido nas
 * amostras a que esse limite se aplica (mesma matriz). Passou do limite = vermelho.
 */
function limitGauges({ limits, results, parameter }) {
  if (!limits.length) {
    return `<div class="empty">Nenhuma legislação carregada tem limite para este parâmetro.</div>`;
  }
  const numeric = results.filter((r) => r.value_numeric !== null && r.value_numeric !== undefined);
  const rows = limits.map((ll) => {
    const scope =
      ll.applies_to_matrix === "any" ? "todas as matrizes" : matrixLabel(ll.applies_to_matrix);
    const head = `<div class="gauge-head">
        <span class="gauge-law">${escapeHtml(ll.law_short_name)}</span>
        <span class="gauge-scope">${escapeHtml(scope)}</span>
        <strong class="gauge-limit">${escapeHtml(limitPhrase(ll))}</strong>
      </div>`;

    const values = numeric
      .filter((r) => appliesTo(ll, r.matrix))
      .map((r) => Number(r.value_numeric));
    const unit = ll.unit || parameter.unit || "";
    const kind = ll.limit_kind;
    const numericLimit =
      !canonicalMissing(ll) &&
      ((kind === "max" || kind === "min") ? ll.limit_value !== null : kind === "range");

    if (!numericLimit) {
      return `<li class="gauge">${head}<p class="gauge-note">${
        kind === "text" ? "Limite descritivo, sem valor numérico para comparar." : "Valor canônico pendente de conferência."
      }</p></li>`;
    }
    if (!values.length) {
      return `<li class="gauge">${head}<p class="gauge-note">Nenhuma amostra desta matriz.</p></li>`;
    }

    // pior caso: o maior valor contra um máximo, o menor contra um mínimo
    const maxV = Math.max(...values);
    const minV = Math.min(...values);
    let ratio, worstV, out, text;
    if (kind === "max" || kind === "range") {
      const lim = Number(kind === "max" ? ll.limit_value : ll.limit_upper);
      worstV = maxV;
      ratio = lim > 0 ? maxV / lim : maxV > 0 ? 2 : 0;
      out = maxV > lim;
    }
    if (kind === "min" || (kind === "range" && !out)) {
      const lim = Number(kind === "min" ? ll.limit_value : ll.limit_lower);
      if (kind === "min" || minV < lim) {
        worstV = minV;
        ratio = minV > 0 ? lim / minV : 2;
        out = minV < lim;
      }
    }
    const pct = Math.round(ratio * 100);
    // a barra vai até 200% do limite; o traço vertical marca 100%
    const width = Math.min(ratio / 2, 1) * 100;
    text = out
      ? `pior valor <strong>${formatNumber(worstV)} ${escapeHtml(unit)}</strong> — ${kind === "min" ? "abaixo" : "acima"} do limite${pct >= 200 ? ` (${pct}% dele)` : ""}`
      : `pior valor <strong>${formatNumber(worstV)} ${escapeHtml(unit)}</strong> — dentro do limite`;
    return `<li class="gauge${out ? " gauge-out" : ""}">${head}
      <div class="gauge-track" title="${escapeHtml(`${pct}% do limite`)}">
        <span class="gauge-fill" style="width:${width.toFixed(1)}%"></span>
        <span class="gauge-mark"></span>
      </div>
      <p class="gauge-note">${text} · ${values.length} amostra(s)</p>
    </li>`;
  });
  return `<ul class="gauges">${rows.join("")}</ul>`;
}

/** Parâmetro sem nenhuma medição: um aviso só, com os limites em lista compacta. */
function notMeasured({ parameter, limits }) {
  const lawList = limits.length
    ? `<ul class="nm-limits">${limits
        .map(
          (ll) =>
            `<li><span class="nm-law">${escapeHtml(ll.law_short_name)}</span><span class="nm-scope">${escapeHtml(
              ll.applies_to_matrix === "any" ? "todas as matrizes" : matrixLabel(ll.applies_to_matrix),
            )}</span><strong>${escapeHtml(limitPhrase(ll))}</strong></li>`,
        )
        .join("")}</ul>`
    : `<p class="muted small">Nenhuma legislação carregada tem limite para este parâmetro.</p>`;
  return `<div class="not-measured">
    <p class="nm-title">${escapeHtml(parameter.name)} ainda não foi medido em nenhuma amostra.</p>
    <p class="muted small">Assim que houver resultados, aparecem aqui o pior valor contra cada limite e o gráfico no tempo. Limites cadastrados:</p>
    ${lawList}
  </div>`;
}

function technicalDetails({ parameter, limits }) {
  const meta = table({
    head: ["Campo", "Valor"],
    rows: [
      ["Código", `<code>${escapeHtml(parameter.code)}</code>`],
      ["Tipo", escapeHtml(parameter.data_type)],
      ["Limite de detecção", escapeHtml(formatNumber(parameter.detection_limit))],
      [
        "Faixa ideal (informativa)",
        parameter.ideal_range_lower !== null && parameter.ideal_range_lower !== undefined
          ? `${formatNumber(parameter.ideal_range_lower)} – ${formatNumber(parameter.ideal_range_upper)} ${escapeHtml(parameter.unit || "")}`
          : "—",
      ],
      ["Sinônimos", parameter.synonyms?.length ? parameter.synonyms.map(escapeHtml).join(", ") : "—"],
      ["Método", parameter.method_reference ? escapeHtml(parameter.method_reference) : "—"],
    ],
  });
  const lawTable = limits.length
    ? table({
        head: ["Lei", "Publicado", "Normalizado", "Conversão", "Citação"],
        rows: limits.map((ll) => [
          `${escapeHtml(ll.law_short_name)}<br><span class="muted small">${escapeHtml(limitKindLabel(ll.limit_kind))} · ${escapeHtml(limitTierLabel(ll.limit_tier))} · ${escapeHtml(basisLabel(ll.basis))}</span>`,
          escapeHtml(publishedPhrase(ll)),
          canonicalMissing(ll) ? badge("warn", "pendente") : escapeHtml(canonicalPhrase(ll)),
          conversionChip(ll),
          `<span class="small">${escapeHtml(ll.citation || "—")}</span>`,
        ]),
      })
    : "";
  return `<details class="collapse cmp-details">
    <summary>Ficha técnica, conversões e citações</summary>
    ${parameter.description ? `<p class="muted small">${escapeHtml(parameter.description)}</p>` : ""}
    ${meta}
    ${lawTable}
  </details>`;
}

function column(letter, comparative) {
  const { parameter, limits, results, verdicts } = comparative;
  const numeric = [...results]
    .filter((r) => r.value_numeric !== null && r.value_numeric !== undefined)
    .reverse(); // gráfico em ordem cronológica
  const charts = matrixCharts({ numeric, limits, verdicts, parameter });
  return `<article class="cmp-col cmp-col-${letter.toLowerCase()}">
    <header class="cmp-head">
      <div>
        <h3 class="param-title">${elementIcon(parameter.code, { size: 30 })}${escapeHtml(parameter.name)}</h3>
        <span class="muted small">${escapeHtml(parameter.category)} · ${escapeHtml(parameter.unit || "sem unidade")}</span>
      </div>
      <a class="cmp-link small" href="/resultados?param=${encodeURIComponent(parameter.code)}">série completa →</a>
    </header>
    ${
      results.length
        ? `${summaryStats(comparative)}
    <h4 class="cmp-sub">Limite × pior valor medido</h4>
    ${limitGauges(comparative)}
    <h4 class="cmp-sub">No tempo</h4>
    ${charts || `<div class="empty">Os resultados deste parâmetro não são numéricos — não há o que traçar.</div>`}`
        : notMeasured(comparative)
    }
    ${technicalDetails(comparative)}
  </article>`;
}

/* ------------------------------------------------------------------ */
/* tabela conjunta: mesma amostra, A e B lado a lado                    */
/* ------------------------------------------------------------------ */

function valueCell(r, verdict, unit) {
  if (!r) return `<span class="muted">—</span>`;
  const v =
    r.value_numeric !== null && r.value_numeric !== undefined
      ? formatNumber(r.value_numeric)
      : escapeHtml(r.value_text || "—");
  const tone = verdict ? verdictKind(verdict) : "";
  return `<span class="cmp-val${tone ? ` cmp-val-${tone}` : ""}">${v} <small>${escapeHtml(r.unit || unit || "")}</small></span>${
    verdict ? ` ${badge(verdictKind(verdict), verdictLabel(verdict))}` : ""
  }`;
}

function pairedTable(a, b) {
  const byA = new Map(a.results.map((r) => [r.sample_code, r]));
  const byB = new Map(b.results.map((r) => [r.sample_code, r]));
  const wA = worstBySample(a.verdicts);
  const wB = worstBySample(b.verdicts);
  const codes = [...new Set([...byA.keys(), ...byB.keys()])];
  const rows = codes
    .map((code) => byA.get(code) || byB.get(code))
    .sort((x, y) => new Date(y.collected_at) - new Date(x.collected_at))
    .map((r) => [
      `<a class="sample-code" href="/amostras/${encodeURIComponent(r.sample_code)}">${escapeHtml(r.sample_code)}</a>`,
      formatDateTime(r.collected_at),
      `<span class="cell-wrap">${escapeHtml(r.point_name)}</span>`,
      valueCell(byA.get(r.sample_code), wA.get(r.sample_code), a.parameter.unit),
      valueCell(byB.get(r.sample_code), wB.get(r.sample_code), b.parameter.unit),
    ]);
  return table({
    head: [
      "Amostra",
      "Coleta",
      "Ponto",
      escapeHtml(a.parameter.name),
      escapeHtml(b.parameter.name),
    ],
    rows,
    sortable: true,
    empty: "Nenhum dos dois parâmetros tem resultados medidos.",
  });
}

/* ------------------------------------------------------------------ */

export function renderComparative({ a, b, catalog }) {
  const same = a.parameter.code === b.parameter.code;
  const body = `
<section>
  <h2>Comparativo de parâmetros</h2>
  <p class="muted">Escolha dois parâmetros para ver lado a lado: limites de cada lei, o pior valor medido contra cada limite e a evolução no tempo.</p>
  ${compareForm(catalog, a.parameter.code, b.parameter.code)}
</section>

<div class="cmp-grid">
  ${column("A", a)}
  ${same ? `<article class="cmp-col"><div class="empty">Escolha um parâmetro B diferente do A.</div></article>` : column("B", b)}
</div>

${
  same
    ? ""
    : `<section>
  <h2>Mesma amostra, lado a lado <span class="h2-hint">clique no título de uma coluna para ordenar</span></h2>
  ${pairedTable(a, b)}
</section>`
}`;

  return layout({
    title: `Projeto IST — ${a.parameter.name} × ${b.parameter.name}`,
    active: "comparative",
    body,
  });
}

/* ------------------------------------------------------------------ */

function conversionChip(limit) {
  const status = limit.conversion_status || "exact";
  const tone = status === "ambiguous" ? "bad" : status === "converted" ? "warn" : "ok";
  const note = limit.conversion_note
    ? `<div class="muted small">${escapeHtml(limit.conversion_note)}</div>`
    : "";
  return badge(tone, conversionLabel(status)) + note;
}

function publishedPhrase(ll) {
  const unit = ll.published_unit ? ` ${ll.published_unit}` : "";
  if (ll.limit_kind === "max") return `≤ ${formatNumber(ll.published_value)}${unit}`;
  if (ll.limit_kind === "min") return `≥ ${formatNumber(ll.published_value)}${unit}`;
  if (ll.limit_kind === "range") {
    return `${formatNumber(ll.published_lower)} – ${formatNumber(ll.published_upper)}${unit}`;
  }
  return ll.limit_text || "—";
}

function canonicalPhrase(ll) {
  const unit = ll.unit ? ` ${ll.unit}` : "";
  if (ll.limit_kind === "max") return `≤ ${formatNumber(ll.limit_value)}${unit}`;
  if (ll.limit_kind === "min") return `≥ ${formatNumber(ll.limit_value)}${unit}`;
  if (ll.limit_kind === "range") {
    return `${formatNumber(ll.limit_lower)} – ${formatNumber(ll.limit_upper)}${unit}`;
  }
  return ll.limit_text || "—";
}
