import { escapeHtml, badge, table, layout, notice } from "../lib/html.mjs";
import {
  formatDateTime,
  formatNumber,
  matrixLabel,
  sampleStatusLabel,
  verdictLabel,
  verdictKind,
  limitPhrase,
  limitKindLabel,
} from "../lib/format.mjs";
import { elementIcon } from "../lib/elements.mjs";
import { stateBadge, lawBadges } from "./overview.mjs";

function resultCard(result) {
  const judges = result.judges.length
    ? `<ul class="judge-list">${result.judges
        .map((j) => {
          const pending = !j.verdict;
          return `<li class="judge ${pending ? "judge-pending" : `judge-${verdictKind(j.verdict)}`}">
            <span class="judge-law">${escapeHtml(j.law_short_name)}</span>
            <span class="judge-limit" title="${escapeHtml(limitKindLabel(j.limit_kind))}">${escapeHtml(limitPhrase(j))}</span>
            <span class="judge-verdict">${
              pending
                ? badge("warn", "Não avaliado")
                : badge(verdictKind(j.verdict), verdictLabel(j.verdict))
            }</span>
            <span class="judge-reason">${escapeHtml(j.reason || (pending ? "sem veredito registrado (regras oficiais em definição)" : ""))}</span>
            ${
              pending
                ? ""
                : `<span class="muted judge-meta">por ${escapeHtml(j.evaluated_by || "sistema")}${j.rule_version ? ` · regra ${escapeHtml(j.rule_version)}` : ""}</span>`
            }
          </li>`;
        })
        .join("")}</ul>`
    : `<p class="muted">Nenhum limite carregado se aplica a este resultado (matriz ou data da coleta fora da vigência das leis cadastradas).</p>`;

  const pendingCount = result.judges.filter((j) => !j.verdict).length;
  const badCount = result.judges.filter((j) => j.verdict === "non_compliant").length;
  const okCount = result.judges.filter((j) => j.verdict === "compliant").length;

  return `<article class="result-card">
    <header>
      <div>
        <h3 class="param-title">${elementIcon(result.parameter_code, { size: 30 })}${escapeHtml(result.parameter_name)}</h3>
        <p class="muted"><code>${escapeHtml(result.parameter_code)}</code> · ${escapeHtml(result.parameter_category)}${
          result.replicate > 1 ? ` · repetição ${result.replicate}` : ""
        }</p>
      </div>
      <div class="result-value">
        <span class="big">${escapeHtml(formatResultValue(result))}</span>
        <span class="unit">${escapeHtml(result.unit || result.parameter_unit || "")}</span>
      </div>
      <div class="result-tally">
        ${
          okCount
            ? badge("ok", `${okCount} conforme${okCount > 1 ? "s" : ""}`)
            : ""
        }
        ${
          badCount
            ? badge("bad", `${badCount} não conforme${badCount > 1 ? "s" : ""}`)
            : ""
        }
        ${pendingCount ? badge("warn", `${pendingCount} não avaliado${pendingCount > 1 ? "s" : ""}`) : ""}
        ${!result.judges.length ? badge("neutral", "sem limite") : ""}
      </div>
    </header>
    <p class="muted result-meta">
      ${escapeHtml(result.laboratory || "laboratório não informado")}
      · medida ${escapeHtml(formatDateTime(result.measured_at))}
      · laudo ${escapeHtml(formatDateTime(result.reported_at))}
      · status ${escapeHtml(result.data_status)}
      ${result.censored ? ` · censurado: ${escapeHtml(result.censored)}` : ""}
      ${result.detection_limit ? ` · LD ${escapeHtml(formatNumber(result.detection_limit))}` : ""}
    </p>
    ${judges}
  </article>`;
}

function formatResultValue(result) {
  if (result.value_numeric !== null && result.value_numeric !== undefined) {
    const prefix =
      result.censored === "below_dl"
        ? "< "
        : result.censored === "above_ul"
          ? "> "
          : result.censored === "not_detected"
            ? "ND "
            : "";
    return `${prefix}${formatNumber(result.value_numeric)}`;
  }
  return result.value_text || "—";
}

