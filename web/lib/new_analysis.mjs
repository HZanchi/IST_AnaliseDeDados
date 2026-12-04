/**
 * Assistente "Nova análise": o que a página precisa para guiar o cadastro
 * (pontos, parâmetros, limites, valores típicos) e a gravação em uma
 * transação só — amostra + resultados + vereditos.
 */
import { getPool, query } from "./db.mjs";
import { evaluate, limitApplies, limitSnapshot } from "./verdicts.mjs";

export const RULE_VERSION = "dashboard-basic-v1";
export const EVALUATED_BY = "assistente-nova-analise";

/** Tipo do ponto de coleta → matriz da amostra (sugestão inicial do assistente). */
export const SOURCE_TO_MATRIX = {
  surface: "surface",
  ground: "ground",
  treated_distribution: "tap",
  tap: "tap",
  effluent: "effluent",
  marine: "marine",
  rainfall: "precipitation",
  other: "other",
};

export const MATRICES = ["surface", "ground", "tap", "effluent", "marine", "precipitation", "other"];

/** Próximo código livre no formato IST-AAAA-NNN. */
export async function nextSampleCode(db = { query }, year = new Date().getFullYear()) {
  const prefix = `IST-${year}-`;
  const res = await db.query(
    `SELECT max(substring(code::text FROM '^IST-[0-9]{4}-([0-9]+)$')::int) AS n
       FROM samples WHERE code::text LIKE $1`,
    [`${prefix}%`],
  );
  const n = (res.rows[0].n || 0) + 1;
  return `${prefix}${String(n).padStart(3, "0")}`;
}

export async function getWizardContext() {
  const [points, params, limits, typical, analysts, code] = await Promise.all([
    query(
      `SELECT id, code, name, source_type, water_body, region
         FROM sampling_points WHERE active ORDER BY name`,
    ),
    query(
      `SELECT tp.id, tp.code, tp.name, tp.unit, tp.category,
              (SELECT count(*) FROM results r WHERE r.parameter_id = tp.id)::int AS result_count
         FROM test_parameters tp
        WHERE EXISTS (SELECT 1 FROM legislation_limits ll WHERE ll.parameter_id = tp.id)
           OR EXISTS (SELECT 1 FROM results r WHERE r.parameter_id = tp.id)
        ORDER BY tp.name`,
    ),
    query(
      `SELECT ll.id, tp.code AS parameter_code, ll.limit_kind, ll.limit_value,
              ll.limit_lower, ll.limit_upper, ll.limit_text, ll.unit,
              ll.applies_to_matrix, ll.effective_from::text, ll.effective_to::text,
              ll.conversion_status, ll.citation,
              l.short_name AS law_short_name, l.code AS law_code
         FROM legislation_limits ll
         JOIN legislations l ON l.id = ll.legislation_id
         JOIN test_parameters tp ON tp.id = ll.parameter_id
        ORDER BY l.short_name`,
    ),
    // mediana do que já foi medido, por parâmetro e matriz — para "preencher valores típicos"
    query(
      `SELECT tp.code AS parameter_code, s.matrix,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY r.value_numeric) AS median
         FROM results r
         JOIN samples s ON s.id = r.sample_id
         JOIN test_parameters tp ON tp.id = r.parameter_id
        WHERE r.value_numeric IS NOT NULL AND r.data_status <> 'rejected'
        GROUP BY 1, 2`,
    ),
    query(
      `SELECT DISTINCT analyst FROM results WHERE analyst IS NOT NULL AND analyst <> '' ORDER BY 1`,
    ),
    nextSampleCode(),
  ]);

  const typicalByMatrix = {};
  for (const row of typical.rows) {
    (typicalByMatrix[row.matrix] ||= {})[row.parameter_code] = Number(row.median);
  }

  return {
    points: points.rows,
    params: params.rows,
    limits: limits.rows,
    typical: typicalByMatrix,
    analysts: analysts.rows.map((r) => r.analyst),
    nextCode: code,
  };
}

/** "0,5" → 0.5; "<0,5" → { value: 0.5, censored: "below_dl" }. */
export function parseValue(raw) {
  const text = String(raw ?? "").trim().replace(/\s+/g, "");
  if (!text) return null;
  const censored = text.startsWith("<");
  const num = Number((censored ? text.slice(1) : text).replace(",", "."));
  if (!Number.isFinite(num)) return { error: true };
  return { value: num, censored: censored ? "below_dl" : null };
}

