/**
 * Ícones de elementos químicos no estilo "quadradinho da tabela periódica".
 *
 * ELEMENTS liga o código do parâmetro (test_parameters.code) ao elemento.
 * Os arquivos ficam em public/img/elementos/<Sigla>.svg e são gerados a partir
 * daqui com `npm run icons` — para mudar o desenho, edite elementSvg() e gere
 * de novo.
 */

/** Família na tabela periódica → cores (fundo, borda/sigla). */
export const FAMILIES = {
  alkali: { label: "Metal alcalino", bg: "#fde8e8", fg: "#b42318" },
  alkaline_earth: { label: "Metal alcalinoterroso", bg: "#fff1e0", fg: "#b54708" },
  transition: { label: "Metal de transição", bg: "#e8f0fb", fg: "#0b5cb8" },
  post_transition: { label: "Outro metal", bg: "#eef2f6", fg: "#475467" },
  metalloid: { label: "Semimetal", bg: "#e6f6f1", fg: "#0f766e" },
  nonmetal: { label: "Não metal", bg: "#f0ebfd", fg: "#6d28d9" },
  noble_gas: { label: "Gás nobre", bg: "#fbe9f4", fg: "#be185d" },
  actinide: { label: "Actinídeo", bg: "#f3f7e6", fg: "#4d7c0f" },
};

/** Elementos usados no projeto: sigla, número atômico, nome em português, massa e família. */
const TABLE = {
  B: [5, "Boro", 10.81, "metalloid"],
  Na: [11, "Sódio", 22.99, "alkali"],
  Al: [13, "Alumínio", 26.98, "post_transition"],
  Cr: [24, "Cromo", 52.0, "transition"],
  Mn: [25, "Manganês", 54.94, "transition"],
  Fe: [26, "Ferro", 55.85, "transition"],
  Ni: [28, "Níquel", 58.69, "transition"],
  Cu: [29, "Cobre", 63.55, "transition"],
  Zn: [30, "Zinco", 65.38, "transition"],
  As: [33, "Arsênio", 74.92, "metalloid"],
  Se: [34, "Selênio", 78.97, "nonmetal"],
  Ag: [47, "Prata", 107.87, "transition"],
  Cd: [48, "Cádmio", 112.41, "transition"],
  Sb: [51, "Antimônio", 121.76, "metalloid"],
  Ba: [56, "Bário", 137.33, "alkaline_earth"],
  Hg: [80, "Mercúrio", 200.59, "transition"],
  Pb: [82, "Chumbo", 207.2, "post_transition"],
  Rn: [86, "Radônio", 222, "noble_gas"],
  Ra: [88, "Rádio", 226, "alkaline_earth"],
  U: [92, "Urânio", 238.03, "actinide"],
};

export const SYMBOLS = Object.fromEntries(
  Object.entries(TABLE).map(([symbol, [number, name, mass, family]]) => [
    symbol,
    { symbol, number, name, mass, family },
  ]),
);

/** Código do parâmetro → sigla (+ observação curta quando é uma forma específica). */
export const ELEMENTS = {
  aluminum: { symbol: "Al" },
  antimony: { symbol: "Sb" },
  arsenic: { symbol: "As" },
  barium: { symbol: "Ba" },
  boron: { symbol: "B" },
  cadmium: { symbol: "Cd" },
  chromium_vi: { symbol: "Cr", note: "VI" },
  total_chromium: { symbol: "Cr" },
  copper: { symbol: "Cu" },
  iron: { symbol: "Fe" },
  lead: { symbol: "Pb" },
  manganese: { symbol: "Mn" },
  mercury: { symbol: "Hg" },
  nickel: { symbol: "Ni" },
  selenium: { symbol: "Se" },
  silver: { symbol: "Ag" },
  sodium: { symbol: "Na" },
  uranium: { symbol: "U" },
  zinc: { symbol: "Zn" },
  radon: { symbol: "Rn" },
  radium_combined: { symbol: "Ra" },
};

const fmtMass = (m) => (Number.isInteger(m) ? `[${m}]` : m.toFixed(2).replace(".", ","));

/** SVG completo do elemento (64×64, escala sem perder nitidez). */
export function elementSvg(symbol) {
  const el = SYMBOLS[symbol];
  if (!el) return "";
  const c = FAMILIES[el.family];
  const font = `'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif`;
  const symSize = symbol.length > 1 ? 26 : 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${el.name} (${symbol}), número atômico ${el.number}">
  <title>${el.name} — ${symbol} · Z ${el.number} · ${c.label}</title>
  <rect x="1.5" y="1.5" width="61" height="61" rx="10" fill="${c.bg}" stroke="${c.fg}" stroke-opacity="0.35" stroke-width="1.5"/>
  <text x="8" y="15" font-family="${font}" font-size="10" font-weight="600" fill="${c.fg}" fill-opacity="0.85">${el.number}</text>
  <text x="56" y="15" font-family="${font}" font-size="7.5" text-anchor="end" fill="${c.fg}" fill-opacity="0.7">${fmtMass(el.mass)}</text>
  <text x="32" y="${symbol.length > 1 ? 41 : 42}" font-family="${font}" font-size="${symSize}" font-weight="700" text-anchor="middle" fill="${c.fg}">${symbol}</text>
  <text x="32" y="55" font-family="${font}" font-size="7.5" text-anchor="middle" fill="${c.fg}" fill-opacity="0.8">${el.name}</text>
</svg>
`;
}

/**
 * Ícone para usar ao lado do nome do parâmetro. Vazio quando o parâmetro não
 * é um elemento (ex.: turbidez, pH, coliformes).
 */
export function elementIcon(parameterCode, { size = 28 } = {}) {
  const ref = ELEMENTS[parameterCode];
  if (!ref) return "";
  const el = SYMBOLS[ref.symbol];
  const note = ref.note ? `<span class="el-note">${ref.note}</span>` : "";
  return `<span class="el-icon" style="--el-size:${size}px" title="${el.name} (${el.symbol}) · Z ${el.number}${ref.note ? ` · forma ${ref.note}` : ""}"><img src="/img/elementos/${el.symbol}.svg" alt="${el.symbol}" width="${size}" height="${size}">${note}</span>`;
}
