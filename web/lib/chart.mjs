const WIDTH = 760;
const HEIGHT = 280;
const PAD = { top: 18, right: 20, bottom: 40, left: 64 };

/** Cores das séries (ponto de coleta). Vermelho fica reservado para "fora do limite". */
export const SERIES_COLORS = ["#0b5cb8", "#7c3aed", "#0f766e", "#b45309", "#be185d", "#475569"];

function niceStep(raw) {
  if (raw <= 0) return 1;
  const exp = Math.floor(Math.log10(raw));
  const base = 10 ** exp;
  const frac = raw / base;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  return nice * base;
}

function tickValues(min, max, count) {
  if (min === max) return [min];
  const step = niceStep((max - min) / Math.max(1, count - 1));
  const start = Math.ceil(min / step) * step;
  const out = [];
  for (let v = start; v <= max + step * 1e-6 && out.length < 12; v += step) {
    out.push(Number(v.toFixed(10)));
  }
  if (!out.length) out.push(min, max);
  return out;
}

function fmtAxis(v) {
  const abs = Math.abs(v);
  if (abs !== 0 && (abs < 0.01 || abs >= 10000)) {
    return v.toExponential(1);
  }
  return Number(v.toFixed(3)).toLocaleString("pt-BR", {
    maximumFractionDigits: 3,
  });
}

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const toMs = (t) => (t instanceof Date ? t.getTime() : new Date(t).getTime());

/**
 * Série temporal em SVG, renderizada no servidor.
 *
 * series:     [{ name, color, points: [{ t, y, label, bad }] }]  — uma linha por série
 *             (ex.: um ponto de coleta); pontos com bad=true ficam vermelhos.
 * thresholds: [{ y, kind: "max"|"min", label }] — só os limites que valem para estas séries.
 * tRange:     [min, max] opcional, para alinhar o eixo do tempo entre vários gráficos.
 */