/** Datetime-local do formulário (horário de Brasília, sem horário de verão). */
export function parseCollectedAt(raw) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(raw || "").trim());
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Valida o formulário. Devolve { input, errors } — erros com o passo onde
 * o usuário corrige.
 */
export function validateAnalysis(body, ctx) {
  const errors = [];
  const point = ctx.points.find((p) => p.id === body.point);
  if (!point) errors.push({ step: 1, message: "Escolha o ponto onde a água foi coletada." });

  const matrix = MATRICES.includes(body.matrix) ? body.matrix : point ? SOURCE_TO_MATRIX[point.source_type] : null;
  if (!matrix) errors.push({ step: 1, message: "Informe a matriz (tipo de água) da amostra." });

  const collectedAt = parseCollectedAt(body.collected_at);
  if (!collectedAt) {
    errors.push({ step: 2, message: "Informe a data e a hora da coleta." });
  } else if (collectedAt.getTime() > Date.now() + 5 * 60 * 1000) {
    errors.push({ step: 2, message: "A data da coleta está no futuro." });
  }

  const results = [];
  const badValues = [];
  for (const p of ctx.params) {
    const parsed = parseValue(body[`v_${p.code}`]);
    if (!parsed) continue;
    if (parsed.error) {
      badValues.push(p.name);
      continue;
    }
    if (parsed.value < 0 && p.code !== "ph") {
      badValues.push(p.name);
      continue;
    }
    results.push({ param: p, ...parsed });
  }
  if (badValues.length) {
    errors.push({ step: 3, message: `Valor inválido em: ${badValues.join(", ")}. Use número (ex.: 7,2) ou "<0,5" para abaixo do limite de detecção.` });
  } else if (!results.length) {
    errors.push({ step: 3, message: "Preencha o resultado de pelo menos um parâmetro." });
  }

  const clean = (v, max = 200) => {
    const t = String(v ?? "").trim().slice(0, max);
    return t || null;
  };
  return {
    errors,
    input: {
      point,
      matrix,
      collectedAt,
      collectedBy: clean(body.collected_by),
      analyst: clean(body.analyst),
      notes: clean(body.notes, 1000),
      results,
    },
  };
}

/** Grava amostra, resultados e vereditos numa transação. Devolve o código. */
export async function createAnalysis(input, ctx) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const code = await nextSampleCode(client, input.collectedAt.getFullYear());
    const now = new Date();
    const sample = await client.query(
      `INSERT INTO samples
         (sampling_point_id, code, collected_at, matrix, status, received_at,
          collected_by, field_notes, metadata)
       VALUES ($1,$2,$3,$4,'reported',$5,$6,$7,$8::jsonb)
       RETURNING id`,
      [
        input.point.id,
        code,
        input.collectedAt,
        input.matrix,
        now,
        input.collectedBy,
        input.notes,
        JSON.stringify({ fonte: "assistente nova análise" }),
      ],
    );
    const sampleId = sample.rows[0].id;
    const dayIso = input.collectedAt.toISOString();

    for (const r of input.results) {
      const res = await client.query(
        `INSERT INTO results
           (sample_id, parameter_id, replicate, value_numeric, unit, censored,
            detection_limit, data_status, analyst, measured_at, reported_at, metadata)
         VALUES ($1,$2,1,$3,$4,$5,$6,'final',$7,$8,$8,$9::jsonb)
         RETURNING id`,
        [
          sampleId,
          r.param.id,
          r.value,
          r.param.unit,
          r.censored,
          r.censored ? r.value : null,
          input.analyst,
          now,
          JSON.stringify({ fonte: "assistente nova análise" }),
        ],
      );
      const applicable = ctx.limits.filter(
        (ll) => ll.parameter_code === r.param.code && limitApplies(ll, input.matrix, dayIso),
      );
      for (const limit of applicable) {
        const outcome = evaluate(r.value, r.param.unit, limit, Boolean(r.censored), "final");
        if (!outcome) continue;
        await client.query(
          `INSERT INTO compliance_verdicts
             (result_id, legislation_limit_id, verdict, evaluated_value_numeric,
              evaluated_unit, reason, limit_snapshot, rule_version, evaluated_by, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            res.rows[0].id,
            limit.id,
            outcome.verdict,
            r.value,
            r.param.unit,
            outcome.reason,
            JSON.stringify(limitSnapshot(limit)),
            RULE_VERSION,
            EVALUATED_BY,
            "veredito calculado no cadastro — regra básica do dashboard, não a regra oficial do projeto de dados",
          ],
        );
      }
    }
    await client.query("COMMIT");
    return code;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
