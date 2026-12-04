/**
 * Regra básica de veredito (NÃO é a regra oficial do projeto de dados):
 * compara o valor na unidade canônica contra o limite, respeitando unidade,
 * censura e estado do dado. Usada pelo seed de demonstração, pelo assistente
 * "Nova análise" (gravação) e — serializada com toString() — pela prévia ao
 * vivo no navegador. Por isso as duas funções abaixo precisam ficar puras e
 * autocontidas (sem imports, sem variáveis de fora).
 */

/**
 * O limite julga a amostra? Espelho de limit_applies_to_matrix() no banco
 * (PRO-13): 'any' casa com tudo; um valor físico casa só com a própria
 * matriz. Datas de vigência em 'AAAA-MM-DD'.
 */
export function limitApplies(limit, matrix, dateIso) {
  // o driver pg devolve colunas date como Date; o navegador recebe texto
  const ymd = (d) => (!d ? "" : d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
  const day = ymd(dateIso);
  const from = ymd(limit.effective_from);
  const to = ymd(limit.effective_to);
  return (
    (limit.applies_to_matrix === "any" || limit.applies_to_matrix === matrix) &&
    (!from || from <= day) &&
    (!to || to >= day)
  );
}

export function evaluate(value, unit, limit, censored, dataStatus) {
  if (dataStatus === "preliminary") {
    return { verdict: "indeterminate", reason: "resultado preliminar — aguarda laudo final" };
  }
  const blank = (x) => x === null || x === undefined || x === "";
  const pending =
    (limit.limit_kind === "max" || limit.limit_kind === "min")
      ? blank(limit.limit_value)
      : limit.limit_kind === "range"
        ? blank(limit.limit_lower) || blank(limit.limit_upper)
        : false;
  if (pending) {
    return {
      verdict: "indeterminate",
      reason: "limite publicado sem valor canônico — conversão pendente, exige conferência humana",
    };
  }
  if (unit && limit.unit && unit !== limit.unit) {
    return {
      verdict: "indeterminate",
      reason: `unidade do resultado (${unit}) difere da unidade canônica do limite (${limit.unit})`,
    };
  }
  if (limit.limit_kind === "text") {
    return { verdict: "indeterminate", reason: "limite textual — exige conferência manual" };
  }

  const v = Number(value);
  const cmp = (ok, reasonOk, reasonBad) =>
    ok
      ? { verdict: "compliant", reason: censored ? `censurado (${reasonOk})` : reasonOk }
      : { verdict: "non_compliant", reason: censored ? `censurado (${reasonBad})` : reasonBad };

  if (limit.limit_kind === "max") {
    const lim = Number(limit.limit_value);
    if (censored) {
      // valor censurado: só dá para afirmar conformidade quando o próprio LD
      // já está dentro do limite (o valor real é < LD ≤ limite).
      return v <= lim
        ? { verdict: "compliant", reason: `resultado abaixo do limite de detecção (${v}), que já está dentro do limite ${lim}` }
        : { verdict: "indeterminate", reason: `resultado censurado e limite de detecção ${v} acima do limite legal ${lim}` };
    }
    return cmp(v <= lim, `valor ${v} ≤ limite ${lim}`, `valor ${v} > limite ${lim}`);
  }
  if (limit.limit_kind === "min") {
    const lim = Number(limit.limit_value);
    if (censored) {
      return { verdict: "indeterminate", reason: "resultado censurado não permite avaliar um limite mínimo" };
    }
    return cmp(v >= lim, `valor ${v} ≥ limite ${lim}`, `valor ${v} < limite ${lim}`);
  }
  if (limit.limit_kind === "range") {
    const lo = Number(limit.limit_lower);
    const hi = Number(limit.limit_upper);
    if (censored) {
      return { verdict: "indeterminate", reason: "resultado censurado não permite avaliar uma faixa" };
    }
    return cmp(v >= lo && v <= hi, `valor ${v} dentro de ${lo}–${hi}`, `valor ${v} fora de ${lo}–${hi}`);
  }
  return null;
}

/** Retrato do limite gravado junto com o veredito (auditoria). */
export function limitSnapshot(limit) {
  return {
    limit_kind: limit.limit_kind,
    limit_value: limit.limit_value,
    limit_lower: limit.limit_lower,
    limit_upper: limit.limit_upper,
    unit: limit.unit,
    law: limit.law_code,
    citation: limit.citation,
  };
}
