import {
  escapeHtml,
  badge,
  table,
  layout,
  stat,
  notice,
  helpTip,
} from "../lib/html.mjs";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  verdictLabel,
  verdictKind,
  matrixLabel,
  sampleStatusLabel,
} from "../lib/format.mjs";
import { elementIcon } from "../lib/elements.mjs";

function stateTone(state) {
  if (state === "compliant") return "ok";
  if (state === "non_compliant") return "bad";
  if (state === "not_evaluated") return "warn";
  return "neutral";
}

function stateBadge(state) {
  return badge(stateTone(state), verdictLabel(state));
}

/** Selos por legislação numa célula só (usado onde não há espaço para colunas). */
function lawBadges(perLaw) {
  const judged = (perLaw || []).filter((row) => row.sample_verdict !== "no_limit");
  if (!judged.length) return `<span class="muted">—</span>`;
  return judged
    .map(
      (row) => `<span class="law-chip" title="${escapeHtml(lawTitle(row))}">
          ${escapeHtml(row.legislation_short_name || row.legislation_code)} ${badge(stateTone(row.sample_verdict), verdictLabel(row.sample_verdict))}
        </span>`,
    )
    .join(" ");
}

function lawTitle(row) {
  return Number(row.verdict_count)
    ? `${row.legislation_short_name}: ${verdictLabel(row.sample_verdict)} (${Number(row.non_compliant_count)} não conformes de ${Number(row.verdict_count)})`
    : `${row.legislation_short_name}: ${verdictLabel(row.sample_verdict)}`;
}

/**
 * Uma coluna por legislação, na mesma ordem (por código) em todas as linhas,
 * para os selos ficarem alinhados. Lei sem limite aplicável à amostra = célula
 * vazia; o detalhe da amostra continua mostrando todas.
 */
function lawHeads(samples) {
  const first = samples.find((s) => s.perLaw && s.perLaw.length);
  return first
    ? first.perLaw.map(
        (row) => `<span class="law-head" title="${escapeHtml(row.legislation_code)}">${escapeHtml(row.legislation_short_name || row.legislation_code)}</span>`,
      )
    : ["Por legislação"];
}

function lawCells(perLaw, count) {
  const rows = perLaw || [];
  const cells = rows.map((row) =>
    row.sample_verdict === "no_limit"
      ? `<span class="law-none" title="${escapeHtml(`${row.legislation_short_name}: sem limite aplicável`)}"></span>`
      : `<span class="law-cell" title="${escapeHtml(lawTitle(row))}">${badge(stateTone(row.sample_verdict), verdictLabel(row.sample_verdict))}</span>`,
  );
  while (cells.length < count) cells.push("");
  return cells;
}

function recentSamplesTable(rows) {
  return table({
    head: [
      "Amostra",
      "Ponto de coleta",
      "Coleta",
      "Matriz",
      "Situação",
      ...lawHeads(rows),
    ],
    sortable: true,
    empty: "Nenhuma amostra carregada ainda.",
    rowLinks: rows.map((s) => `/amostras/${encodeURIComponent(s.code)}`),
    rows: rows.map((s) => [
      `<a class="sample-code" href="/amostras/${encodeURIComponent(s.code)}">${escapeHtml(s.code)}</a>`,
      `<span class="cell-trunc cell-trunc-lg" title="${escapeHtml(`${s.point_name} (${s.point_code})`)}">${escapeHtml(s.point_name)}</span>`,
      dateTimeCell(s.collected_at),
      `<span class="cell-trunc cell-trunc-lg" title="${escapeHtml(matrixLabel(s.matrix))}">${escapeHtml(matrixLabel(s.matrix))}</span>`,
      stateBadge(s.state),
      ...lawCells(s.perLaw, lawHeads(rows).length),
    ]),
  });
}

function limitPhrase(r) {
  const unit = r.limit_unit ? ` ${escapeHtml(r.limit_unit)}` : "";
  if (r.limit_kind === "max") return `≤ ${formatNumber(r.limit_value)}${unit}`;
  if (r.limit_kind === "min") return `≥ ${formatNumber(r.limit_value)}${unit}`;
  if (r.limit_kind === "range") return `${formatNumber(r.limit_lower)} – ${formatNumber(r.limit_upper)}${unit}`;
  return escapeHtml(r.limit_text || "—");
}

