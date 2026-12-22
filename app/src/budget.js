// Modelul bugetului lunar (salvat pe server în data/buget.json).
//
// Versiunea 2:
//   accounts: [{ id, name, cur, archived, debt }] — numele și valuta se schimbă liber; id-ul rămâne;
//             debt = împrumut: sumele se scriu pozitive (cât mai ai de dat) și se scad din total
//   months:   { "2026-12": { [id]: { e, c, s?, a? } } }
//             e = cât a rămas la sfârșitul lunii, c = valuta în care s-a scris,
//             s = început corectat de mână (altfel începutul = sfârșitul lunii trecute),
//             a = bani adăugați în lună din afară (salariu, cadouri); mutările între conturile tale nu se scriu.
//             Cheltuit = început + adăugat − rămas.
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
// valoarea cu semn: la o datorie, suma scrisă (cu sau fără minus) se scade din total
export const signed = (acc, x) => (acc?.debt ? -Math.abs(+x) : +x);

// conversie: valoare în valuta `c` → EUR → valuta de afișare `view`. rate(ccy, mk) = câți `ccy` pentru 1 EUR.
export function makeConv(rate) {
  return (v, c, mk, view) => {
    const toEur = c === "EUR" ? 1 : rate(c, mk);
    const fromEur = view === "EUR" ? 1 : rate(view, mk);
    if (!toEur || !fromEur) return null;
    return (v / toEur) * fromEur;
  };
}

// începutul lunii pentru un cont: corectat de mână („s”) > sfârșitul lunii trecute
export function startOf(B, mk, id) {
  const acc = B.accounts.find((a) => a.id === id), v = B.months[mk]?.[id], p = B.months[prevKey(mk)]?.[id];
  if (v && has(v.s)) return { v: +v.s, c: v.c || acc?.cur || "EUR", manual: true, prev: p && has(p.e) ? { v: +p.e, c: p.c || acc?.cur || "EUR" } : null };
  if (p && has(p.e)) return { v: +p.e, c: p.c || acc?.cur || "EUR" };
  return null;
}

// totalurile unei luni într-o valută: s = început, e = rămas, a = adăugat, out = cheltuit (început + adăugat − rămas).
// Un cont care avea bani la început dar n-are încă soldul de la sfârșit face luna incompletă (nu e luat drept 0).
export function monthTotals(B, mk, view, conv) {
  const row = B.months[mk] || {};
  let s = 0, e = 0, a = 0, out = 0, sN = 0, eN = 0, aN = 0, oN = 0;
  const lipsa = [], faraCurs = new Set();
  for (const acc of B.accounts) {
    const v = row[acc.id], st = startOf(B, mk, acc.id), hasE = !!v && has(v.e), hasA = !!v && has(v.a);
    if (!st && !hasE && !hasA) continue;
    if (acc.archived && !hasE) continue; // cont închis: nu-l mai cerem
    const c = v?.c || acc.cur;
    let xs = null, xe = null, xa = 0;
    if (st) { xs = conv(signed(acc, st.v), st.c, mk, view); if (xs == null) faraCurs.add(st.c); else { s += xs; sN++; } }
    if (hasE) { xe = conv(signed(acc, v.e), c, mk, view); if (xe == null) faraCurs.add(c); else { e += xe; eN++; } } else lipsa.push(acc.name);
    if (hasA && !acc.debt) { const x = conv(+v.a, c, mk, view); if (x == null) faraCurs.add(c); else { xa = x; a += x; aN++; } }
    if (xs != null && xe != null) { out += xs + xa - xe; oN++; }
  }
  const gata = !lipsa.length;
  return { s: sN ? s : null, e: eN && gata ? e : null, eP: eN ? e : null, a: aN ? a : 0, out: oN && gata ? out : null,
    d: oN && gata ? e - s : null, lipsa, incomplet: !gata, faraCurs: [...faraCurs] };
}

export const prevKey = (k) => { let [y, m] = k.split("-").map(Number); if (--m < 1) { m = 12; y--; } return `${y}-${String(m).padStart(2, "0")}`; };
export const nextKey = (k) => { let [y, m] = k.split("-").map(Number); if (++m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, "0")}`; };
export const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
