const ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

export function attrs(map) {
  return Object.entries(map)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => `${k}="${escapeHtml(v)}"`)
    .join(" ");
}

export function badge(kind, label) {
  return `<span class="badge badge-${escapeHtml(kind)}">${escapeHtml(label)}</span>`;
}

export function verdictBadge(verdict, labels, kinds) {
  const kind = kinds[verdict] || "neutral";
  const label = labels[verdict] || verdict || "—";
  return badge(kind, label);
}

export function table({ head, rows, empty = "Sem registros.", sortable = false }) {
  const thead = head
    .map((h) =>
      sortable
        ? `<th><button type="button" class="sort-btn" title="Clique para ordenar">${h}<span class="sort-ind" aria-hidden="true"></span></button></th>`
        : `<th>${h}</th>`,
    )
    .join("");
  if (!rows.length) {
    return `<div class="empty">${escapeHtml(empty)}</div>`;
  }
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td>${cell}</td>`)
          .join("")}</tr>`,
    )
    .join("");
  return `<div class="table-wrap"><table${sortable ? ` class="sortable"` : ""}><thead><tr>${thead}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** Bolinha "?" que mostra um texto explicativo ao passar o mouse (ou ao focar). */
export function helpTip(html, label = "Como ler") {
  return `<div class="help-tip">
    <button type="button" class="help-dot" aria-label="${escapeHtml(label)}">?</button>
    <div class="help-pop" role="tooltip">${html}</div>
  </div>`;
}

/*
 * Ordenação no cliente para tabelas .sortable: clicar no cabeçalho ordena pela
 * coluna (asc → desc). Datas dd/mm/aaaa e números são comparados pelo valor;
 * o resto pelo texto, o que agrupa valores iguais.
 */
const SORT_SCRIPT = `<script>
(function () {
  function key(cell) {
    var t = (cell.textContent || "").replace(/\\s+/g, " ").trim();
    var d = t.match(/^(\\d{2})\\/(\\d{2})\\/(\\d{4})(?:\\D+(\\d{2}):(\\d{2}))?/);
    if (d) return { n: Date.UTC(+d[3], d[2] - 1, +d[1], +(d[4] || 0), +(d[5] || 0)) };
    var num = t.replace(/\\./g, "").replace(",", ".");
    if (t && /^-?[\\d.,]+$/.test(t) && !isNaN(parseFloat(num))) return { n: parseFloat(num) };
    return { s: t.toLocaleLowerCase("pt-BR") };
  }
  function cmp(a, b) {
    if (a.n !== undefined && b.n !== undefined) return a.n - b.n;
    var x = a.s !== undefined ? a.s : String(a.n), y = b.s !== undefined ? b.s : String(b.n);
    return x.localeCompare(y, "pt-BR", { numeric: true });
  }
  document.querySelectorAll("table.sortable").forEach(function (table) {
    var ths = table.tHead.rows[0].cells;
    Array.prototype.forEach.call(ths, function (th, col) {
      th.querySelector(".sort-btn").addEventListener("click", function () {
        var dir = th.getAttribute("aria-sort") === "ascending" ? -1 : 1;
        Array.prototype.forEach.call(ths, function (o) { o.removeAttribute("aria-sort"); });
        th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
        var body = table.tBodies[0];
        var rows = Array.prototype.slice.call(body.rows).map(function (r, i) {
          return { r: r, i: i, k: key(r.cells[col]) };
        });
        rows.sort(function (a, b) { return cmp(a.k, b.k) * dir || a.i - b.i; });
        rows.forEach(function (x) { body.appendChild(x.r); });
      });
    });
  });
})();
</script>`;

export function stat({ value, label, hint = "", tone = "" }) {
  return `<div class="stat ${tone ? `stat-${tone}` : ""}">
    <div class="stat-value">${escapeHtml(value)}</div>
    <div class="stat-label">${escapeHtml(label)}</div>
    ${hint ? `<div class="stat-hint">${escapeHtml(hint)}</div>` : ""}
  </div>`;
}

export function statsGrid(items) {
  if (!items.length) return `<div class="empty">Sem indicadores.</div>`;
  return `<div class="stats">${items.map(stat).join("")}</div>`;
}

export function notice({ tone = "", title, body }) {
  return `<div class="notice ${tone ? `notice-${tone}` : ""}">
    <strong>${escapeHtml(title)}</strong> ${body}
  </div>`;
}

export function section(title, body, { badgeHtml = "", id = "" } = {}) {
  return `<section ${id ? `id="${escapeHtml(id)}"` : ""}>
    <h2>${escapeHtml(title)} ${badgeHtml}</h2>
    ${body}
  </section>`;
}

const NAV = [
  { id: "overview", href: "/", label: "Visão geral" },
  { id: "samples", href: "/amostras", label: "Amostras" },
  { id: "timeline", href: "/resultados", label: "Resultados" },
  { id: "comparative", href: "/comparativo", label: "Comparativo" },
  { id: "limits", href: "/limites", label: "Limites" },
  { id: "admin", href: "/admin", label: "Editar dados" },
];

export function layout({ title, active = "overview", body, subtitle = "" }) {
  const nav = NAV.map(
    (item) =>
      `<a href="${item.href}" class="${item.id === active ? "active" : ""}">${item.label}</a>`,
  ).join("");

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/png" href="/img/icone_pagina.png">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="topbar">
  <a class="brand" href="/"><img src="/img/unisenai_logo.png" alt="UniSENAI"><span>Projeto IST</span></a>
  <nav>${nav}</nav>
  <a class="health-link" href="/health">/health</a>
</header>
<main>
${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ""}
${body}
</main>
<footer>Dashboard de conformidade — ensaios × limites por legislação (CONAMA · WHO · EU · EPA) · renderizado no servidor, sem etapa de build</footer>
${body.includes('class="sortable"') ? SORT_SCRIPT : ""}
</body>
</html>`;
}

export function notFoundPage(method, pathname) {
  return layout({
    title: "404 — página não encontrada",
    body: `<section>
      <div class="hero hero-warn">
        <div class="hero-mark">?</div>
        <div>
          <h1>404 — ${escapeHtml(method)} ${escapeHtml(pathname)}</h1>
          <p>Nenhuma rota registrada para este endereço.</p>
          <p><a href="/">← Voltar para a visão geral</a></p>
        </div>
      </div>
    </section>`,
  });
}

export function errorPage(title, message) {
  return layout({
    title,
    body: `<section>
      <div class="hero hero-bad">
        <div class="hero-mark">✕</div>
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(message)}</p>
          <p><a href="/">← Voltar para a visão geral</a></p>
        </div>
      </div>
    </section>`,
  });
}
