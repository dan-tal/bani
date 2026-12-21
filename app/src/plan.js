// Logica planului pe termen lung: setări implicite din CSV, proiecție, ce cumperi luna asta, diagnostic
export const ETF = /VANG|VANECK|FTSE|MSCI|ISHARES|SPDR|XTRACKERS|AMUNDI|INVESCO|WISDOMTREE|GLOBAL X|HANETF|L&G|UCITS|\bETF\b|S&P ?500|NASDAQ-?100/i; // orice ETF
// nucleu = doar ETF-uri pe toată piața (lumea întreagă sau piețele dezvoltate / S&P 500); un ETF pe o temă (armament, energie, AI) e satelit
export const BROAD = /FTSE AW|ALL.?WORLD|TOTAL WORLD|ACWI|MSCI WORLD|CORE MSCI W|\bIMI\b|DEVELOPED WORLD|S&P ?500/i;
export const CAP = 10; // % maxim dintr-o singură acțiune
export const SCEN = [["lo", "Pesimist", 4], ["mid", "De bază", 7], ["hi", "Optimist", 9]]; // randament anual nominal, după costuri
export const INFL = 8.9; // inflație implicită: Moldova măsurată în euro, media 2016–2025 (vezi inflatie.js)
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);

// lunile trecute de la prima depunere până la ultima dată din extras
export const monthsActive = (D) => {
  const a = D.flows.find((f) => f.amount > 0)?.date; if (!a) return 0;
  return Math.max(1, (new Date(D.endDate) - new Date(a)) / (30.44 * 864e5));
};

export function planDefaults(D, P = {}) {
  const m = monthsActive(D), avg = m ? D.deposits / m : 1000;
  const names = D.names || {}, syms = [...new Set(D.trades.map((t) => t.symbol))];
  return { monthly: Math.max(100, Math.round(avg / 100) * 100), years: 20, growth: 2, target: 80, goal: 500000, real: false, infl: INFL, loc: "md_eur", emergency: false,
    core: syms.filter((s) => BROAD.test(names[s] || "")), ...P };
}

// proiecție lună cu lună; întoarce valorile la final de an (index 0 = acum)
export function project({ start, deposited, monthly, years, growth, rate, real, infl = INFL }) {
  const m = Math.pow(1 + rate / 100, 1 / 12) - 1, out = [{ v: start, dep: deposited }];
  let v = start, dep = deposited, c = monthly;
  for (let i = 1; i <= years * 12; i++) {
    v = (v + c) * (1 + m); dep += c;
    if (i % 12 === 0) { const k = real ? Math.pow(1 + infl / 100, i / 12) : 1; out.push({ v: v / k, dep: dep / k }); c *= 1 + growth / 100; }
  }
  return out;
}

// în ce an (de la acum) se atinge suma; null dacă nu în 60 de ani
export function yearsTo(goal, { start, monthly, growth, rate, real, infl = INFL }) {
  const m = Math.pow(1 + rate / 100, 1 / 12) - 1; let v = start, c = monthly;
  for (let i = 1; i <= 720; i++) {
    v = (v + c) * (1 + m);
    if (v / (real ? Math.pow(1 + infl / 100, i / 12) : 1) >= goal) return i / 12;
    if (i % 12 === 0) c *= 1 + growth / 100;
  }
  return null;
}

// suma lunară (anul 1) necesară pentru a ajunge la țintă în `years` ani: valoarea finală e liniară în depunere
export function needMonthly(goal, o) {
  const a = project({ ...o, monthly: 0 }).at(-1).v, b = project({ ...o, monthly: 1 }).at(-1).v - a;
  return b > 0 ? Math.max(0, (goal - a) / b) : null;
}

// ce cumperi cu depunerea lunii: nucleul primește cel puțin ținta%, și tot ce lipsește până la țintă
export function monthPlan(pos, equity, core, amount, target) {
  const cp = pos.filter((p) => core.has(p.symbol)), coreVal = sum(cp, (p) => p.value), T = equity + amount;
  const toCore = cp.length ? Math.min(amount, Math.max((amount * target) / 100, (target / 100) * T - coreVal)) : 0;
  const rows = cp.map((p) => { const share = coreVal ? toCore * (p.value / coreVal) : toCore / cp.length, n = Math.floor(share / p.price); return { s: p.symbol, price: p.price, n, cost: n * p.price }; });
  const spent = sum(rows, (r) => r.cost), rest = amount - toCore;
  let k = 0, cv = coreVal, tv = equity; while (cp.length && amount > 0 && (cv / tv) * 100 < target && k < 120) { cv += amount; tv += amount; k++; }
  const room = pos.filter((p) => !core.has(p.symbol)).map((p) => ({ s: p.symbol, w: (p.value / T) * 100, room: Math.max(0, (CAP / 100) * T - p.value) })).sort((a, b) => b.w - a.w);
  return { rows, toCore, spent, left: toCore - spent, rest, coreNow: equity ? (coreVal / equity) * 100 : 0, coreAfter: T ? ((coreVal + spent) / T) * 100 : 0, k, room };
}

// diagnostic din istoric
export function diagnose(D, pos, equity, core) {
  const val = Object.fromEntries(pos.map((p) => [p.symbol, p.value])), net = {}, spent = {};
  for (const t of D.trades) { net[t.symbol] = (net[t.symbol] || 0) + t.net; if (t.net < 0) spent[t.symbol] = (spent[t.symbol] || 0) - t.net; }
  const syms = [...new Set(D.trades.map((t) => t.symbol))];
  const grp = (isCore) => { const ss = syms.filter((s) => core.has(s) === isCore); return { n: ss.length, spent: sum(ss, (s) => spent[s] || 0), pl: sum(ss, (s) => (val[s] || 0) + (net[s] || 0)) }; };
  const tr = D.trades.map((t) => ({ fee: Math.abs(t.fee), size: Math.abs(t.net) })), fee = sum(tr, (t) => t.fee), vol = sum(tr, (t) => t.size);
  const small = tr.filter((t) => t.size < 250), smallPct = sum(small, (t) => t.size) ? (sum(small, (t) => t.fee) / sum(small, (t) => t.size)) * 100 : 0;
  // zile în cash între depunere și cumpărare (FIFO)
  const ev = [...D.flows.filter((f) => f.amount > 0).map((f) => ({ d: f.date, k: 0, a: f.amount })), ...D.trades.map((t) => ({ d: t.date, k: t.net > 0 ? 0 : 1, a: Math.abs(t.net) }))]
    .sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : x.k - y.k));
  const q = []; let ws = 0, wt = 0;
  for (const e of ev) {
    if (e.k === 0) { q.push({ d: e.d, a: e.a }); continue; }
    let need = e.a;
    while (need > 0.005 && q.length) { const h = q[0], u = Math.min(h.a, need); ws += u * ((new Date(e.d) - new Date(h.d)) / 864e5); wt += u; h.a -= u; need -= u; if (h.a < 0.005) q.shift(); }
  }
  const top = pos.filter((p) => !core.has(p.symbol)).map((p) => ({ s: p.symbol, w: (p.value / equity) * 100 })).sort((a, b) => b.w - a.w)[0];
  const sells = D.trades.filter((t) => t.type === "Sell").length;
  return { C: grp(true), X: grp(false), fee, feePct: vol ? (fee / vol) * 100 : 0, smallN: small.length, smallPct, avgDays: wt ? ws / wt : 0, top, sells,
    perMonth: monthsActive(D) ? D.deposits / monthsActive(D) : 0 };
}
