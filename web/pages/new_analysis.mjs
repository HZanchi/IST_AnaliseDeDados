/**
 * Assistente "Nova análise" — cadastro guiado em 4 passos:
 * ponto de coleta → coleta → resultados → revisão. A prévia de conformidade
 * roda no navegador com a MESMA regra que o servidor usa ao gravar
 * (lib/verdicts.mjs, serializada com toString()).
 */
import { escapeHtml, layout, notice } from "../lib/html.mjs";
import { MATRIX_LABEL, matrixLabel } from "../lib/format.mjs";
import { elementIcon } from "../lib/elements.mjs";
import { evaluate, limitApplies } from "../lib/verdicts.mjs";
import { SOURCE_TO_MATRIX, MATRICES } from "../lib/new_analysis.mjs";

const STEPS = [
  { n: 1, title: "Ponto de coleta", hint: "onde" },
  { n: 2, title: "Coleta", hint: "quando e quem" },
  { n: 3, title: "Resultados", hint: "o que foi medido" },
  { n: 4, title: "Revisão", hint: "veredito e registro" },
];

/** Agora, no horário de Brasília, no formato do <input type="datetime-local">. */
function nowLocal() {
  return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 16);
}

/** JSON seguro dentro de <script>. */
function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function lawsFor(matrix, limits) {
  return [...new Set(limits.filter((ll) => ll.applies_to_matrix === "any" || ll.applies_to_matrix === matrix).map((ll) => ll.law_short_name))].sort();
}

function pointCards(ctx, values) {
  if (!ctx.points.length) {
    return `<div class="empty">Nenhum ponto de coleta cadastrado. Cadastre um em <a href="/admin/pontos/novo">Editar dados → Pontos de coleta</a>.</div>`;
  }
  return `<div class="point-grid">${ctx.points
    .map((p) => {
      const matrix = SOURCE_TO_MATRIX[p.source_type] || "other";
      const laws = lawsFor(matrix, ctx.limits);
      return `<label class="point-card">
        <input type="radio" name="point" value="${escapeHtml(p.id)}" data-matrix="${matrix}" data-name="${escapeHtml(p.name)}" ${values.point === p.id ? "checked" : ""} required>
        <span class="point-body">
          <span class="point-name">${escapeHtml(p.name)}</span>
          <span class="point-meta"><span class="sample-code-plain">${escapeHtml(p.code)}</span> · ${escapeHtml(matrixLabel(matrix))}</span>
          <span class="point-laws">${
            laws.length
              ? `Leis que julgam: <strong>${laws.map(escapeHtml).join(", ")}</strong>`
              : `Nenhuma lei carregada para este tipo de água`
          }</span>
        </span>
        <span class="point-check" aria-hidden="true"></span>
      </label>`;
    })
    .join("")}</div>`;
}

function resultRow(p, values, featured) {
  const val = values[`v_${p.code}`] ?? "";
  return `<div class="res-row" data-param="${escapeHtml(p.code)}" ${featured ? "data-featured" : ""}>
    <label class="res-name" for="v_${escapeHtml(p.code)}">${elementIcon(p.code, { size: 26 })}<span>${escapeHtml(p.name)}</span></label>
    <span class="res-input">
      <input id="v_${escapeHtml(p.code)}" name="v_${escapeHtml(p.code)}" type="text" inputmode="decimal" autocomplete="off" value="${escapeHtml(val)}" placeholder="—">
      <span class="res-unit">${escapeHtml(p.unit || "")}</span>
    </span>
    <span class="res-status" aria-live="polite"></span>
    <span class="res-limits"></span>
  </div>`;
}

