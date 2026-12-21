// Modelul bugetului lunar (salvat pe server în data/buget.json).
//
// Versiunea 2:
//   accounts: [{ id, name, cur, archived }]   — numele și valuta se schimbă liber; id-ul rămâne
//   months:   { "2026-12": { [id]: { s, e, c } } } — s = început de lună, e = sfârșit, c = valuta în care s-a scris
//   rates:    { "2026-12": "19.91" }          — curs EUR→MDL scris de mână (altfel media lunii de la Yahoo)
//
// Fiecare valoare își ține minte valuta (c): dacă schimbi valuta unui cont, lunile vechi rămân în valuta în care
// au fost scrise, iar doar ce scrii de acum încolo e în valuta nouă.
//
// Versiunea 1 (veche): accounts = ["Card 1", ...], cur = { "Card 1": "EUR" }, months = { mk: { "Card 1": { s, e } } }.
// normalize() o transformă fără să piardă nimic: id = numele vechi, iar fiecare valoare primește valuta contului de atunci.

export const VALUTE = ["EUR", "MDL"]; // doar euro și lei; conturile se administrează în pagina Administrare

export function normalize(B) {
  if (!B || typeof B !== "object") return { v: 2, accounts: [], months: {}, rates: {}, view: "EUR" };
  if (B.v === 2) return { rates: {}, view: "EUR", ...B, accounts: B.accounts || [], months: B.months || {} };
  const curOf = (n) => B.cur?.[n] || "EUR";
  const accounts = (B.accounts || []).map((a) => (typeof a === "string" ? { id: a, name: a, cur: curOf(a) } : a));
  const months = {};
  for (const [mk, accs] of Object.entries(B.months || {})) {
    months[mk] = {};
    for (const [id, v] of Object.entries(accs || {})) months[mk][id] = { ...v, c: v?.c || curOf(id) };
  }
  return { v: 2, accounts, months, rates: B.rates || {}, view: B.view || "EUR" };
}

export const newId = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const has = (x) => x !== "" && x != null && Number.isFinite(+x);

// conversie: valoare în valuta `c` → EUR → valuta de afișare `view`. rate(ccy, mk) = câți `ccy` pentru 1 EUR.
export function makeConv(rate) {
  return (v, c, mk, view) => {
    const toEur = c === "EUR" ? 1 : rate(c, mk);
    const fromEur = view === "EUR" ? 1 : rate(view, mk);
    if (!toEur || !fromEur) return null;
    return (v / toEur) * fromEur;
  };
}

// totalurile unei luni într-o valută. Un cont cu „început” completat dar fără „sfârșit” face sfârșitul lunii
// incomplet (nu e luat drept 0, cum era înainte).
export function monthTotals(B, mk, view, conv) {
  const row = B.months[mk] || {};
  let s = 0, e = 0, sN = 0, eN = 0, incomplet = false, faraCurs = new Set();
  for (const [id, v] of Object.entries(row)) {
    if (!B.accounts.some((a) => a.id === id)) continue;
    const c = v.c || B.accounts.find((a) => a.id === id)?.cur || "EUR";
    if (has(v.s)) { const x = conv(+v.s, c, mk, view); if (x == null) faraCurs.add(c); else { s += x; sN++; } }
    if (has(v.e)) { const x = conv(+v.e, c, mk, view); if (x == null) faraCurs.add(c); else { e += x; eN++; } }
    if (has(v.s) && !has(v.e)) incomplet = true;
  }
  return { s: sN ? s : null, e: eN && !incomplet ? e : null, eP: eN ? e : null, incomplet, faraCurs: [...faraCurs] };
}

export const prevKey = (k) => { let [y, m] = k.split("-").map(Number); if (--m < 1) { m = 12; y--; } return `${y}-${String(m).padStart(2, "0")}`; };
export const nextKey = (k) => { let [y, m] = k.split("-").map(Number); if (++m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, "0")}`; };
export const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
