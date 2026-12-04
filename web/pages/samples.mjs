import { escapeHtml, badge, table, layout, helpTip } from "../lib/html.mjs";
import {
  formatDateTime,
  matrixLabel,
  sampleStatusLabel,
  verdictLabel,
} from "../lib/format.mjs";
import { stateBadge, stateTone, lawHeads, lawCells, dateTimeCell } from "./overview.mjs";

const STATE_OPTIONS = [
  ["", "Todas"],
  ["compliant", "Conforme"],
  ["non_compliant", "Não conforme"],
  ["indeterminate", "Indeterminado"],
  ["not_evaluated", "Não avaliado"],
  ["no_limit", "Sem limite aplicável"],
  ["empty", "Sem resultados"],
];

const MATRIX_OPTIONS = [
  ["", "Todas"],
  ["surface", "Água superficial"],
  ["tap", "Água tratada/consumo"],
  ["ground", "Água subterrânea"],
  ["effluent", "Efluentes"],
  ["marine", "Água marinha"],
  ["precipitation", "Precipitação"],
  ["other", "Outra"],
];

function filterForm({ state = "", matrix = "" } = {}) {
  const options = (list, selected) =>
    list
      .map(
        ([value, label]) =>
          `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`,
      )
      .join("");
  return `<form class="filters" method="get" action="/amostras">
    <label>Situação
      <select name="estado">${options(STATE_OPTIONS, state)}</select>
    </label>
    <label>Matriz
      <select name="matriz">${options(MATRIX_OPTIONS, matrix)}</select>
    </label>
    <button type="submit">Filtrar</button>
    <a class="button-link" href="/amostras">Limpar</a>
  </form>`;
}

function breakdown(samples) {
  const counts = {};
  for (const s of samples) counts[s.state] = (counts[s.state] || 0) + 1;
  const order = [
    "compliant",
    "non_compliant",
    "indeterminate",
    "not_evaluated",
    "no_limit",
    "empty",
  ];
  const items = order
    .filter((k) => counts[k])
    .map(
      (k) =>
        `<li class="tally tally-${stateTone(k) || "neutral"}"><span class="tally-dot"></span><strong>${counts[k]}</strong> ${escapeHtml(verdictLabel(k).toLowerCase())}</li>`,
    );
  if (!items.length) return "";
  return `<ul class="tally-list">${items.join("")}</ul>`;
}

export function renderSamples({ samples, filters }) {
  const rows = samples.filter((s) => {
    if (filters.state && s.state !== filters.state) return false;
    if (filters.matrix && s.matrix !== filters.matrix) return false;
    return true;
  });

  const body = `
<section>
  <div class="section-head">
    <h2>Amostras <span class="muted">(${rows.length} de ${samples.length})</span></h2>
    ${helpTip(
      `<strong>Como ler a coluna Situação:</strong> o veredito é calculado por legislação a partir da vista <code>v_sample_compliance_summary</code> e depois consolidado por amostra (pior veredito vence). <em>Sem limite</em> significa que nenhuma lei carregada se aplica à matriz/data da amostra.`,
      "Como ler a coluna Situação",
      { align: "right" },
    )}
  </div>
  ${filterForm(filters)}
  ${table({
    toolbar: breakdown(rows),
    rowLinks: rows.map((s) => `/amostras/${encodeURIComponent(s.code)}`),
    head: [
      "Amostra",
      "Ponto de coleta",
      "Coleta",
      "Matriz",
      "Analista",
      "Status",
      "Situação",
      ...lawHeads(rows),
    ],
    sortable: true,
    empty: "Nenhuma amostra corresponde ao filtro (ou nenhuma amostra carregada).",
    rows: rows.map((s) => [
      `<a class="sample-code" href="/amostras/${encodeURIComponent(s.code)}">${escapeHtml(s.code)}</a>`,
      `<span class="cell-trunc" title="${escapeHtml(`${s.point_name} (${s.point_code})`)}">${escapeHtml(s.point_name)}</span>`,
      dateTimeCell(s.collected_at),
      `<span class="cell-trunc cell-trunc-sm" title="${escapeHtml(matrixLabel(s.matrix))}">${escapeHtml(matrixLabel(s.matrix))}</span>`,
      s.analysts
        ? `<span class="analyst">${escapeHtml(s.analysts)}</span>`
        : `<span class="analyst analyst-none">não informado</span>`,
      badge(
        s.status === "reported" ? "info" : s.status === "void" ? "bad" : "neutral",
        sampleStatusLabel(s.status),
      ),
      stateBadge(s.state),
      ...lawCells(s.perLaw, lawHeads(rows).length),
    ]),
  })}
</section>`;

  return layout({
    title: "Projeto IST — amostras",
    active: "samples",
    body,
  });
}
