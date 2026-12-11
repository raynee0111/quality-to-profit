// charts.js — tiny SVG chart helpers (no external dependencies). Every chart is drawn from computed data.

const C = { primary: "#20374D", secondary: "#8297A8", accent: "#B5651D", good: "#2E7D5B", bad: "#B23A3A", grid: "#D9D5CB", text: "#20374D" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (v, d = 0) => (Math.abs(v) >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(d));
const money = (v) => (v < 0 ? "−$" : "$") + fmt(Math.abs(v));

/** Horizontal bars. items: [{label, value, color?}] */
export function barH(items, { width = 560, unit = "", digits = 0, title = "" } = {}) {
  const rowH = 26, left = 170, right = 70, top = title ? 26 : 8;
  const h = top + items.length * rowH + 8;
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  const w = width - left - right;
  const bars = items.map((it, k) => {
    const y = top + k * rowH;
    const bw = (Math.abs(it.value) / max) * w;
    return `<text x="${left - 8}" y="${y + 17}" text-anchor="end" class="ax">${esc(it.label)}</text>
      <rect x="${left}" y="${y + 5}" width="${Math.max(bw, 1)}" height="16" rx="2" fill="${it.color || C.primary}"/>
      <text x="${left + bw + 6}" y="${y + 17}" class="ax">${unit === "$" ? "$" + fmt(it.value, digits) : fmt(it.value, digits) + unit}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${width} ${h}" role="img" aria-label="${esc(title)}">${title ? `<text x="0" y="16" class="ct">${esc(title)}</text>` : ""}${bars}</svg>`;
}

/** Scatter of scenarios: x = lead days, y = gross profit. points: [{x,y,label,feasible,highlight}] */
export function scatter(points, { width = 560, height = 280, xLabel = "", yLabel = "", vline = null } = {}) {
  const m = { l: 70, r: 16, t: 12, b: 40 };
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs, vline ?? Infinity) - 2, x1 = Math.max(...xs, vline ?? -Infinity) + 2;
  let y0 = Math.min(...ys, 0), y1 = Math.max(...ys, 0);
  if (y0 === y1) y1 = y0 + 1;
  const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
  const sx = (v) => m.l + ((v - x0) / (x1 - x0)) * (width - m.l - m.r);
  const sy = (v) => height - m.b - ((v - y0) / (y1 - y0)) * (height - m.t - m.b);
  const ticks = [y0, (y0 + y1) / 2, y1].map((v) => `<line x1="${m.l}" x2="${width - m.r}" y1="${sy(v)}" y2="${sy(v)}" stroke="${C.grid}"/><text x="${m.l - 6}" y="${sy(v) + 4}" text-anchor="end" class="ax">${money(v)}</text>`).join("");
  const step = Math.max(1, Math.ceil((x1 - x0) / 8));
  let xt = "";
  for (let v = Math.ceil(x0); v <= x1; v += step) xt += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${height - m.b}" y2="${height - m.b + 4}" stroke="${C.secondary}"/><text x="${sx(v)}" y="${height - m.b + 15}" text-anchor="middle" class="ax">${v}</text>`;
  const zero = `<line x1="${m.l}" x2="${width - m.r}" y1="${sy(0)}" y2="${sy(0)}" stroke="${C.secondary}" stroke-dasharray="3 3"/>`;
  const due = vline != null ? `<line x1="${sx(vline)}" x2="${sx(vline)}" y1="${m.t}" y2="${height - m.b}" stroke="${C.bad}" stroke-dasharray="4 3"/><text x="${sx(vline) + 4}" y="${m.t + 10}" class="ax" fill="${C.bad}">due date</text>` : "";
  const dots = points.map((p) => `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="${p.highlight ? 7 : 5}" fill="${p.feasible ? C.primary : "none"}" stroke="${p.feasible ? C.primary : C.bad}" stroke-width="1.5" opacity="${p.feasible ? 0.85 : 0.7}"><title>${esc(p.label)}</title></circle>`).join("");
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Scenario map">${ticks}${xt}${zero}${due}${dots}
    <text x="${(width + m.l) / 2}" y="${height - 8}" text-anchor="middle" class="ax">${esc(xLabel)}</text>
    <text x="14" y="${height / 2}" transform="rotate(-90 14 ${height / 2})" text-anchor="middle" class="ax">${esc(yLabel)}</text></svg>`;
}

/** Individuals control-style chart with spec limits. values: [{v, batch}] */
export function spc(values, { lsl, usl, mean, width = 560, height = 240, unit = "" } = {}) {
  const m = { l: 60, r: 70, t: 12, b: 26 };
  const vs = values.map((p) => p.v);
  let y0 = Math.min(...vs, lsl), y1 = Math.max(...vs, usl);
  const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
  const sx = (i) => m.l + (i / Math.max(values.length - 1, 1)) * (width - m.l - m.r);
  const sy = (v) => height - m.b - ((v - y0) / (y1 - y0)) * (height - m.t - m.b);
  const line = (v, label, color, dash) => `<line x1="${m.l}" x2="${width - m.r}" y1="${sy(v)}" y2="${sy(v)}" stroke="${color}" ${dash ? 'stroke-dasharray="4 3"' : ""}/><text x="${width - m.r + 4}" y="${sy(v) + 4}" class="ax" fill="${color}">${label} ${v.toFixed(0)}</text>`;
  const path = values.map((p, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)},${sy(p.v).toFixed(1)}`).join(" ");
  const pts = values.map((p, i) => `<circle cx="${sx(i)}" cy="${sy(p.v)}" r="2.4" fill="${p.v < lsl || p.v > usl ? C.bad : C.primary}"><title>${esc(p.batch)}: ${p.v} ${esc(unit)}</title></circle>`).join("");
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Unit weight control chart">
    ${line(usl, "USL", C.bad, true)}${line(lsl, "LSL", C.bad, true)}${line(mean, "Mean", C.secondary, false)}
    <path d="${path}" fill="none" stroke="${C.secondary}" stroke-width="1"/>${pts}
    <text x="${m.l}" y="${height - 6}" class="ax">Measured checks in time order (non-measurements excluded, not zero-filled)</text></svg>`;
}

/** Tornado chart around a base value. rows: [{driver, low, high, base}] */
export function tornado(rows, { width = 560 } = {}) {
  const rowH = 30, left = 230, right = 20, top = 10;
  const h = top + rows.length * rowH + 24;
  const all = rows.flatMap((r) => [r.low, r.high, r.base]);
  const x0 = Math.min(...all), x1 = Math.max(...all);
  const sx = (v) => left + ((v - x0) / (x1 - x0 || 1)) * (width - left - right);
  const base = rows[0]?.base ?? 0;
  const bars = rows.map((r, k) => {
    const y = top + k * rowH;
    const a = sx(Math.min(r.low, r.high)), b = sx(Math.max(r.low, r.high));
    return `<text x="${left - 8}" y="${y + 18}" text-anchor="end" class="ax">${esc(r.driver)}</text>
      <rect x="${a}" y="${y + 6}" width="${Math.max(b - a, 1)}" height="16" fill="${C.secondary}"/>`;
  }).join("");
  return `<svg viewBox="0 0 ${width} ${h}" role="img" aria-label="Profit sensitivity">${bars}
    <line x1="${sx(base)}" x2="${sx(base)}" y1="${top}" y2="${h - 20}" stroke="${C.primary}" stroke-width="2"/>
    <text x="${sx(base)}" y="${h - 6}" text-anchor="middle" class="ax">Base gross profit ${money(base)}</text></svg>`;
}