/** Reprovações agrupadas por parâmetro, em barras horizontais (pior primeiro). */
function failureBars(rows) {
  if (!rows.length) {
    return `<div class="empty">Nenhuma reprovação no período — todos os vereditos estão conformes ou indeterminados.</div>`;
  }
  const byParam = new Map();
  for (const r of rows) {
    const key = r.parameter_code;
    if (!byParam.has(key)) {
      byParam.set(key, { code: key, name: r.parameter_name, n: 0, samples: new Set(), laws: new Set() });
    }
    const g = byParam.get(key);
    g.n += 1;
    g.samples.add(r.sample_code);
    g.laws.add(r.legislation_short_name);
  }
  const groups = [...byParam.values()].sort(
    (a, b) => b.n - a.n || b.samples.size - a.samples.size || a.name.localeCompare(b.name, "pt-BR"),
  );
  const max = groups[0].n;
  return `<ol class="fail-bars">${groups
    .map((g) => {
      const pct = Math.max(4, Math.round((g.n / max) * 100));
      const laws = [...g.laws].sort().join(" · ");
      return `<li>
        <a class="fail-row" href="/resultados?param=${encodeURIComponent(g.code)}" title="Ver ${escapeHtml(g.name)} no tempo">
          <span class="fail-name">${elementIcon(g.code, { size: 22 })}${escapeHtml(g.name)}</span>
          <span class="fail-track"><span class="fail-fill" style="width:${pct}%"></span></span>
          <span class="fail-count"><strong>${g.n}</strong> reprovaç${g.n === 1 ? "ão" : "ões"} · ${g.samples.size} amostra${g.samples.size === 1 ? "" : "s"}</span>
          <span class="fail-laws" title="${escapeHtml(laws)}">${escapeHtml(laws)}</span>
        </a>
      </li>`;
    })
    .join("")}</ol>`;
}

/** Só os vereditos não conformes, com o que foi medido e o limite que estourou. */
function failuresTable(rows) {
  return table({
    head: ["Amostra", "Coleta", "Parâmetro", "Medido", "Limite", "Legislação"],
    sortable: true,
    empty: "Nenhuma reprovação no período.",
    rowLinks: rows.map((r) => `/amostras/${encodeURIComponent(r.sample_code)}`),
    rows: rows.map((r) => [
      `<a class="sample-code" href="/amostras/${encodeURIComponent(r.sample_code)}">${escapeHtml(r.sample_code)}</a>`,
      formatDateTime(r.collected_at),
      escapeHtml(r.parameter_name),
      r.value_numeric !== null && r.value_numeric !== undefined
        ? `<strong class="fail-value">${formatNumber(r.value_numeric)}</strong> <span class="unit">${escapeHtml(r.result_unit || "")}</span>`
        : escapeHtml(r.value_text || "—"),
      limitPhrase(r),
      escapeHtml(r.legislation_short_name),
    ]),
  });
}

function stateBreakdown(samples) {
  const counts = {};
  for (const s of samples) {
    counts[s.state] = (counts[s.state] || 0) + 1;
  }
  const order = [
    "compliant",
    "non_compliant",
    "indeterminate",
    "not_evaluated",
    "no_limit",
    "empty",
  ];
  const keys = order.filter((k) => counts[k]);
  if (!keys.length) {
    return `<div class="empty">Nenhuma amostra para resumir — carregue dados (reais ou de demonstração) para ver a conformidade.</div>`;
  }
  const total = keys.reduce((acc, k) => acc + counts[k], 0);
  const bad = counts.non_compliant || 0;
  const ok = counts.compliant || 0;
  const headline = `<strong>${ok} de ${total}</strong> amostra${total === 1 ? "" : "s"} conforme${ok === 1 ? "" : "s"}${
    bad ? ` · <span class="cc-bad">${bad} reprovaram</span> em pelo menos uma lei` : ""
  }`;
  // uma linha por situação: cor, nome, barra proporcional, quantidade e %;
  // a linha leva para a lista de amostras já filtrada
  const legend = keys
    .map((k) => {
      const pct = Math.round((counts[k] / total) * 100);
      return `<li>
        <a class="cc-row" href="/amostras?estado=${k}" title="Ver as amostras: ${escapeHtml(verdictLabel(k).toLowerCase())}">
          <span class="cc-dot" style="background:${DONUT_COLORS[k] || "#9ca3af"}"></span>
          <span class="cc-label">${escapeHtml(verdictLabel(k))}</span>
          <span class="cc-track"><span class="cc-fill" style="width:${pct}%;background:${DONUT_COLORS[k] || "#9ca3af"}"></span></span>
          <strong class="cc-count">${counts[k]}</strong>
          <span class="cc-pct">${pct}%</span>
        </a>
      </li>`;
    })
    .join("");
  return `<div class="compliance-card">
    ${complianceDonut(counts)}
    <div class="cc-body">
      <p class="cc-headline">${headline}</p>
      <ul class="cc-legend">${legend}</ul>
    </div>
  </div>`;
}