export function renderNewAnalysis({ ctx, values = {}, errors = [], readOnly = false }) {
  const startStep = errors.length ? Math.min(...errors.map((e) => e.step)) : 1;
  const featured = ctx.params.filter((p) => p.result_count > 0);
  const others = ctx.params.filter((p) => !(p.result_count > 0));
  const matrixOptions = MATRICES.map(
    (m) => `<option value="${m}" ${values.matrix === m ? "selected" : ""}>${escapeHtml(matrixLabel(m))}</option>`,
  ).join("");

  const data = {
    limits: ctx.limits.map((ll) => ({
      parameter_code: ll.parameter_code,
      limit_kind: ll.limit_kind,
      limit_value: ll.limit_value,
      limit_lower: ll.limit_lower,
      limit_upper: ll.limit_upper,
      unit: ll.unit,
      applies_to_matrix: ll.applies_to_matrix,
      effective_from: ll.effective_from,
      effective_to: ll.effective_to,
      law: ll.law_short_name,
    })),
    params: Object.fromEntries(ctx.params.map((p) => [p.code, { name: p.name, unit: p.unit }])),
    typical: ctx.typical,
    matrixLabels: MATRIX_LABEL,
    nextCode: ctx.nextCode,
  };

  const body = `
<section class="wiz">
  <div class="wiz-head">
    <div>
      <h1>Nova análise</h1>
      <p class="muted">Registre uma coleta em quatro passos. Ao final, o sistema compara cada resultado com os limites de cada legislação e mostra o veredito da amostra.</p>
    </div>
    <span class="wiz-code" title="Código que a amostra vai receber">${escapeHtml(ctx.nextCode)}</span>
  </div>

  <ol class="wiz-steps">${STEPS.map(
    (s) => `<li data-step="${s.n}"><button type="button" class="wiz-step-btn" data-goto="${s.n}"><span class="wiz-step-n">${s.n}</span><span class="wiz-step-text"><strong>${s.title}</strong><span>${s.hint}</span></span></button></li>`,
  ).join("")}</ol>
  <div class="wiz-progress" aria-hidden="true"><span></span></div>

  ${
    errors.length
      ? notice({ tone: "bad", title: "Não deu para registrar.", body: `<ul class="wiz-errlist">${errors.map((e) => `<li>${escapeHtml(e.message)}</li>`).join("")}</ul>` })
      : ""
  }
  ${
    readOnly
      ? notice({ tone: "warn", title: "Modo somente leitura.", body: "Esta instância está com <code>READ_ONLY=1</code>: dá para percorrer os passos e ver a prévia, mas o registro fica desativado." })
      : ""
  }

  <form id="wiz" class="wiz-form" method="post" action="/nova-analise" data-start="${startStep}" autocomplete="off">
    <fieldset class="wiz-panel" data-step="1">
      <legend>Onde a água foi coletada?</legend>
      <p class="wiz-lead">Cada ponto tem um tipo de água — e é o tipo de água que decide <strong>quais leis</strong> valem para a amostra.</p>
      ${pointCards(ctx, values)}
      <div class="wiz-field wiz-field-inline">
        <label for="matrix">Matriz da amostra</label>
        <select id="matrix" name="matrix">${matrixOptions}</select>
        <span class="muted small">Sugerida pelo ponto; mude só se a amostra for de outro tipo.</span>
      </div>
      <p class="wiz-error" hidden></p>
    </fieldset>

    <fieldset class="wiz-panel" data-step="2">
      <legend>Quando e por quem?</legend>
      <p class="wiz-lead">Data e hora valem para escolher a versão da lei em vigor na coleta. O analista fica registrado em cada resultado.</p>
      <div class="wiz-grid">
        <div class="wiz-field">
          <label for="collected_at">Data e hora da coleta</label>
          <input id="collected_at" name="collected_at" type="datetime-local" value="${escapeHtml(values.collected_at || nowLocal())}" max="${nowLocal()}" required>
        </div>
        <div class="wiz-field">
          <label for="collected_by">Coletada por</label>
          <input id="collected_by" name="collected_by" type="text" value="${escapeHtml(values.collected_by || "")}" placeholder="ex.: Equipe de campo">
        </div>
        <div class="wiz-field">
          <label for="analyst">Analista do laboratório</label>
          <input id="analyst" name="analyst" type="text" list="analysts" value="${escapeHtml(values.analyst || "")}" placeholder="ex.: Analista A">
          <datalist id="analysts">${ctx.analysts.map((a) => `<option value="${escapeHtml(a)}">`).join("")}</datalist>
        </div>
        <div class="wiz-field wiz-field-wide">
          <label for="notes">Observações de campo <span class="muted">(opcional)</span></label>
          <textarea id="notes" name="notes" rows="2" placeholder="ex.: água turva após chuva forte">${escapeHtml(values.notes || "")}</textarea>
        </div>
      </div>
      <p class="wiz-error" hidden></p>
    </fieldset>

    <fieldset class="wiz-panel" data-step="3">
      <legend>O que o laboratório mediu?</legend>
      <p class="wiz-lead">Digite os resultados. Ao lado de cada um aparecem os limites que valem para esta amostra e, na hora, se o valor passa ou não. Use <code>&lt;0,5</code> para "abaixo do limite de detecção".</p>
      <div class="wiz-tools">
        <button type="button" class="btn btn-small" data-fill="typical">Preencher valores típicos</button>
        <button type="button" class="btn btn-small btn-danger-ghost" data-fill="problem">Simular um problema</button>
        <button type="button" class="btn btn-small" data-fill="clear">Limpar</button>
        <span class="wiz-counter" aria-live="polite"></span>
      </div>
      <div class="res-list">${featured.map((p) => resultRow(p, values, true)).join("")}</div>
      ${
        others.length
          ? `<details class="res-more">
        <summary>Outros parâmetros com limite para esta matriz <span class="res-more-n"></span></summary>
        <div class="res-list">${others.map((p) => resultRow(p, values, false)).join("")}</div>
      </details>`
          : ""
      }
      <p class="wiz-error" hidden></p>
    </fieldset>

    <fieldset class="wiz-panel" data-step="4">
      <legend>Revisão</legend>
      <p class="wiz-lead">Confira os dados e a prévia do veredito. Ao registrar, a amostra, os resultados e os vereditos são gravados no banco de uma vez só.</p>
      <div class="wiz-review"></div>
      <p class="wiz-error" hidden></p>
    </fieldset>

    <div class="wiz-nav">
      <button type="button" class="btn" data-wiz-back>← Voltar</button>
      <span class="wiz-nav-step"></span>
      <button type="button" class="btn btn-primary" data-wiz-next>Próximo →</button>
      <button type="submit" class="btn btn-primary btn-lg" data-wiz-submit ${readOnly ? "disabled" : ""}>Registrar análise</button>
    </div>
  </form>
</section>
<script type="application/json" id="wiz-data">${jsonForScript(data)}</script>
<script>
${WIZARD_SCRIPT}
</script>`;

  return layout({ title: "Projeto IST — nova análise", active: "new", body });
}

