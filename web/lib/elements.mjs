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
  halogen: { label: "Halogênio", bg: "#e7f6fb", fg: "#0e7490" },
  noble_gas: { label: "Gás nobre", bg: "#fbe9f4", fg: "#be185d" },
  actinide: { label: "Actinídeo", bg: "#f3f7e6", fg: "#4d7c0f" },
};

/** Elementos usados no projeto: sigla, número atômico, nome em português, massa e família. */
const TABLE = {
  B: [5, "Boro", 10.81, "metalloid"],
  C: [6, "Carbono", 12.01, "nonmetal"],
  N: [7, "Nitrogênio", 14.01, "nonmetal"],
  O: [8, "Oxigênio", 16.0, "nonmetal"],
  F: [9, "Flúor", 19.0, "halogen"],
  P: [15, "Fósforo", 30.97, "nonmetal"],
  S: [16, "Enxofre", 32.06, "nonmetal"],
  Cl: [17, "Cloro", 35.45, "halogen"],
  Br: [35, "Bromo", 79.9, "halogen"],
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
  Rn: [86, "Radônio", "[222]", "noble_gas"],
  Ra: [88, "Rádio", "[226]", "alkaline_earth"],
  U: [92, "Urânio", 238.03, "actinide"],
};

export const SYMBOLS = Object.fromEntries(
  Object.entries(TABLE).map(([symbol, [number, name, mass, family]]) => [
    symbol,
    { symbol, number, name, mass, family },
  ]),
);

/**
 * Íons e moléculas do catálogo (não são elementos): o quadradinho mostra a
 * fórmula no lugar da sigla. A chave é o nome do arquivo SVG; family = cor
 * (a do elemento principal).
 */
export const FORMULAS = {
  cloreto: { text: "Cl⁻", name: "Cloreto", kind: "íon", mass: 35.45, family: "halogen" },
  fluoreto: { text: "F⁻", name: "Fluoreto", kind: "íon", mass: 19.0, family: "halogen" },
  bromato: { text: "BrO₃⁻", name: "Bromato", kind: "íon", mass: 127.9, family: "halogen" },
  clorato: { text: "ClO₃⁻", name: "Clorato", kind: "íon", mass: 83.45, family: "halogen" },
  clorito: { text: "ClO₂⁻", name: "Clorito", kind: "íon", mass: 67.45, family: "halogen" },
  cloro: { text: "Cl₂", name: "Cloro residual", kind: "gás", mass: 70.9, family: "halogen" },
  sulfato: { text: "SO₄²⁻", name: "Sulfato", kind: "íon", mass: 96.06, family: "nonmetal" },
  sulfeto_hidrogenio: { text: "H₂S", name: "Sulfeto de hidrogênio", kind: "gás", mass: 34.08, family: "nonmetal" },
  nitrato: { text: "NO₃⁻", name: "Nitrato", kind: "íon", mass: 62.0, family: "nonmetal" },
  nitrito: { text: "NO₂⁻", name: "Nitrito", kind: "íon", mass: 46.01, family: "nonmetal" },
  amonia: { text: "NH₃", name: "Amônia", kind: "gás", mass: 17.03, family: "nonmetal" },
  amonio: { text: "NH₄⁺", name: "Amônio", kind: "íon", mass: 18.04, family: "nonmetal" },
  cianeto: { text: "CN⁻", name: "Cianeto", kind: "íon", mass: 26.02, family: "nonmetal" },
  oxigenio: { text: "O₂", name: "Oxigênio dissolvido", kind: "gás", mass: 32.0, family: "nonmetal" },
  carbonato_calcio: { text: "CaCO₃", name: "Carbonato de cálcio", kind: "sal", mass: 100.09, family: "alkaline_earth" },
};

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
  // elemento medido "como total"
  phosphorus_total: { symbol: "P" },
  nitrogen_kjeldahl_total: { symbol: "N" },
  total_organic_carbon: { symbol: "C" },
  // íons e moléculas
  chloride: { formula: "cloreto" },
  fluoride: { formula: "fluoreto" },
  bromate: { formula: "bromato" },
  chlorate: { formula: "clorato" },
  chlorite: { formula: "clorito" },
  chloride_residual_free: { formula: "cloro", note: "livre" },
  chlorine_total_residual: { formula: "cloro", note: "total" },
  sulfate: { formula: "sulfato" },
  hydrogen_sulfide: { formula: "sulfeto_hidrogenio" },
  nitrate_as_n: { formula: "nitrato" },
  nitrite_as_n: { formula: "nitrito" },
  ammonia_as_n: { formula: "amonia" },
  ammonium: { formula: "amonio" },
  cyanide: { formula: "cianeto" },
  dissolved_oxygen: { formula: "oxigenio" },
  alkalinity: { formula: "carbonato_calcio" },
  total_hardness: { formula: "carbonato_calcio" },
};