const DONUT_COLORS = {
  compliant: "var(--ok)",
  non_compliant: "var(--bad)",
  indeterminate: "#9ca3af",
  not_evaluated: "var(--warn)",
};

/** Rosca: fatia por situação; no centro, % de amostras conformes entre as julgadas. */
function complianceDonut(counts) {
  const keys = ["compliant", "non_compliant", "indeterminate", "not_evaluated"];
  const total = keys.reduce((acc, k) => acc + (counts[k] || 0), 0);
  if (!total) return "";
  const pct = Math.round(((counts.compliant || 0) / total) * 100);
  const r = 52;
  const c = 2 * Math.PI * r;
  const gap = total > 1 ? 3 : 0;
  let offset = 0;
  const arcs = keys
    .filter((k) => counts[k])
    .map((k) => {
      const len = (counts[k] / total) * c;
      const dash = Math.max(len - gap, 0.5);
      const arc = `<circle class="donut-arc" r="${r}" cx="70" cy="70" stroke="${DONUT_COLORS[k]}"
          stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}">
          <title>${escapeHtml(verdictLabel(k))}: ${counts[k]} de ${total}</title></circle>`;
      offset += len;
      return arc;
    })
    .join("");
  return `<figure class="donut" aria-label="${pct}% das amostras julgadas estão conformes">
    <svg viewBox="0 0 140 140" role="img">
      <circle r="${r}" cx="70" cy="70" class="donut-track"></circle>
      <g transform="rotate(-90 70 70)">${arcs}</g>
      <text x="70" y="68" class="donut-pct">${pct}%</text>
      <text x="70" y="88" class="donut-label">conformes</text>
    </svg>
  </figure>`;
}

const PERIODS = [
  { id: "tudo", label: "Tudo", days: null },
  { id: "mes", label: "Mês", days: 30 },
  { id: "semana", label: "Semana", days: 7 },
  { id: "dia", label: "Dia", days: 1 },
];

/** Amostras coletadas dentro do período escolhido (contado a partir de agora). */
function filterByPeriod(samples, periodId) {
  const period = PERIODS.find((p) => p.id === periodId) || PERIODS[0];
  if (!period.days) return { period, rows: samples };
  const since = Date.now() - period.days * 24 * 3600 * 1000;
  return {
    period,
    rows: samples.filter((s) => new Date(s.collected_at).getTime() >= since),
  };
}

/** Faixa de datas efetivamente coberta pelas amostras + seletor de período. */
function periodBar(rows, period) {
  const times = rows.map((s) => new Date(s.collected_at).getTime()).filter(Number.isFinite);
  const n = rows.length;
  const range = times.length
    ? (() => {
        const from = formatDate(new Date(Math.min(...times)));
        const to = formatDate(new Date(Math.max(...times)));
        return `${from === to ? `Coletas de ${from}` : `Coletas de ${from} a ${to}`} · ${n} amostra${n === 1 ? "" : "s"}`;
      })()
    : "Nenhuma coleta neste período";
  const links = PERIODS.map(
    (p) =>
      `<a href="/?periodo=${p.id}" class="${p.id === period.id ? "active" : ""}"${p.id === period.id ? ' aria-current="true"' : ""}>${p.label}</a>`,
  ).join("");
  return `<div class="period-bar">
    <span class="period-range">${escapeHtml(range)}</span>
    <nav class="period-switch" aria-label="Período">${links}</nav>
  </div>`;
}

