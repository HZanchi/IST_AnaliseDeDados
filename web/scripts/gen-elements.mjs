// Gera public/img/elementos/<Sigla>.svg a partir de lib/elements.mjs.
// Uso: npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { allIconFiles } from "../lib/elements.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "img", "elementos");
mkdirSync(out, { recursive: true });
const files = allIconFiles();
for (const [name, svg] of Object.entries(files)) writeFileSync(join(out, name), svg, "utf8");
console.log(`${Object.keys(files).length} ícones gerados em ${out}`);
