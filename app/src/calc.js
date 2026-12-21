// Randament anualizat (XIRR) pentru fluxuri datate; null dacă nu converge
export function xirr(flows, endVal, endDate) {
  const t0 = new Date(flows[0]?.date).getTime(), yrs = (d) => (new Date(d).getTime() - t0) / 31557600000;
  const all = [...flows.map((x) => ({ t: yrs(x.date), a: -x.amount })), { t: yrs(endDate), a: endVal }];
  const npv = (r) => all.reduce((s, x) => s + x.a / Math.pow(1 + r, x.t), 0);
  let lo = -0.99, hi = 10; if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; npv(lo) * npv(m) <= 0 ? (hi = m) : (lo = m); }
  return (lo + hi) / 2;
}

// Aliniază o serie [[data, preț]] pe o grilă de date, reportând ultima valoare cunoscută
export function ffill(pts, grid) {
  const out = []; let j = 0, v = null;
  for (const d of grid) { while (j < pts.length && pts[j][0] <= d) v = pts[j++][1]; out.push(v); }
  return out;
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const std = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
export const rets = (w) => w.slice(1).map((v, i) => v / w[i] - 1);

// Statistici dintr-o serie de „avere” W (index 1 la start) pe grila de date
export function stats(W, grid) {
  const r = rets(W), days = (new Date(grid.at(-1)) - new Date(grid[0])) / 86400000;
  let pk = W[0], mdd = 0; for (const v of W) { pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1); }
  const total = W.at(-1) / W[0] - 1, ann = days >= 30 ? Math.pow(1 + total, 365.25 / days) - 1 : null, vol = std(r) * Math.sqrt(252);
  return { total, ann, vol, mdd, ratio: ann != null && vol > 0 ? ann / vol : null };
}

// Randament pe luni calendaristice din W (prima lună pornește de la start)
export function monthly(W, grid) {
  const out = []; let prev = W[0];
  grid.forEach((d, i) => { if (i === grid.length - 1 || grid[i + 1].slice(0, 7) !== d.slice(0, 7)) { out.push({ month: d.slice(0, 7), r: W[i] / prev - 1 }); prev = W[i]; } });
  return out;
}
