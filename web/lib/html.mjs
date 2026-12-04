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

/**
 * <option>s de parâmetros em dois grupos: primeiro os que têm resultados
 * medidos, depois os que só têm limite cadastrado (nada para traçar ainda).
 */
export function parameterOptions(catalog, selected, label = (p) => escapeHtml(p.name)) {
  const opt = (p) =>
    `<option value="${escapeHtml(p.code)}" ${p.code === selected ? "selected" : ""}>${label(p)}</option>`;
  const withData = catalog.filter((p) => Number(p.result_count) > 0);
  const without = catalog.filter((p) => !(Number(p.result_count) > 0));
  if (!withData.length || !without.length) return catalog.map(opt).join("");
  return `<optgroup label="Com resultados (${withData.length})">${withData.map(opt).join("")}</optgroup>` +
    `<optgroup label="Sem resultados — só limites (${without.length})">${without.map(opt).join("")}</optgroup>`;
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

/**
 * rowLinks: um href por linha (ou null) — a linha inteira vira clicável.
 * toolbar:  HTML de uma faixa fina grudada no topo da tabela (ex.: contagens).
 */
export function table({ head, rows, empty = "Sem registros.", sortable = false, rowLinks = null, toolbar = "" }) {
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
    .map((row, i) => {
      const href = rowLinks && rowLinks[i];
      const attrsHtml = href ? ` class="row-link" data-href="${escapeHtml(href)}"` : "";
      return `<tr${attrsHtml}>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
    })
    .join("");
  const wrap = `<div class="table-wrap"><table${sortable ? ` class="sortable"` : ""}><thead><tr>${thead}</tr></thead><tbody>${body}</tbody></table></div>`;
  return toolbar ? `<div class="table-card"><div class="table-toolbar">${toolbar}</div>${wrap}</div>` : wrap;
}

/** Bolinha "?" que mostra um texto explicativo ao passar o mouse (ou ao focar). */
export function helpTip(html, label = "Como ler", { align = "left" } = {}) {
  return `<div class="help-tip${align === "right" ? " help-tip-right" : ""}">
    <button type="button" class="help-dot" aria-label="${escapeHtml(label)}">?</button>
    <div class="help-pop" role="tooltip">${html}</div>
  </div>`;
}

/*
 * Ordenação no cliente para tabelas .sortable: clicar no cabeçalho ordena pela
 * coluna (asc → desc). Datas dd/mm/aaaa e números são comparados pelo valor;
 * o resto pelo texto, o que agrupa valores iguais.
 */
/*
 * Dropdown estilizado para os <select> dos filtros: o <select> nativo continua
 * no formulário (envio e acessibilidade), escondido; a lista visível é nossa.
 */
const SELECT_SCRIPT = `<script>
(function () {
  var open = null;
  function close(w) {
    if (!w) return;
    w.classList.remove("open");
    w.querySelector(".cselect-btn").setAttribute("aria-expanded", "false");
    if (open === w) open = null;
  }
  document.addEventListener("click", function (e) {
    if (open && !open.contains(e.target)) close(open);
  });
  document.querySelectorAll(".filters select").forEach(function (sel, n) {
    var w = document.createElement("div");
    w.className = "cselect";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cselect-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    var txt = document.createElement("span");
    btn.appendChild(txt);
    var list = document.createElement("ul");
    list.className = "cselect-list";
    list.setAttribute("role", "listbox");
    list.id = "cselect-" + n;
    btn.setAttribute("aria-controls", list.id);
    sel.parentNode.insertBefore(w, sel);
    w.appendChild(btn);
    w.appendChild(list);
    w.appendChild(sel);
    sel.classList.add("cselect-native");
    sel.tabIndex = -1;
    sel.setAttribute("aria-hidden", "true");

    var lastGroup = null;
    var items = Array.prototype.map.call(sel.options, function (o, i) {
      // <optgroup>: um título não clicável antes do primeiro item do grupo
      var g = o.parentNode.tagName === "OPTGROUP" ? o.parentNode : null;
      if (g && g !== lastGroup) {
        var head = document.createElement("li");
        head.className = "cselect-group";
        head.setAttribute("role", "presentation");
        head.textContent = g.label;
        head.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); });
        list.appendChild(head);
      }
      lastGroup = g;
      var li = document.createElement("li");
      li.setAttribute("role", "option");
      li.textContent = o.textContent;
      // preventDefault: o <li> fica dentro do <label>; sem isso o label
      // repassa o clique ao botão e a lista reabre.
      li.addEventListener("click", function (e) { e.preventDefault(); choose(i); close(w); btn.focus(); });
      li.addEventListener("mousemove", function () { focusItem(i); });
      list.appendChild(li);
      return li;
    });
    var active = sel.selectedIndex;
    function sync() {
      txt.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : "";
      items.forEach(function (li, i) { li.setAttribute("aria-selected", i === sel.selectedIndex ? "true" : "false"); });
    }
    function focusItem(i) {
      active = Math.max(0, Math.min(items.length - 1, i));
      items.forEach(function (li, j) { li.classList.toggle("active", j === active); });
    }
    function choose(i) {
      if (sel.selectedIndex !== i) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      sync();
    }
    function show() {
      if (open && open !== w) close(open);
      w.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      open = w;
      focusItem(sel.selectedIndex);
      var li = items[active];
      if (li) list.scrollTop = li.offsetTop - list.clientHeight / 2 + li.offsetHeight / 2;
    }
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      w.classList.contains("open") ? close(w) : show();
    });
    btn.addEventListener("keydown", function (e) {
      var isOpen = w.classList.contains("open");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) { show(); return; }
        focusItem(active + (e.key === "ArrowDown" ? 1 : -1));
        items[active].scrollIntoView({ block: "nearest" });
      } else if ((e.key === "Enter" || e.key === " ") && isOpen) {
        e.preventDefault();
        choose(active);
        close(w);
      } else if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        close(w);
      }
    });
    sync();
  });
})();
</script>`;

/*
 * Cartão de hover dos gráficos: cada ponto (.chart-pt) traz um JSON em
 * data-tip; o cartão é montado com textContent (nada de HTML vindo do dado).
 * Clique (ou Enter) num ponto com data-href abre a amostra.
 */
const CHART_TIP_SCRIPT = `<script>
(function () {
  var tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  var current = null;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function show(pt) {
    var d;
    try { d = JSON.parse(pt.getAttribute("data-tip")); } catch (e) { return; }
    current = pt;
    tip.innerHTML = "";
    var head = el("div", "chart-tip-head");
    var sw = el("span", "chart-tip-swatch"); sw.style.background = d.color;
    head.appendChild(sw);
    head.appendChild(el("strong", "", d.title));
    head.appendChild(el("span", "chart-tip-status " + (d.bad ? "is-bad" : d.unknown ? "is-unknown" : "is-ok"), d.status));
    tip.appendChild(head);
    tip.appendChild(el("div", "chart-tip-value" + (d.bad ? " is-bad" : ""), d.value));
    var dl = el("dl", "chart-tip-rows");
    (d.rows || []).forEach(function (r) { dl.appendChild(el("dt", "", r[0])); dl.appendChild(el("dd", "", r[1])); });
    tip.appendChild(dl);
    if (d.laws && d.laws.length) {
      var ul = el("ul", "chart-tip-laws");
      d.laws.forEach(function (l) {
        var li = el("li");
        li.appendChild(el("span", "chart-tip-law", l.law));
        li.appendChild(el("span", "chart-tip-limit", l.limit));
        li.appendChild(el("span", "badge badge-" + l.kind, l.verdict));
        ul.appendChild(li);
      });
      tip.appendChild(ul);
    }
    if (pt.getAttribute("data-href")) tip.appendChild(el("div", "chart-tip-hint", "clique para abrir a amostra"));
    pt.classList.add("is-active");
    tip.classList.add("open");
    place(pt);
  }
  function place(pt) {
    var r = pt.querySelector(".chart-dot").getBoundingClientRect();
    var w = tip.offsetWidth, h = tip.offsetHeight, gap = 12;
    var x = r.left + r.width / 2 + gap;
    if (x + w > window.innerWidth - 8) x = r.left + r.width / 2 - gap - w;
    var y = r.top + r.height / 2 - h / 2;
    y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = y + "px";
  }
  function hide() {
    if (current) current.classList.remove("is-active");
    current = null;
    tip.classList.remove("open");
  }
  document.querySelectorAll(".chart-pt[data-tip]").forEach(function (pt) {
    pt.addEventListener("mouseenter", function () { show(pt); });
    pt.addEventListener("mouseleave", hide);
    pt.addEventListener("focus", function () { show(pt); });
    pt.addEventListener("blur", hide);
    var href = pt.getAttribute("data-href");
    if (href) {
      pt.addEventListener("click", function () { location.href = href; });
      pt.addEventListener("keydown", function (e) { if (e.key === "Enter") location.href = href; });
    }
  });
  window.addEventListener("scroll", function () { if (current) place(current); }, { passive: true });
})();
</script>`;

/* Linha clicável (.row-link): clique em qualquer lugar da linha abre data-href;
   links e botões dentro dela continuam funcionando normalmente. Ctrl/⌘ abre em nova aba. */
const ROW_LINK_SCRIPT = `<script>
(function () {
  document.querySelectorAll("tr.row-link").forEach(function (tr) {
    tr.addEventListener("click", function (e) {
      if (e.target.closest("a, button, input, select, label")) return;
      if (window.getSelection && String(window.getSelection())) return; // estava selecionando texto
      var href = tr.getAttribute("data-href");
      if (e.ctrlKey || e.metaKey) window.open(href, "_blank");
      else location.href = href;
    });
  });
})();
</script>`;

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
  { id: "new", href: "/nova-analise", label: "+ Nova análise", cta: true },
];

export function layout({ title, active = "overview", body, subtitle = "" }) {
  const link = (item) =>
    `<a href="${item.href}" class="${[item.id === active ? "active" : "", item.cta ? "nav-cta" : ""].join(" ").trim()}">${item.label}</a>`;
  // links no centro; a chamada para ação ("+ Nova análise") fica à direita
  const nav = NAV.filter((item) => !item.cta).map(link).join("");
  const cta = NAV.filter((item) => item.cta).map(link).join("");

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/png" href="/img/icone_pagina.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="topbar">
  <a class="brand" href="/"><img src="/img/unisenai_logo.png" alt="UniSENAI"><span>Projeto IST</span></a>
  <nav>${nav}</nav>
  <div class="topbar-cta">${cta}</div>
</header>
<main>
${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ""}
${body}
</main>
<footer>Dashboard de conformidade — ensaios × limites por legislação (CONAMA · WHO · EU · EPA) · renderizado no servidor, sem etapa de build</footer>
${body.includes('class="sortable"') ? SORT_SCRIPT : ""}
${body.includes('class="filters') ? SELECT_SCRIPT : ""}
${body.includes("data-tip=") ? CHART_TIP_SCRIPT : ""}
${body.includes('class="row-link"') ? ROW_LINK_SCRIPT : ""}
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
