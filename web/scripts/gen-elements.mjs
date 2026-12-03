// Gera public/img/elementos/<Sigla>.svg a partir de lib/elements.mjs.
// Uso: npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SYMBOLS, elementSvg } from "../lib/elements.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "img", "elementos");
mkdirSync(out, { recursive: true });
for (const symbol of Object.keys(SYMBOLS)) {
  writeFileSync(join(out, `${symbol}.svg`), elementSvg(symbol), "utf8");
}
console.log(`${Object.keys(SYMBOLS).length} ícones gerados em ${out}`);
