// Inflația după locul unde vei cheltui banii și moneda în care îi ții.
//
// Planul și portofoliul sunt în EURO. Întrebarea corectă e: „cu cât se scumpește, măsurat în euro, ce vei cumpăra acolo
// unde vei trăi?”. Pentru o țară cu altă monedă asta e inflația ei în moneda locală, corectată cu cursul față de euro.
//
// Mediile (geometrice) sunt calculate din datele Băncii Mondiale (prețuri de consum, variația medie anuală, indicatorul
// FP.CPI.TOTL.ZG) și cursurile oficiale medii anuale (PA.NUS.FCRF), pentru 2016–2025 (10 ani) și 2011–2025 (15 ani):
//
//               în moneda locală     cursul față de euro       în euro
//   Zona euro   2,6% / 2,2%          –                         2,6% / 2,2%
//   România     5,2% / 4,4% (lei)    4,44 → 5,05 lei/€         3,9% / 3,1%
//   Moldova     8,2% / 7,6% (lei)    20,9 → 19,6 lei/€ (10 ani) 8,9% / 6,3%
//                                    16,4 → 19,6 lei/€ (15 ani)
//
// Moldova „în euro” iese peste Moldova „în lei” pe 10 ani pentru că în acești ani leul s-a întărit puțin față de euro,
// iar prețurile din Moldova au crescut mai repede decât în UE (2022: +28,7%). Pe 15 ani, devalorizarea leului din
// 2014–2015 a compensat o parte. Țintele băncilor centrale: BCE 2%, BNR 2,5% (în lei), BNM 5% (în lei).

export const SURSA_INFL = "Banca Mondială: prețuri de consum (variația anuală) și cursuri oficiale medii, 2011–2025; țintele BCE, BNR și BNM.";

export const LOCURI = [
  { id: "md_eur", nume: "Moldova, economiile în euro", scurt: "Moldova (în €)", avg10: 8.9, avg15: 6.3, md: true,
    cum: "Cheltui în Moldova, dar ții banii în euro: contează scumpirea în lei corectată cu cursul EUR/MDL." },
  { id: "md_lei", nume: "Moldova, economiile în lei", scurt: "Moldova (în lei)", avg10: 8.2, avg15: 7.6, tinta: ["Ținta BNM", 5], md: true, lei: true,
    cum: "Inflația în lei. Se potrivește doar dacă și banii ar fi ținuți în lei; planul tău e în euro." },
  { id: "ro_eur", nume: "România, economiile în euro", scurt: "România (în €)", avg10: 3.9, avg15: 3.1,
    cum: "Cheltui în România, dar ții banii în euro: inflația în lei corectată cu cursul EUR/RON." },
  { id: "ro_lei", nume: "România, economiile în lei", scurt: "România (în lei)", avg10: 5.2, avg15: 4.4, tinta: ["Ținta BNR", 2.5], lei: true,
    cum: "Inflația în lei românești. Se potrivește doar dacă și banii ar fi ținuți în lei." },
  { id: "ez", nume: "Zona euro (Germania, Italia...)", scurt: "Zona euro", avg10: 2.6, avg15: 2.2, tinta: ["Ținta BCE", 2],
    cum: "Cheltui într-o țară cu euro: banii și prețurile sunt în aceeași monedă." },
  { id: "alt", nume: "Alt loc / procent ales de mine", scurt: "Procentul tău", custom: true,
    cum: "Scrii tu procentul (de exemplu inflația din țara unde crezi că vei trăi, măsurată în euro)." },
];

export const locOf = (id) => LOCURI.find((l) => l.id === id) || LOCURI[0];

// Moldova, ultimele 12 luni, din datele lunare BNS + cursul EUR/MDL (aceeași fereastră de 12 luni)
export function mdLast12(MD) {
  const mom = MD?.mom || {}, mk = Object.keys(mom).sort().slice(-12);
  const lei = mk.length === 12 ? (mk.reduce((a, m) => (a * mom[m]) / 100, 1) - 1) * 100 : MD?.annual != null ? +MD.annual : null;
  const fxp = MD?.fx || [], fxAt = (d) => [...fxp].reverse().find(([t]) => t <= d)?.[1];
  const before = (m) => { let [y, mo] = m.split("-").map(Number); if (--mo < 1) { mo = 12; y--; } return `${y}-${String(mo).padStart(2, "0")}`; };
  const fxE = mk.length === 12 ? fxAt(`${mk.at(-1)}-31`) : null, fxS = mk.length === 12 ? fxAt(`${before(mk[0])}-31`) : null;
  const eur = lei != null && fxE && fxS ? ((1 + lei / 100) / (fxE / fxS) - 1) * 100 : null;
  return { lei: lei != null ? +lei.toFixed(1) : null, eur: eur != null ? +eur.toFixed(1) : null, until: mk.at(-1) };
}

// variantele de procent pentru un loc: [eticheta, valoare]
export function variante(loc, MD) {
  if (loc.custom) return [];
  const out = [["Media 10 ani", loc.avg10], ["Media 15 ani", loc.avg15]];
  if (loc.tinta) out.push(loc.tinta);
  if (loc.md) { const l = mdLast12(MD); const v = loc.lei ? l.lei : l.eur; if (v != null) out.push(["Ultimele 12 luni", v]); }
  return out;
}