export function renderOverview({ overview, kpis, samples, demo, failures = [], period: periodId = null }) {
  const { period, rows: periodSamples } = filterByPeriod(samples, periodId);
  const periodFailures = filterByPeriod(failures, period.id).rows;
  const failingSamples = new Set(periodFailures.map((r) => r.sample_code)).size;
  // Falha de conexão continua em destaque no topo; conexão OK vira uma linha discreta no fim.
  const failureBlock = overview.ok
    ? ""
    : `<section>
       <div class="hero hero-bad">
         <div class="hero-mark">✕</div>
         <div>
           <h1>Falha na conexão</h1>
           <p>${escapeHtml(overview.error)}</p>
           <p class="hint">Confira <code>DATABASE_URL</code> em <code>.env</code> e rode as migrações do banco de dados.</p>
         </div>
       </div>
     </section>`;

  const connectionLine = overview.ok
    ? `<p class="status-line"><span class="status-dot status-dot-ok" aria-hidden="true"></span>
         Banco conectado · <code>${escapeHtml(overview.connection.host)}:${escapeHtml(overview.connection.port)}/${escapeHtml(overview.connection.database)}</code>
         · ${overview.latencyMs.toFixed(1)} ms · Postgres ${escapeHtml(overview.serverVersion)} · ${escapeHtml(overview.connection.user)}</p>`
    : "";

  const emptyHint = overview.ok && !overview.hasSamples
    ? notice({
        tone: "warn",
        title: "Nenhuma amostra carregada.",
        body: `Os limites por legislação já estão no banco (${formatNumber(kpis.counts.legislation_limits)}), mas ainda não há amostras/resultados.
          Para explorar o dashboard agora, rode <code>npm run demo:seed</code> (dados de demonstração, removíveis com <code>npm run demo:purge</code>)
          ou cadastre registros pela interface de CRUD.`,
      })
    : "";

  const demoLine = demo
    ? `<p class="demo-line"><span class="status-dot status-dot-warn" aria-hidden="true"></span>
         <strong>Dados de demonstração em uso</strong> — só ilustram o dashboard; remova com <code>npm run demo:purge</code> antes de carregar dados reais.</p>`
    : "";

  const rollupHelp = helpTip(
    `<strong>Regra de roll-up</strong> (vista <code>v_sample_compliance_summary</code>): qualquer veredito <em>não conforme</em> torna a amostra não conforme; <em>indeterminado</em> tem prioridade sobre <em>conforme</em>. Amostras sem limite aplicável à matriz/data aparecem como <em>Sem limite</em> — a regra de matriz do esquema impede comparar lei de água superficial com amostra de água tratada.`,
    "Como a conformidade por amostra é calculada",
  );

  const technical = `
<section>
  <h2>Contagens por tabela</h2>
  ${tableCounts(kpis.counts)}
</section>

<section>
  <details class="collapse">
    <summary>
      <span class="collapse-title">Cobertura técnica</span>
      <span class="muted small">${overview.migrations.length} migraç${overview.migrations.length === 1 ? "ão" : "ões"} aplicada${overview.migrations.length === 1 ? "" : "s"} · ${overview.views.length} view${overview.views.length === 1 ? "" : "s"} de conformidade</span>
    </summary>
    <div class="collapse-body">
      <h3>Migrações aplicadas</h3>
      <p class="muted small">Arquivos SQL que criaram e evoluíram a estrutura do banco, em ordem. A tabela <code>schema_migrations</code> registra quando cada um foi aplicado.</p>
      ${migrationList(overview.migrations)}
      <h3>Views de conformidade</h3>
      <p class="muted small">Consultas salvas no próprio Postgres que o dashboard lê para montar os vereditos.</p>
      ${viewList(overview.views)}
    </div>
  </details>
</section>`;

  const body = `
${failureBlock}
${emptyHint ? `<section>${emptyHint}</section>` : ""}
${demoLine}

<section>
  <div class="section-head">
    <div class="title-help"><h2>Conformidade por amostra</h2>${rollupHelp}</div>
    ${periodBar(periodSamples, period)}
  </div>
  ${period.days && !periodSamples.length
    ? `<div class="empty">Nenhuma amostra coletada ${period.days === 1 ? "nas últimas 24 horas" : `nos últimos ${period.days} dias`}. <a href="/?periodo=tudo">Ver todo o período →</a></div>`
    : stateBreakdown(periodSamples)}
</section>

<section>
  <div class="section-head">
    <h2>O que está reprovando</h2>
    <span class="period-range">${periodFailures.length} reprovaç${periodFailures.length === 1 ? "ão" : "ões"} em ${failingSamples} amostra${failingSamples === 1 ? "" : "s"} · ${escapeHtml(period.label === "Tudo" ? "todo o período" : `período: ${period.label.toLowerCase()}`)}</span>
  </div>
  <p class="muted small section-lead">Cada reprovação é um resultado acima/abaixo do limite de uma lei. Uma única reprovação já torna a amostra não conforme. Clique no parâmetro para ver a série no tempo.</p>
  ${failureBars(periodFailures)}
</section>

<section>
  <h2>Amostras recentes <span class="h2-hint">clique no título de uma coluna para ordenar</span></h2>
  ${recentSamplesTable(samples.slice(0, 12))}
  <p><a href="/amostras">Ver todas as amostras →</a></p>
</section>

<section>
  <h2>Reprovações recentes <span class="h2-hint">clique no título de uma coluna para ordenar</span></h2>
  ${failuresTable(periodFailures.slice(0, 12))}
  <p><a href="/resultados">Ver resultados no tempo →</a> · <a href="/comparativo">Comparar parâmetro × legislação →</a></p>
</section>

${technical}

${connectionLine}`;

  return layout({
    title: "Projeto IST — visão geral da conformidade",
    body,
  });
}