/** "acima do limite" / "abaixo do mínimo"… comparando o valor medido com o limite. */
function direction(value, j) {
  const v = Number(value);
  if (j.limit_kind === "max") return "acima do máximo";
  if (j.limit_kind === "min") return "abaixo do mínimo";
  if (j.limit_kind === "range") {
    if (j.limit_upper !== null && v > Number(j.limit_upper)) return "acima da faixa";
    if (j.limit_lower !== null && v < Number(j.limit_lower)) return "abaixo da faixa";
    return "fora da faixa";
  }
  return "fora do limite";
}

/**
 * Explicação direta do veredito: quais parâmetros reprovaram, com o valor
 * medido e o limite de cada lei; ou o que impediu o julgamento.
 */
function whyBlock(detail) {
  const valueOf = (r) =>
    `${formatResultValue(r)} ${r.unit || r.parameter_unit || ""}`.trim();
  const failing = detail.results
    .map((r) => ({ r, js: r.judges.filter((j) => j.verdict === "non_compliant") }))
    .filter((x) => x.js.length);
  const unknown = detail.results
    .map((r) => ({ r, js: r.judges.filter((j) => j.verdict === "indeterminate") }))
    .filter((x) => x.js.length);

  if (failing.length) {
    const items = failing
      .map(({ r, js }) => {
        const limits = js
          .map((j) => `${escapeHtml(limitPhrase(j))} <span class="why-law">${escapeHtml(j.law_short_name)}</span>`)
          .join(" · ");
        return `<li><strong>${escapeHtml(r.parameter_name)}</strong> mediu <strong class="why-bad">${escapeHtml(valueOf(r))}</strong> — ${escapeHtml(direction(r.value_numeric, js[0]))}: ${limits}</li>`;
      })
      .join("");
    return `<div class="why">
      <p class="why-title">Não conforme porque ${failing.length === 1 ? "1 parâmetro passou" : `${failing.length} parâmetros passaram`} do limite:</p>
      <ul class="why-list">${items}</ul>
    </div>`;
  }
  if (unknown.length) {
    const items = unknown
      .map(
        ({ r, js }) =>
          `<li><strong>${escapeHtml(r.parameter_name)}</strong> (${escapeHtml(valueOf(r))}) — ${escapeHtml(js[0].reason || "não foi possível comparar com o limite")}</li>`,
      )
      .join("");
    return `<div class="why">
      <p class="why-title">Indeterminado: nenhum parâmetro reprovou, mas ${unknown.length === 1 ? "1 não pôde" : `${unknown.length} não puderam`} ser julgado(s):</p>
      <ul class="why-list">${items}</ul>
    </div>`;
  }
  if (detail.state === "compliant") {
    return `<div class="why"><p class="why-title why-ok">Todos os ${detail.judged_limits} limites aplicáveis foram atendidos.</p></div>`;
  }
  return "";
}

