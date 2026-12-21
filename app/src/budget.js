// Modelul bugetului lunar (salvat pe server în data/buget.json).
//
// Versiunea 2:
//   accounts: [{ id, name, cur, archived }]   — numele și valuta se schimbă liber; id-ul rămâne
//   months:   { "2026-12": { [id]: { e, c, s? } } } — e = cât a rămas la sfârșitul lunii, c = valuta în care s-a scris.
//             Începutul lunii nu se mai scrie: e sfârșitul lunii trecute. „s” vechi se folosește doar când luna trecută
//             nu are sold (de ex. prima lună).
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

// soldul de la începutul lunii pentru un cont = soldul de la sfârșitul lunii trecute; altfel „s” vechi, scris de mână
export function startOf(B, mk, id) {
  const acc = B.accounts.find((a) => a.id === id), p = B.months[prevKey(mk)]?.[id];
  if (p && has(p.e)) return { v: +p.e, c: p.c || acc?.cur || "EUR" };
  const v = B.months[mk]?.[id];
  if (v && has(v.s)) return { v: +v.s, c: v.c || acc?.cur || "EUR" };
  return null;
}

// totalurile unei luni într-o valută. Un cont care avea bani la început dar n-are încă soldul de la sfârșit
// face luna incompletă (nu e luat drept 0). Schimbarea se adună doar din conturile cu ambele solduri.
export function monthTotals(B, mk, view, conv) {
  const row = B.months[mk] || {};
  let s = 0, e = 0, d = 0, sN = 0, eN = 0, dN = 0;
  const lipsa = [], faraCurs = new Set();
  for (const a of B.accounts) {
    const v = row[a.id], st = startOf(B, mk, a.id), hasE = !!v && has(v.e);
    if (!st && !hasE) continue;
    if (a.archived && !hasE) continue; // cont închis: nu-l mai cerem
    const c = v?.c || a.cur;
    let xs = null, xe = null;
    if (st) { xs = conv(st.v, st.c, mk, view); if (xs == null) faraCurs.add(st.c); else { s += xs; sN++; } }
    if (hasE) { xe = conv(+v.e, c, mk, view); if (xe == null) faraCurs.add(c); else { e += xe; eN++; } } else lipsa.push(a.name);
    if (xs != null && xe != null) { d += xe - xs; dN++; }
  }
  const gata = !lipsa.length;
  return { s: sN ? s : null, e: eN && gata ? e : null, eP: eN ? e : null, d: dN && gata ? d : null, lipsa, incomplet: !gata, faraCurs: [...faraCurs] };
}

export const prevKey = (k) => { let [y, m] = k.split("-").map(Number); if (--m < 1) { m = 12; y--; } return `${y}-${String(m).padStart(2, "0")}`; };
export const nextKey = (k) => { let [y, m] = k.split("-").map(Number); if (++m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, "0")}`; };
export const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