const TABLE_LABELS = {
  sampling_points: "Pontos de coleta",
  samples: "Amostras",
  test_parameters: "Parâmetros",
  results: "Resultados",
  legislations: "Legislações",
  legislation_limits: "Limites",
  compliance_verdicts: "Vereditos",
};

/** 7 contagens em grade 3 × 3; a última (vereditos) fica na coluna do meio. */
function tableCounts(counts) {
  const entries = Object.entries(counts || {});
  if (!entries.length) return `<div class="empty">Sem contagens.</div>`;
  return `<div class="counts-grid">${entries
    .map(
      ([name, n]) => `<div class="stat">
        <div class="stat-value">${escapeHtml(formatNumber(n, { maxDigits: 0 }))}</div>
        <div class="stat-name">${escapeHtml(TABLE_LABELS[name] || name)}</div>
        <div class="stat-label">${escapeHtml(name)}</div>
      </div>`,
    )
    .join("")}</div>`;
}

const MIGRATION_NOTES = {
  "0001_extensions.sql": "extensões do Postgres (citext, pgcrypto)",
  "0002_core_schema.sql": "tabelas principais: pontos, amostras, parâmetros, resultados, leis, limites, vereditos",
  "0003_published_units.sql": "valor e unidade como a lei publica, ao lado do valor canônico",
  "0004_relax_ambiguous_canonical.sql": "permite limite sem valor canônico quando a conversão é ambígua",
  "0005_matrix_scope.sql": "todo limite declara a matriz de água a que se aplica",
  "0006_composite_limits.sql": "regras compostas (limites com várias entradas)",
  "0007_laboratories.sql": "cadastro de laboratórios",
};

const VIEW_NOTES = {
  v_compliance_verdicts: "vereditos vigentes (ignora os aposentados), com a legislação de cada limite",
  v_sample_compliance_summary: "resumo por amostra × legislação: pior veredito vence",
};

function migrationList(migrations) {
  if (!migrations.length) return `<div class="empty">Nenhuma migração registrada.</div>`;
  return table({
    head: ["Arquivo", "O que faz", "Aplicada em"],
    rows: migrations.map((m) => [
      `<code>${escapeHtml(m.name)}</code>`,
      escapeHtml(MIGRATION_NOTES[m.name] || "—"),
      formatDateTime(m.applied_at),
    ]),
  });
}

function viewList(views) {
  if (!views.length) return `<div class="empty">Nenhuma vista encontrada.</div>`;
  return table({
    head: ["View", "O que mostra"],
    rows: views.map((v) => [`<code>${escapeHtml(v)}</code>`, escapeHtml(VIEW_NOTES[v] || "—")]),
  });
}

/** Data em cima, hora embaixo (economiza largura nas tabelas). */
function dateTimeCell(value) {
  const [date, time] = String(formatDateTime(value)).split(" ");
  return time ? `${escapeHtml(date)} <span class="muted">${escapeHtml(time)}</span>` : escapeHtml(date);
}

export { stateTone, stateBadge, lawBadges, lawHeads, lawCells, dateTimeCell };
