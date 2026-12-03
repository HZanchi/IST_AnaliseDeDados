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

function stateTone(state) {
  if (state === "compliant") return "ok";
  if (state === "non_compliant") return "bad";
  if (state === "not_evaluated") return "warn";
  return "neutral";
}

function stateBadge(state) {
  return badge(stateTone(state), verdictLabel(state));
}

function lawBadges(perLaw) {
  if (!perLaw.length) return `<span class="muted">—</span>`;
  return perLaw
    .map((row) => {
      const title = Number(row.verdict_count)
        ? `${row.legislation_short_name}: ${verdictLabel(row.sample_verdict)} (${Number(row.non_compliant_count)} não conformes de ${Number(row.verdict_count)})`
        : `${row.legislation_short_name}: ${verdictLabel(row.sample_verdict)}`;
      return `<span class="law-chip" title="${escapeHtml(title)}">
          ${escapeHtml(row.legislation_code)} ${badge(stateTone(row.sample_verdict), verdictLabel(row.sample_verdict))}
        </span>`;
    })
    .join(" ");
}

function recentSamplesTable(rows) {
  return table({
    head: [
      "Amostra",
      "Ponto de coleta",
      "Coleta",
      "Matriz",
      "Situação",
      "Por legislação",
    ],
    sortable: true,
    empty: "Nenhuma amostra carregada ainda.",
    rows: rows.map((s) => [
      `<a href="/amostras/${encodeURIComponent(s.code)}"><code>${escapeHtml(s.code)}</code></a>`,
      escapeHtml(s.point_name),
      formatDateTime(s.collected_at),
      matrixLabel(s.matrix),
      stateBadge(s.state),
      lawBadges(s.perLaw),
    ]),
  });
}

function verdictsTable(rows) {
  return table({
    head: [
      "Amostra",
      "Parâmetro",
      "Resultado",
      "Legislação",
      "Limite",
      "Veredito",
    ],
    empty: "Nenhum veredito calculado ainda.",
    rows: rows.map((r) => [
      `<a href="/amostras/${encodeURIComponent(r.sample_code)}"><code>${escapeHtml(r.sample_code)}</code></a>`,
      escapeHtml(r.parameter_name),
      `<strong>${escapeHtml(r.result_value)}</strong> <span class="unit">${escapeHtml(r.result_unit)}</span>`,
      escapeHtml(r.legislation_short_name),
      r.limit_kind === "max"
        ? `≤ ${formatNumber(r.limit_value)} ${escapeHtml(r.limit_unit || "")}`
        : r.limit_kind === "min"
          ? `≥ ${formatNumber(r.limit_value)} ${escapeHtml(r.limit_unit || "")}`
          : r.limit_kind === "range"
            ? `${formatNumber(r.limit_lower)} – ${formatNumber(r.limit_upper)} ${escapeHtml(r.limit_unit || "")}`
            : escapeHtml(r.limit_text || "—"),
      badge(stateTone(r.verdict), verdictLabel(r.verdict)),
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
  const items = order
    .filter((k) => counts[k])
    .map((k) => ({
      value: counts[k],
      label: verdictLabel(k),
      tone: stateTone(k),
    }));
  if (!items.length) {
    return `<div class="empty">Nenhuma amostra para resumir — carregue dados (reais ou de demonstração) para ver a conformidade.</div>`;
  }
  return `<div class="stats stats-lg">${items.map(stat).join("")}</div>`;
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

export function renderOverview({ overview, kpis, samples, demo, period: periodId = null }) {
  const { period, rows: periodSamples } = filterByPeriod(samples, periodId);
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
    <h2>Conformidade por amostra</h2>
    ${periodBar(periodSamples, period)}
  </div>
  ${period.days && !periodSamples.length
    ? `<div class="empty">Nenhuma amostra coletada ${period.days === 1 ? "nas últimas 24 horas" : `nos últimos ${period.days} dias`}. <a href="/?periodo=tudo">Ver todo o período →</a></div>`
    : stateBreakdown(periodSamples)}
  ${rollupHelp}
</section>

<section>
  <h2>Amostras recentes <span class="h2-hint">clique no título de uma coluna para ordenar</span></h2>
  ${recentSamplesTable(samples.slice(0, 12))}
  <p><a href="/amostras">Ver todas as amostras →</a></p>
</section>

<section>
  <h2>Últimos vereditos</h2>
  ${verdictsTable(overview.recentResults)}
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

export { stateTone, stateBadge, lawBadges };