export function timeChart({ series = [], thresholds = [], yUnit = "", tRange = null }) {
  const lines = series
    .map((s) => ({
      ...s,
      data: s.points
        .map((p) => ({
          t: toMs(p.t),
          y: Number(p.y),
          label: p.label || "",
          bad: !!p.bad,
          unknown: !p.bad && !!p.unknown,
          tip: p.tip || null,
          href: p.href || "",
        }))
        .filter((p) => !Number.isNaN(p.t) && !Number.isNaN(p.y))
        .sort((a, b) => a.t - b.t),
    }))
    .filter((s) => s.data.length);
  if (!lines.length) return "";
  const all = lines.flatMap((s) => s.data);

  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;

  let tMin = tRange ? toMs(tRange[0]) : Math.min(...all.map((d) => d.t));
  let tMax = tRange ? toMs(tRange[1]) : Math.max(...all.map((d) => d.t));
  const tPad = Math.max((tMax - tMin) * 0.03, 12 * 3600 * 1000);
  tMin -= tPad;
  tMax += tPad;

  // limites iguais (mesmo valor e tipo) viram uma linha só, com as leis juntas no rótulo
  const merged = new Map();
  for (const th of thresholds) {
    if (!th || th.y === null || th.y === undefined || Number.isNaN(Number(th.y))) continue;
    const key = `${th.kind}|${Number(th.y)}`;
    if (!merged.has(key)) merged.set(key, { y: Number(th.y), kind: th.kind, head: th.head, laws: [] });
    merged.get(key).laws.push(th.law);
  }
  const limits = [...merged.values()];

  const yValues = [...all.map((d) => d.y), ...limits.map((th) => th.y)];
  let yMin = Math.min(...yValues);
  let yMax = Math.max(...yValues);
  if (yMin === yMax) {
    yMin -= Math.abs(yMin) * 0.1 + 1;
    yMax += Math.abs(yMax) * 0.1 + 1;
  }
  const yPad = (yMax - yMin) * 0.1;
  yMax += yPad;
  yMin = yMin >= 0 && yMin - yPad <= (yMax - yMin) * 0.3 ? 0 : yMin - yPad;

  const x = (t) => PAD.left + ((t - tMin) / (tMax - tMin)) * innerW;
  const y = (v) => PAD.top + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  const right = WIDTH - PAD.right;

  const yTicks = tickValues(yMin, yMax, 5);
  const grid = yTicks
    .map(
      (v) =>
        `<line class="chart-grid" x1="${PAD.left}" y1="${y(v).toFixed(1)}" x2="${right}" y2="${y(v).toFixed(1)}"/>` +
        `<text class="chart-tick" x="${PAD.left - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${esc(fmtAxis(v))}</text>`,
    )
    .join("");

  const xTicks = Array.from({ length: 6 }, (_, i) => tMin + tPad + ((tMax - tMin - 2 * tPad) * i) / 5);
  const xAxis = xTicks
    .map((t) => {
      const d = new Date(t - 3 * 3600 * 1000);
      const label = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      return `<text class="chart-tick" x="${x(t).toFixed(1)}" y="${HEIGHT - PAD.bottom + 20}" text-anchor="middle">${label}</text>`;
    })
    .join("");

  // faixa proibida levemente sombreada (acima do máximo / abaixo do mínimo)
  const zones = limits
    .map((th) => {
      const yy = Math.min(Math.max(y(th.y), PAD.top), PAD.top + innerH);
      return th.kind === "min"
        ? `<rect class="chart-zone" x="${PAD.left}" y="${yy.toFixed(1)}" width="${innerW}" height="${(PAD.top + innerH - yy).toFixed(1)}"/>`
        : `<rect class="chart-zone" x="${PAD.left}" y="${PAD.top}" width="${innerW}" height="${(yy - PAD.top).toFixed(1)}"/>`;
    })
    .join("");

  const limitSvg = limits
    .map((th, i) => {
      const yy = y(th.y);
      const color = th.kind === "min" ? "#2f6fb0" : "#c0392b";
      const label = `${th.head} · ${th.laws.join(", ")}`;
      const below = yy - PAD.top < 18;
      const ly = below ? yy + 14 : yy - 6 - (i % 2) * 13;
      return (
        `<line class="chart-limit" x1="${PAD.left}" y1="${yy.toFixed(1)}" x2="${right}" y2="${yy.toFixed(1)}" stroke="${color}"/>` +
        `<text class="chart-limit-label" x="${PAD.left + 6}" y="${ly.toFixed(1)}" text-anchor="start" fill="${color}">${esc(label)}</text>`
      );
    })
    .join("");

  const paths = lines
    .map(
      (s) =>
        `<polyline class="chart-line" style="stroke:${s.color}" points="${s.data
          .map((d) => `${x(d.t).toFixed(1)},${y(d.y).toFixed(1)}`)
          .join(" ")}"/>`,
    )
    .join("");
  // cada ponto: área de toque invisível maior + bolinha; o cartão de hover
  // (CHART_TIP_SCRIPT em html.mjs) lê o JSON de data-tip
  const dots = lines
    .flatMap((s) =>
      s.data.map((d) => {
        const cx = x(d.t).toFixed(1);
        const cy = y(d.y).toFixed(1);
        const fill = d.bad ? "#c0392b" : d.unknown ? "#9ca3af" : s.color;
        const tip = d.tip ? ` data-tip="${esc(JSON.stringify({ ...d.tip, color: fill }))}"` : "";
        const href = d.href ? ` data-href="${esc(d.href)}"` : "";
        return `<g class="chart-pt${d.href ? " chart-pt-link" : ""}"${tip}${href} tabindex="0" aria-label="${esc(d.label)}">
          <circle class="chart-hit" cx="${cx}" cy="${cy}" r="12"></circle>
          <circle class="chart-dot${d.bad ? " chart-dot-bad" : d.unknown ? " chart-dot-unknown" : ""}" cx="${cx}" cy="${cy}" r="${d.bad ? 5.5 : 4.5}" style="fill:${fill}">${d.tip ? "" : `<title>${esc(d.label)}</title>`}</circle>
        </g>`;
      }),
    )
    .join("");

  const unitLabel = yUnit
    ? `<text class="chart-axis-title" transform="rotate(-90 16 ${PAD.top + innerH / 2})" x="16" y="${PAD.top + innerH / 2}" text-anchor="middle">${esc(yUnit)}</text>`
    : "";

  return `<svg class="chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Série temporal de resultados">
  ${zones}${grid}${xAxis}${unitLabel}
  ${limitSvg}
  ${paths}
  ${dots}
</svg>`;
}