const WIZARD_SCRIPT = `(function () {
  var form = document.getElementById("wiz");
  if (!form) return;
  var DATA = JSON.parse(document.getElementById("wiz-data").textContent);
  var limitApplies = ${limitApplies.toString()};
  var evaluate = ${evaluate.toString()};
  var SEV = { non_compliant: 3, indeterminate: 2, compliant: 1 };
  var LABEL = { compliant: "Conforme", non_compliant: "Não conforme", indeterminate: "Indeterminado" };
  var TONE = { compliant: "ok", non_compliant: "bad", indeterminate: "warn" };

  form.classList.add("wiz-js");
  var panels = Array.prototype.slice.call(form.querySelectorAll(".wiz-panel"));
  var stepItems = Array.prototype.slice.call(document.querySelectorAll(".wiz-steps li"));
  var bar = document.querySelector(".wiz-progress span");
  var btnBack = form.querySelector("[data-wiz-back]");
  var btnNext = form.querySelector("[data-wiz-next]");
  var btnSubmit = form.querySelector("[data-wiz-submit]");
  var stepLabel = form.querySelector(".wiz-nav-step");
  var matrixSel = form.querySelector("#matrix");
  var current = 1, reached = Number(form.dataset.start || 1), booting = true;

  function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
  function fmt(n) { return Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 4 }); }
  function parse(raw) {
    var t = String(raw || "").replace(/\\s+/g, "");
    if (!t) return null;
    var cens = t.charAt(0) === "<";
    var n = Number((cens ? t.slice(1) : t).replace(",", "."));
    if (!isFinite(n)) return { error: true };
    return { value: n, censored: cens };
  }
  function phrase(ll) {
    var u = ll.unit ? " " + ll.unit : "";
    var blank = function (x) { return x === null || x === undefined || x === ""; };
    if (ll.limit_kind === "max") return blank(ll.limit_value) ? "conversão pendente" : "≤ " + fmt(ll.limit_value) + u;
    if (ll.limit_kind === "min") return blank(ll.limit_value) ? "conversão pendente" : "≥ " + fmt(ll.limit_value) + u;
    if (ll.limit_kind === "range") return blank(ll.limit_lower) ? "conversão pendente" : fmt(ll.limit_lower) + " – " + fmt(ll.limit_upper) + u;
    return "limite textual";
  }
  function matrix() { return matrixSel.value; }
  function collectedIso() {
    var v = form.querySelector("#collected_at").value;
    return v ? v.slice(0, 10) : new Date().toISOString().slice(0, 10);
  }
  function limitsFor(code) {
    var m = matrix(), d = collectedIso();
    return DATA.limits.filter(function (ll) { return ll.parameter_code === code && limitApplies(ll, m, d); });
  }

  /* ---------- passo 3: cada linha se julga sozinha ---------- */
  function judgeRow(row) {
    var code = row.dataset.param;
    var unit = (DATA.params[code] || {}).unit;
    var input = row.querySelector("input");
    var parsed = parse(input.value);
    var lims = limitsFor(code);
    var verdicts = [];
    var chips = lims.map(function (ll) {
      var out = parsed && !parsed.error ? evaluate(parsed.value, unit, ll, parsed.censored, "final") : null;
      if (out) verdicts.push({ law: ll.law, verdict: out.verdict, reason: out.reason, limit: phrase(ll) });
      var tone = out ? TONE[out.verdict] : "idle";
      return '<span class="lim-chip lim-' + tone + '" title="' + esc(out ? out.reason : "") + '">' + esc(ll.law) + " <b>" + esc(phrase(ll)) + "</b></span>";
    });
    row.querySelector(".res-limits").innerHTML = chips.length ? chips.join("") : '<span class="muted small">sem limite para esta matriz</span>';
    var worst = verdicts.reduce(function (w, v) { return !w || SEV[v.verdict] > SEV[w] ? v.verdict : w; }, null);
    var status = row.querySelector(".res-status");
    row.classList.toggle("res-error", !!(parsed && parsed.error));
    if (parsed && parsed.error) status.innerHTML = '<span class="badge badge-bad">valor inválido</span>';
    else if (worst) status.innerHTML = '<span class="badge badge-' + TONE[worst] + '">' + LABEL[worst] + "</span>";
    else if (parsed) status.innerHTML = '<span class="badge badge-neutral">sem limite</span>';
    else status.innerHTML = "";
    row.dataset.hasLimits = lims.length ? "1" : "0";
    return { code: code, parsed: parsed, verdicts: verdicts, worst: worst, unit: unit };
  }
  function judgeAll() {
    var rows = Array.prototype.slice.call(form.querySelectorAll(".res-row"));
    var out = rows.map(judgeRow);
    // "outros parâmetros": só os que têm limite nesta matriz (ou já têm valor)
    var shown = 0;
    rows.forEach(function (r, i) {
      if (r.hasAttribute("data-featured")) return;
      var show = r.dataset.hasLimits === "1" || !!out[i].parsed;
      r.hidden = !show;
      if (show) shown++;
    });
    var n = form.querySelector(".res-more-n");
    if (n) n.textContent = "(" + shown + ")";
    var filled = out.filter(function (o) { return o.parsed && !o.parsed.error; });
    var bad = filled.filter(function (o) { return o.worst === "non_compliant"; }).length;
    var counter = form.querySelector(".wiz-counter");
    counter.innerHTML = filled.length
      ? "<strong>" + filled.length + "</strong> resultado(s) preenchido(s)" + (bad ? ' · <span class="cc-bad">' + bad + " fora do limite</span>" : " · todos dentro dos limites")
      : "nenhum resultado ainda";
    return out;
  }

  /* ---------- passo 4: resumo e veredito previsto ---------- */
  function review() {
    var results = judgeAll().filter(function (o) { return o.parsed && !o.parsed.error; });
    var point = form.querySelector('input[name="point"]:checked');
    var byLaw = {};
    results.forEach(function (r) {
      r.verdicts.forEach(function (v) {
        var L = (byLaw[v.law] = byLaw[v.law] || { worst: null, n: 0, ok: 0, failed: [] });
        L.n++;
        if (v.verdict === "compliant") L.ok++;
        if (v.verdict === "non_compliant") L.failed.push(DATA.params[r.code].name);
        if (!L.worst || SEV[v.verdict] > SEV[L.worst]) L.worst = v.verdict;
      });
    });
    var laws = Object.keys(byLaw).sort();
    var overall = laws.reduce(function (w, k) { var v = byLaw[k].worst; return !w || SEV[v] > SEV[w] ? v : w; }, null);
    var fails = [];
    results.forEach(function (r) {
      r.verdicts.forEach(function (v) {
        if (v.verdict !== "non_compliant") return;
        // um item por parâmetro + limite; as leis que usam o mesmo limite ficam juntas
        var key = r.code + "|" + v.limit;
        var f = fails.filter(function (x) { return x.key === key; })[0];
        if (f) f.laws.push(v.law);
        else fails.push({ key: key, code: r.code, name: DATA.params[r.code].name, value: (r.parsed.censored ? "<" : "") + fmt(r.parsed.value) + " " + (r.unit || ""), limit: v.limit, laws: [v.law] });
      });
    });
    var when = form.querySelector("#collected_at").value;
    var whenTxt = when ? when.slice(8, 10) + "/" + when.slice(5, 7) + "/" + when.slice(0, 4) + " " + when.slice(11, 16) : "—";
    var analyst = form.querySelector("#analyst").value.trim();
    var head = overall
      ? '<div class="wiz-verdict wiz-verdict-' + TONE[overall] + '"><span class="wiz-verdict-mark">' + (overall === "compliant" ? "✓" : overall === "non_compliant" ? "✕" : "?") + '</span><div><span class="wiz-verdict-kicker">Veredito previsto</span><strong>' + LABEL[overall] + "</strong><span>" +
        (overall === "non_compliant" ? (function (n) { return n === 1 ? "1 parâmetro passou do limite" : n + " parâmetros passaram do limite"; })(fails.map(function (f) { return f.code; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).length) : overall === "compliant" ? "todos os resultados dentro dos limites aplicáveis" : "algum resultado não pôde ser avaliado com segurança") + "</span></div></div>"
      : '<div class="wiz-verdict wiz-verdict-neutral"><span class="wiz-verdict-mark">–</span><div><span class="wiz-verdict-kicker">Veredito previsto</span><strong>Sem limite aplicável</strong><span>nenhuma lei carregada julga estes resultados nesta matriz</span></div></div>';
    var lawList = laws.length
      ? '<h4 class="cmp-sub">Por legislação</h4><ul class="law-list">' + laws.map(function (k) {
          var L = byLaw[k];
          return '<li><span class="law-list-name">' + esc(k) + '</span><span class="badge badge-' + TONE[L.worst] + '">' + LABEL[L.worst] + '</span><span class="law-list-detail">' + L.ok + " de " + L.n + " conforme(s)" + (L.failed.length ? " · reprovou: <strong>" + esc(L.failed.join(", ")) + "</strong>" : "") + "</span></li>";
        }).join("") + "</ul>"
      : "";
    var failList = fails.length
      ? '<h4 class="cmp-sub">O que reprovou</h4><ul class="why-list">' + fails.map(function (f) { return "<li><strong>" + esc(f.name) + "</strong>: " + esc(f.value) + " — limite " + esc(f.limit) + " (" + esc(f.laws.join(", ")) + ")</li>"; }).join("") + "</ul>"
      : "";
    form.querySelector(".wiz-review").innerHTML =
      '<dl class="wiz-summary">' +
      "<div><dt>Código</dt><dd><span class=\\"sample-code-plain\\">" + esc(DATA.nextCode) + "</span></dd></div>" +
      "<div><dt>Ponto</dt><dd>" + esc(point ? point.dataset.name : "—") + "</dd></div>" +
      "<div><dt>Matriz</dt><dd>" + esc(DATA.matrixLabels[matrix()] || matrix()) + "</dd></div>" +
      "<div><dt>Coleta</dt><dd>" + esc(whenTxt) + "</dd></div>" +
      "<div><dt>Analista do laboratório</dt><dd>" + esc(analyst || "não informado") + "</dd></div>" +
      "<div><dt>Resultados</dt><dd>" + results.length + "</dd></div>" +
      "</dl>" + head + failList + lawList;
  }

  /* ---------- validação por passo ---------- */
  function check(step) {
    var msg = "";
    if (step === 1 && !form.querySelector('input[name="point"]:checked')) msg = "Escolha um ponto de coleta para continuar.";
    if (step === 2) {
      var v = form.querySelector("#collected_at").value;
      if (!v) msg = "Informe a data e a hora da coleta.";
      else if (new Date(v + ":00-03:00").getTime() > Date.now() + 5 * 60 * 1000) msg = "A data da coleta está no futuro.";
    }
    if (step === 3) {
      var out = judgeAll();
      var bad = out.filter(function (o) { return o.parsed && o.parsed.error; });
      var ok = out.filter(function (o) { return o.parsed && !o.parsed.error; });
      if (bad.length) msg = "Corrija o valor de: " + bad.map(function (o) { return DATA.params[o.code].name; }).join(", ") + ".";
      else if (!ok.length) msg = "Preencha pelo menos um resultado (ou use \\"Preencher valores típicos\\").";
    }
    var p = panels[step - 1].querySelector(".wiz-error");
    p.textContent = msg;
    p.hidden = !msg;
    return !msg;
  }

  function show(n) {
    current = n;
    if (n > reached) reached = n;
    panels.forEach(function (p) {
      var on = Number(p.dataset.step) === n;
      p.hidden = !on;
      p.classList.toggle("is-active", on);
    });
    stepItems.forEach(function (li) {
      var s = Number(li.dataset.step);
      li.classList.toggle("is-current", s === n);
      li.classList.toggle("is-done", s < n);
      li.querySelector("button").disabled = s > reached;
    });
    bar.style.width = ((n - 1) / (panels.length - 1)) * 100 + "%";
    btnBack.style.visibility = n === 1 ? "hidden" : "visible";
    btnNext.hidden = n === panels.length;
    btnSubmit.hidden = n !== panels.length;
    stepLabel.textContent = "Passo " + n + " de " + panels.length;
    if (n === 3) judgeAll();
    if (n === 4) review();
    var first = panels[n - 1].querySelector("input:not([type=radio]), select");
    if (!booting) {
      if (n === 3 && first) first.focus({ preventScroll: true });
      window.scrollTo({ top: document.querySelector(".wiz").offsetTop - 12, behavior: "smooth" });
    }
  }

  btnNext.addEventListener("click", function () { if (check(current)) show(current + 1); });
  btnBack.addEventListener("click", function () { show(Math.max(1, current - 1)); });
  stepItems.forEach(function (li) {
    li.querySelector("button").addEventListener("click", function () {
      var s = Number(li.dataset.step);
      if (s <= reached && (s < current || check(current))) show(s);
    });
  });
  form.addEventListener("submit", function (e) {
    for (var s = 1; s <= 3; s++) {
      if (!check(s)) { e.preventDefault(); show(s); return; }
    }
    btnSubmit.disabled = true;
    btnSubmit.textContent = "Registrando…";
  });
  // Enter avança de passo em vez de enviar o formulário no meio do caminho
  form.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && current < panels.length) {
      e.preventDefault();
      btnNext.click();
    }
  });

  // ponto escolhido → matriz sugerida
  Array.prototype.forEach.call(form.querySelectorAll('input[name="point"]'), function (r) {
    r.addEventListener("change", function () {
      matrixSel.value = r.dataset.matrix;
      var err = panels[0].querySelector(".wiz-error");
      err.hidden = true;
      judgeAll();
    });
  });
  matrixSel.addEventListener("change", judgeAll);
  form.querySelector("#collected_at").addEventListener("change", judgeAll);
  form.addEventListener("input", function (e) {
    var row = e.target.closest && e.target.closest(".res-row");
    if (row) judgeAll();
  });

  /* ---------- atalhos para a demonstração ---------- */
  function setVal(code, n) {
    var input = form.querySelector("#v_" + code);
    if (!input) return null;
    input.value = String(Number(Number(n).toPrecision(3))).replace(".", ",");
    return input;
  }
  function typicalFor(m) {
    var base = {};
    Object.keys(DATA.typical).forEach(function (k) { Object.assign(base, DATA.typical[k]); });
    return Object.assign(base, DATA.typical[m] || {});
  }
  function flash(row) {
    row.classList.remove("res-flash");
    void row.offsetWidth;
    row.classList.add("res-flash");
  }
  form.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fill]");
    if (!b) return;
    var kind = b.dataset.fill;
    var featured = Array.prototype.slice.call(form.querySelectorAll(".res-row[data-featured]"));
    var problemRow = null;
    form.querySelectorAll(".res-flash-bad").forEach(function (r) { r.classList.remove("res-flash-bad"); });
    if (kind === "clear") {
      Array.prototype.forEach.call(form.querySelectorAll(".res-row input"), function (i) { i.value = ""; });
    } else {
      var typ = typicalFor(matrix());
      featured.forEach(function (row) {
        var code = row.dataset.param;
        var input = row.querySelector("input");
        if (typ[code] !== undefined && (kind === "typical" || !input.value)) setVal(code, typ[code]);
      });
      if (kind === "problem") {
        // pega um parâmetro com limite máximo nesta matriz e passa 80% do limite
        var pref = ["turbidity", "iron", "nitrate_as_n", "manganese", "arsenic"];
        var codes = pref.concat(featured.map(function (r) { return r.dataset.param; }));
        for (var i = 0; i < codes.length; i++) {
          var lim = limitsFor(codes[i]).filter(function (ll) { return ll.limit_kind === "max" && ll.limit_value !== null && ll.limit_value !== undefined; });
          if (!lim.length) continue;
          var strict = Math.min.apply(null, lim.map(function (ll) { return Number(ll.limit_value); }));
          var input = setVal(codes[i], strict * 1.8);
          if (input) { problemRow = input.closest(".res-row"); break; }
        }
      }
      featured.forEach(function (row) { if (row.querySelector("input").value) flash(row); });
      if (problemRow) {
        problemRow.classList.add("res-flash-bad");
        problemRow.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    judgeAll();
  });

  judgeAll();
  show(Math.min(Math.max(1, reached), panels.length));
  booting = false;
})();`;