export function renderSampleDetail(detail, { demo = false, fresh = false } = {}) {
  if (!detail) return null;
  const { sample } = detail;

  // só as leis que se aplicam à amostra; "sem limite aplicável" fica escondido
  const lawRows = detail.perLaw.filter((row) => row.sample_verdict !== "no_limit");
  const failedBy = (law) =>
    detail.results
      .filter((r) => r.judges.some((j) => j.law_short_name === law && j.verdict === "non_compliant"))
      .map((r) => r.parameter_name);
  const perLawChips = lawRows.length
    ? `<ul class="law-list">${lawRows
        .map((row) => {
          const total = Number(row.verdict_count);
          const ok = Number(row.compliant_count);
          const failed = failedBy(row.legislation_short_name);
          const detailText = total
            ? `${ok} de ${total} parâmetro(s) conforme(s)${failed.length ? ` · reprovou: <strong>${failed.map(escapeHtml).join(", ")}</strong>` : ""}`
            : `${Number(row.covering_limits ?? 0)} limite(s) aplicável(eis), nenhum veredito`;
          return `<li>
            <span class="law-list-name">${escapeHtml(row.legislation_short_name)}</span>
            ${badge(verdictKind(row.sample_verdict), verdictLabel(row.sample_verdict))}
            <span class="law-list-detail">${detailText}</span>
          </li>`;
        })
        .join("")}</ul>`
    : `<p class="muted">Nenhuma legislação carregada se aplica a esta amostra.</p>`;

  const coverageLine = `${detail.result_count} resultado(s) · ${detail.applicable_limits} limite(s) aplicável(eis) · ${detail.judged_limits} já julgado(s)`;

  // recém-registrada pelo assistente: confirmação + próximos passos
  const freshBanner = fresh
    ? `<div class="fresh-banner" role="status">
    <span class="fresh-mark">✓</span>
    <div class="fresh-text">
      <strong>Análise registrada.</strong>
      <span>${detail.results.length} resultado(s) gravado(s) e comparado(s) com ${detail.judged_limits} limite(s) — o veredito abaixo já está no banco.</span>
    </div>
    <div class="fresh-actions">
      <a class="btn btn-small" href="/">Ver na visão geral</a>
      <a class="btn btn-small" href="/nova-analise">Registrar outra</a>
    </div>
  </div>`
    : "";

  const body = `
${freshBanner}
<section${fresh ? ' class="reveal"' : ""}>
  <div class="hero ${detail.state === "non_compliant" ? "hero-bad" : detail.state === "compliant" ? "hero-ok" : "hero-warn"}">
    <div class="hero-mark">${detail.state === "compliant" ? "✓" : detail.state === "non_compliant" ? "✕" : "i"}</div>
    <div>
      <h1><code>${escapeHtml(sample.code)}</code> ${stateBadge(detail.state)}</h1>
      <p>
        ${escapeHtml(sample.point_name)} (<code>${escapeHtml(sample.point_code)}</code>)
        · coletada em <strong>${formatDateTime(sample.collected_at)}</strong>
        · ${escapeHtml(matrixLabel(sample.matrix))}
        · status ${escapeHtml(sampleStatusLabel(sample.status))}
      </p>
      ${whyBlock(detail)}
    </div>
  </div>
  ${demo ? `<p class="demo-note">Amostra de demonstração — inserida por <code>npm run demo:seed</code>; remova com <code>npm run demo:purge</code>.</p>` : ""}
  <p class="no-print"><a class="btn btn-primary" href="/amostras/${encodeURIComponent(sample.code)}/relatorio">Emitir relatório de ensaio</a></p>
</section>

<section>
  <h2>Conformidade por legislação</h2>
  ${perLawChips}
  ${
    detail.state === "no_limit"
      ? notice({
          tone: "warn",
          title: "Sem limite aplicável.",
          body: "Nenhuma lei carregada cobre esta matriz/data — as leis atuais (CONAMA 357/2005) valem para <strong>água superficial</strong>. A regra de matriz do esquema impede a comparação por segurança.",
        })
      : ""
  }
  ${
    detail.state === "not_evaluated"
      ? notice({
          tone: "warn",
          title: "Limites aplicáveis ainda não avaliados.",
          body: "Existem leis que cobrem esta amostra, mas nenhum veredito foi gravado. As regras oficiais de veredito ainda não foram aplicadas (tarefa própria do projeto de dados); o que aparece aqui vem do que já está em <code>compliance_verdicts</code>.",
        })
      : ""
  }
</section>

<section>
  <h2>Resultados (${detail.results.length})</h2>
  ${detail.results.map(resultCard).join("") || `<div class="empty">Nenhum resultado para esta amostra.</div>`}
</section>

<section>
  <h2>Registro bruto</h2>
  ${table({
    head: ["Campo", "Valor"],
    empty: "—",
    rows: [
      ["Cobertura", escapeHtml(coverageLine)],
      ["Região / corpo d'água", escapeHtml([sample.region, sample.water_body].filter(Boolean).join(" · ") || "—")],
      ["Coletada por", escapeHtml(sample.collected_by || "—")],
      ["Observações", escapeHtml(sample.field_notes || "—")],
      ["Recebida em", formatDateTime(sample.received_at)],
      ["Profundidade (m)", formatNumber(sample.depth_m)],
      ["Temperatura (°C)", formatNumber(sample.temperature_c)],
      ["Endereço", sample.address || "—"],
      ["Metadados", `<code>${escapeHtml(JSON.stringify(sample.metadata || {}))}</code>`],
    ],
  })}
</section>

<p><a href="/amostras">← Voltar para as amostras</a></p>`;

  return layout({
    title: `Projeto IST — amostra ${sample.code}`,
    active: "samples",
    body,
  });
}
