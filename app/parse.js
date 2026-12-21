// Parsare CSV IBKR "Transaction History" + FIFO
function parseCsv(text) {
  const out = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur.replace(/\r$/, "")); out.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}
const f = (x) => { const n = parseFloat(x); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;

// pentru mesajul de eroare: ce a găsit în fișier (doar nume de coloane și tipuri, nu valori personale)
export function diagnose(text) {
  const all = parseCsv(text.replace(/^\uFEFF/, ""));
  const head = (all.find((r) => r[0] === "Transaction History" && r[1] === "Header") || []).map((h) => h.trim());
  const t = head.map((h) => h.toLowerCase()).indexOf("transaction type");
  const data = all.filter((r) => r[0] === "Transaction History" && r[1] === "Data");
  return { columns: head.slice(2), dataRows: data.length, types: [...new Set(data.map((r) => r[t >= 0 ? t : 4]))].slice(0, 12) };
}

export function analyze(text) {
  const all = parseCsv(text.replace(/^\uFEFF/, ""));
  const sum = (k) => (all.find((r) => r[0] === "Summary" && r[2] === k) || [])[3];
  const base = sum("Base Currency") || "EUR", endingCash = f(sum("Ending Cash"));
  const per = ((all.find((r) => r[0] === "Statement" && r[2] === "Period") || [])[3] || "").split(" - ")[1];
  // coloanele se caută după nume în rândul de antet (exporturile IBKR diferă: cu/fără „Account” etc.); pozițiile vechi rămân implicite
  const head = (all.find((r) => r[0] === "Transaction History" && r[1] === "Header") || []).map((h) => h.trim().toLowerCase());
  const ix = (name, def) => { const k = head.indexOf(name); return k >= 0 ? k : def; };
  const C = { d: ix("date", 2), desc: ix("description", 3), typ: ix("transaction type", 4), sym: ix("symbol", 5), q: ix("quantity", 6), px: ix("price", 7), ccy: ix("price currency", 8), gross: ix("gross amount", 9), cm: ix("commission", 10), net: ix("net amount", 11) };
  const rows = all.filter((r) => r.length > C.net && r[0] === "Transaction History" && r[1] === "Data").sort((a, b) => a[C.d].localeCompare(b[C.d]));
  const lots = {}, realized = {}, last = {}, trades = [], months = new Map(), flows = [], cashDay = new Map(), names = {};
  let dep = 0, inv = 0, div = 0, tax = 0, comm = 0, cash = 0;
  const M = (d) => { const k = d.slice(0, 7); if (!months.has(k)) months.set(k, { month: k, deposits: 0, buys: 0, sells: 0, dividends: 0, fees: 0, realized: 0 }); return months.get(k); };
  for (const r of rows) {
    const d = r[C.d], desc = r[C.desc], typ = r[C.typ], sym = r[C.sym];
    const q = f(r[C.q]), price = f(r[C.px]), ccy = r[C.ccy], gross = f(r[C.gross]), cm = f(r[C.cm]), net = f(r[C.net]);
    const m = M(d); cash += net;
    if (typ === "Deposit" || typ === "Withdrawal") { dep += net; m.deposits += net; flows.push({ date: d, amount: net }); }
    else if (typ === "Dividend") { div += net; m.dividends += net; }
    else if (typ === "Foreign Tax Withholding") { tax += net; m.dividends += net; }
    else if (typ === "Buy" || typ === "Sell") {
      comm += cm; m.fees += cm; const L = (lots[sym] ||= []);
      if (typ === "Buy") { L.push([q, -net / q]); inv += -net; m.buys += -net; }
      else {
        let need = -q, cost = 0;
        while (need > 1e-9 && L.length) { const t = Math.min(L[0][0], need); cost += t * L[0][1]; L[0][0] -= t; need -= t; if (L[0][0] <= 1e-9) L.shift(); }
        realized[sym] = (realized[sym] || 0) + net - cost; inv -= cost; m.sells += net; m.realized += net - cost;
      }
      names[sym] ||= desc; last[sym] = { eur: q ? Math.abs(gross / q) : 0, ccy };
      trades.push({ date: d, type: typ, symbol: sym, qty: q, price, ccy, net: r2(net), fee: r2(cm) });
    }
    m.invested = inv; m.cash = cash; m.cumDeposits = dep; cashDay.set(d, r2(cash));
  }
  // luni continue, cu valori reportate peste lunile fără activitate
  const keys = [...months.keys()].sort(); const monthly = [];
  if (keys.length) {
    let [y, mo] = keys[0].split("-").map(Number); const [ey, em] = keys.at(-1).split("-").map(Number);
    let prev = { invested: 0, cash: 0, cumDeposits: 0 };
    while (y < ey || (y === ey && mo <= em)) {
      const k = `${y}-${String(mo).padStart(2, "0")}`, m = months.get(k) || { month: k, deposits: 0, buys: 0, sells: 0, dividends: 0, fees: 0, realized: 0 };
      const o = { ...prev, ...m }; prev = { invested: o.invested, cash: o.cash, cumDeposits: o.cumDeposits };
      monthly.push(Object.fromEntries(Object.entries(o).map(([a, b]) => [a, typeof b === "number" ? r2(b) : b])));
      if (++mo > 12) { mo = 1; y++; }
    }
  }
  const positions = Object.entries(lots).map(([s, L]) => {
    const qty = L.reduce((a, l) => a + l[0], 0);
    return qty > 1e-9 ? { symbol: s, qty, cost: r2(L.reduce((a, l) => a + l[0] * l[1], 0)), lastEur: last[s].eur, ccy: last[s].ccy } : null;
  }).filter(Boolean);
  return { base, cash: r2(endingCash || cash), endDate: per ? new Date(per + " UTC").toISOString().slice(0, 10) : (rows.at(-1) || [])[2],
    cashSeries: [...cashDay.entries()], names, deposits: r2(dep), dividends: r2(div), tax: r2(tax), commissions: r2(comm), flows,
    realized: Object.fromEntries(Object.entries(realized).map(([k, v]) => [k, r2(v)])),
    positions, firstDate: (rows[0] || [])[2], monthly, trades: trades.reverse() };
}