// massa entre colchetes (string) = elemento radioativo, valor do isótopo mais estável
const fmtMass = (m) => (typeof m === "string" ? m : m.toFixed(2).replace(".", ","));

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

/** SVG de um íon/molécula: mesma moldura, fórmula no centro e o tipo no canto. */
export function formulaSvg(key) {
  const f = FORMULAS[key];
  if (!f) return "";
  const c = FAMILIES[f.family];
  const font = `'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif`;
  const len = [...f.text].length;
  const size = len <= 2 ? 26 : len <= 3 ? 22 : len <= 4 ? 19 : len <= 5 ? 16 : 14;
  const name = f.name.length > 14 ? f.name.split(" ")[0] : f.name;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${f.name} (${f.text})">
  <title>${f.name} — ${f.text} · ${f.kind}</title>
  <rect x="1.5" y="1.5" width="61" height="61" rx="10" fill="${c.bg}" stroke="${c.fg}" stroke-opacity="0.35" stroke-width="1.5"/>
  <text x="8" y="15" font-family="${font}" font-size="7.5" font-weight="600" fill="${c.fg}" fill-opacity="0.85">${f.kind}</text>
  <text x="56" y="15" font-family="${font}" font-size="7.5" text-anchor="end" fill="${c.fg}" fill-opacity="0.7">${fmtMass(f.mass)}</text>
  <text x="32" y="40" font-family="${font}" font-size="${size}" font-weight="700" text-anchor="middle" fill="${c.fg}">${f.text}</text>
  <text x="32" y="55" font-family="${font}" font-size="7.5" text-anchor="middle" fill="${c.fg}" fill-opacity="0.8">${name}</text>
</svg>
`;
}

/** Todos os arquivos a gerar: nome do arquivo → conteúdo SVG. */
export function allIconFiles() {
  const out = {};
  for (const symbol of Object.keys(SYMBOLS)) out[`${symbol}.svg`] = elementSvg(symbol);
  for (const key of Object.keys(FORMULAS)) out[`${key}.svg`] = formulaSvg(key);
  return out;
}

/**
 * Ícone para usar ao lado do nome do parâmetro. Vazio quando o parâmetro não
 * é elemento nem íon/molécula com fórmula (ex.: turbidez, pH, coliformes).
 */
export function elementIcon(parameterCode, { size = 28 } = {}) {
  const ref = ELEMENTS[parameterCode];
  if (!ref) return "";
  let file, title, alt;
  if (ref.formula) {
    const f = FORMULAS[ref.formula];
    file = ref.formula;
    alt = f.text;
    title = `${f.name} (${f.text}) · ${f.kind}`;
  } else {
    const el = SYMBOLS[ref.symbol];
    file = el.symbol;
    alt = el.symbol;
    title = `${el.name} (${el.symbol}) · Z ${el.number}`;
  }
  if (ref.note) title += ` · ${ref.note}`;
  const note = ref.note && ref.note.length <= 3 ? `<span class="el-note">${ref.note}</span>` : "";
  return `<span class="el-icon" style="--el-size:${size}px" title="${title}"><img src="/img/elementos/${file}.svg" alt="${alt}" width="${size}" height="${size}">${note}</span>`;
}
