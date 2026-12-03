#!/usr/bin/env node
/**
 * Alternativa SEM Docker ao docker-compose.yml: sobe um PostgreSQL embutido
 * (pacote npm embedded-postgres) com as MESMAS credenciais e porta do compose,
 * então o DATABASE_URL do .env.example funciona sem mudança:
 *
 *   postgres://waterquality:waterquality@127.0.0.1:5433/waterquality
 *
 *   npm run db:local   sobe o banco e fica rodando (Ctrl+C para parar).
 *                      No primeiro boot aplica, em ordem, db/init/*.sql
 *                      (schema + dados oficiais), igual ao container.
 *
 * Os dumps de db/init são do pg_dump (formato psql: \restrict, COPY … FROM
 * stdin). Como o pacote não traz o psql, este script executa os comandos SQL
 * pelo driver pg e envia os blocos COPY via pg-copy-streams.
 *
 * Dados em local-db/data/ (ignorado pelo git). Resetar do zero: apague a
 * pasta e rode de novo.
 */
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { from as copyFrom } from "pg-copy-streams";
import { finished } from "node:stream/promises";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(here, "data");
const INIT_DIR = join(here, "..", "db", "init");
const PORT = Number(process.env.PGPORT || 5433);
const USER = "waterquality";
const PASSWORD = "waterquality";
const DB = "waterquality";

const server = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: (e) => console.error("[pg]", e?.message ?? e),
});

if (!existsSync(join(DATA_DIR, "PG_VERSION"))) {
  console.log("[db] inicializando cluster em local-db/data …");
  await server.initialise();
}
await server.start();
console.log(`[db] Postgres no ar em 127.0.0.1:${PORT}`);

try {
  await server.createDatabase(DB);
  console.log(`[db] banco ${DB} criado`);
} catch {
  /* já existe */
}

const client = new pg.Client({
  host: "127.0.0.1", port: PORT, user: USER, password: PASSWORD, database: DB,
});
await client.connect();
try {
  const has = await client.query("SELECT to_regclass('public.test_parameters') AS t");
  if (!has.rows[0].t) {
    const files = readdirSync(INIT_DIR).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      console.log(`[db] aplicando db/init/${file} …`);
      await runPsqlDump(client, readFileSync(join(INIT_DIR, file), "utf8"));
    }
    const { rows } = await client.query(`
      SELECT (SELECT count(*) FROM public.legislations)::int AS leis,
             (SELECT count(*) FROM public.legislation_limits)::int AS limites,
             (SELECT count(*) FROM public.test_parameters)::int AS parametros,
             (SELECT count(*) FROM public.samples)::int AS amostras`);
    const c = rows[0];
    console.log(
      `[db] carregado: ${c.leis} legislações, ${c.limites} limites, ` +
        `${c.parametros} parâmetros, ${c.amostras} amostras`,
    );
  } else {
    console.log("[db] banco já inicializado");
  }
} catch (err) {
  console.error("[db] erro ao preparar o banco:", err.message);
  await client.end();
  await server.stop();
  process.exit(1);
}
await client.end();

console.log(`[db] DATABASE_URL=postgres://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB}`);
console.log("[db] pronto — Ctrl+C para parar.");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  console.log("\n[db] parando …");
  await server.stop();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);

/**
 * Executa um arquivo gerado pelo pg_dump (formato texto/psql) sem o psql:
 * meta-comandos (\restrict, \unrestrict…) são ignorados; blocos
 * "COPY … FROM stdin;" até "\." vão por COPY; o resto vai como SQL.
 */
async function runPsqlDump(c, text) {
  const lines = text.split(/\r?\n/);
  let sql = [];
  let copy = null;
  const flush = async () => {
    const stmt = sql.join("\n").trim();
    sql = [];
    if (stmt) await c.query(stmt);
  };
  for (const line of lines) {
    if (copy) {
      if (line === "\\.") {
        const stream = c.query(copyFrom(copy.stmt));
        stream.end(copy.rows.length ? copy.rows.join("\n") + "\n" : "");
        await finished(stream);
        copy = null;
      } else {
        copy.rows.push(line);
      }
      continue;
    }
    if (line.startsWith("\\")) continue;
    if (/^COPY .* FROM stdin;$/.test(line)) {
      await flush();
      copy = { stmt: line, rows: [] };
      continue;
    }
    sql.push(line);
  }
  await flush();
}
