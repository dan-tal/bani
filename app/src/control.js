// Controlul disciplinei: reguli stricte, aplicate pe istoricul real și pe o cumpărare înainte s-o faci
import { CAP, ETF, monthPlan, diagnose } from "./plan.js";
import { fm, dlabel } from "./ui.jsx";

export const RULES = { cap: CAP, maxStocks: 5, minOrder: 250, minHold: 365, cooldown: 30, burstDays: 7, maxBuy: 5, loser: -15, satYear: 1000, depositBatch: 1000, bankFee: 5, maxGap: 45 };
// tipul instrumentului: core (ETF pe toată piața) | etf (ETF pe o temă = satelit) | stock (acțiune individuală)
export const kindOf = (D, core, s) => (core.has(s) ? "core" : ETF.test(D.names?.[s] || "") ? "etf" : "stock");
// cât s-a pus anul acesta în tot ce nu e nucleu (satelit)
export const satSpent = (D, core, year = new Date().getFullYear()) =>
  D.trades.filter((t) => t.type === "Buy" && !core.has(t.symbol) && t.date.startsWith(String(year))).reduce((a, t) => a - t.net, 0);
const DAY = 864e5, dd = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
const add = (d, n) => new Date(new Date(d).getTime() + n * DAY).toISOString().slice(0, 10);
const addM = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };
// cât scade nota: greșelile de comportament contează întreg 90 de zile, pe jumătate până la 180, apoi rămân doar lecție
const W = { bad: 1.5, warn: 0.5 }, FRESH = 90, FADE = 180;
export const weightAt = (x, d) => x.info ? 0 : x.fn ? x.fn(d) : x.last ? (dd(x.last, d) <= FRESH ? W[x.base] : dd(x.last, d) <= FADE ? W.warn : 0) : x.clear ? (d < x.clear ? W[x.base] : 0) : W[x.base];
const scoreAt = (items, d) => Math.max(1, Math.round(10 - items.reduce((a, x) => a + weightAt(x, d), 0)));
const px = (n, ccy) => `${fm(n, 2)} ${ccy === "EUR" ? "€" : ccy === "USD" ? "$" : ccy}`;

const EMERG = "Nu ai confirmat fondul de urgență";
export function audit(D, pos, S, core, p) {
  // o = { last: data faptei } (se estompează) | { clear } (dispare la dată) | { fn: d => cât scade } | { info: true } (situație, nu scade nota) | { when: „când …” }
  const out = [], push = (lvl, title, detail, fix, o = {}) => out.push({ base: lvl, title, detail, fix, ...o });
  const trades = [...D.trades].sort((a, b) => a.date.localeCompare(b.date)), indiv = pos.filter((x) => !core.has(x.symbol));
  const M = monthPlan(pos, S.equity, core, p.monthly, p.target), G = diagnose(D, pos, S.equity, core);
  const today = new Date().toISOString().slice(0, 10), monthly = Math.max(1, p.monthly || 0);
  // luni până la data d; cu depunerile din plan puse toate în nucleu (fără creșterea pieței)
  const mAt = (d) => Math.max(0, (new Date(d) - new Date(today)) / (DAY * 30.44)), coreVal = (M.coreNow / 100) * S.equity;
  const coreAt = (d) => ((coreVal + monthly * mAt(d)) / (S.equity + monthly * mAt(d))) * 100;
  let okDep = null;
  const depAt = (d) => D.flows.filter((f) => f.date <= d && f.amount > 0).reduce((a, f) => a + f.amount, 0);

  // 0a. fără fond de urgență nu se investește
  if (!p.emergency) push("bad", EMERG,
    `Fără 3–6 luni de cheltuieli puse deoparte, prima problemă (job, sănătate, mașină) te obligă să vinzi exact când piața e jos. Asta transformă o scădere temporară în pierdere reală.`,
    `Strângi întâi 3–6 luni de cheltuieli în bancă, separat de IBKR. Până atunci, depunerile merg în fondul de urgență. Când îl ai, bifezi mai sus.`, { when: "când bifezi că ai fondul de urgență" });
  // 0b. bugetul de satelit pe an
  const y = new Date().getFullYear(), sat = satSpent(D, core, y), satPrev = satSpent(D, core, y - 1);
  if (sat > RULES.satYear) push("bad", `${fm(sat, 0)} € în acțiuni și teme în ${y} (limita: ${fm(RULES.satYear, 0)} €/an)`,
    `Ai pus de ${fm(sat / RULES.satYear, 1)} ori mai mult decât limita în pariuri (acțiuni individuale), în loc de nucleu.`,
    `Până la sfârșitul lui ${y} nu mai cumperi nimic în afară de nucleu. Din ${y + 1}: maximum ${fm(RULES.satYear, 0)} €/an, doar ETF pe o temă, nu acțiuni.`, { fn: (d) => (d < `${y + 1}-01-01` ? W.bad : d < `${y + 1}-04-01` ? W.warn : 0), when: `iese din notă pe 1 ian ${y + 1} (rămâne −0,5 până pe 1 apr ${y + 1})` });
  else if (satPrev > RULES.satYear && D.trades.some((t) => t.date.startsWith(String(y - 1)))) push("warn", `${fm(satPrev, 0)} € în satelit în ${y - 1} (limita ${fm(RULES.satYear, 0)} €/an)`, `Anul trecut ai depășit limita.`, `Anul ăsta rămâi sub ${fm(RULES.satYear, 0)} €.`, { clear: `${y}-04-01` });
  // 0c. acțiuni individuale cumpărate în ultimele 90 de zile (mod strict: interzise)
  const sb = trades.filter((t) => t.type === "Buy" && kindOf(D, core, t.symbol) === "stock" && (Date.now() - new Date(t.date)) / DAY < FADE);
  const recent = [...new Set(sb.map((t) => t.symbol))];
  if (recent.length) push("bad", `Acțiuni individuale cumpărate în ultimele 6 luni: ${recent.join(", ")} (ultima: ${dlabel(sb.at(-1).date)})`,
    `Regula strictă: nu mai cumperi acțiuni individuale deloc, nici din cele pe care le ai. Pe ele ai pierdut, nucleul a câștigat.`,
    `Le ții pe cele existente (fără să adaugi), iar dacă vrei un pariu, îl faci doar printr-un ETF pe o temă, din cei ${fm(RULES.satYear, 0)} €/an.`, { last: sb.at(-1)?.date });
  // 1. o singură acțiune prea mare
  for (const x of indiv) {
    const w = (x.value / S.equity) * 100; if (w <= CAP) continue;
    const need = x.value / (CAP / 100), months = Math.max(0, Math.ceil((need - S.equity) / (p.monthly || 1)));
    push("bad", `${x.symbol} = ${fm(w, 0)}% din portofoliu (limita: ${CAP}%)`,
      `Dacă ${x.symbol} scade cu 50% (la o acțiune individuală se întâmplă des), pierzi ${fm(x.value / 2, 0)} €, adică ${fm(w / 2, 0)}% din tot ce ai.`,
      `Nu mai cumperi ${x.symbol}. Rămâne blocată până portofoliul trece de ${fm(need, 0)} € (~${months} luni cu depunerile din plan).`,
      { fn: (d) => { const v = (x.value / (S.equity + monthly * mAt(d))) * 100; return v > CAP * 1.5 ? W.bad : v > CAP ? W.warn : 0; },
        when: `scade treptat cu depunerile în nucleu: −0,5 sub ${CAP * 1.5}%, iese din notă la ${CAP}% (portofoliu peste ${fm(need, 0)} €, ~${months} luni)` });
  }
  // 2. prea mult în acțiuni individuale
  const indW = 100 - M.coreNow;
  if (indW > 100 - p.target + 2) push(indW > 100 - p.target + 15 ? "bad" : "warn", `Acțiunile individuale = ${fm(indW, 0)}% din bani (maxim ${100 - p.target}%)`,
    `Nucleul (${[...core].join(", ") || "–"}) are doar ${fm(M.coreNow, 0)}%; ținta ta e ${p.target}%.`,
    `Toate depunerile merg doar în nucleu${M.k ? `, ~${M.k} luni la rând` : ""}. Zero acțiuni noi până atunci.`,
    { fn: (d) => { const gap = p.target - coreAt(d); return gap > 15 ? W.bad : gap > 5 ? 1 : gap > 0 ? W.warn : 0; },
      when: `scade treptat cu nucleul: −1 de la ${p.target - 15}%, −0,5 de la ${p.target - 5}%, iese din notă la ${p.target}%${M.k ? ` (~${M.k} luni cu toate depunerile în nucleu)` : ""}` });
  // 3. prea multe acțiuni individuale
  if (indiv.length > RULES.maxStocks) push("warn", `${indiv.length} acțiuni individuale (maxim ${RULES.maxStocks})`,
    `Nu poți urmări serios ${indiv.length} companii (rezultate trimestriale, conducere, concurență). Fiecare în plus e mai mult zgomot decât diversificare: pentru diversificare ai deja VWCE.`,
    `Nu deschizi nicio poziție nouă. Dacă vrei una nouă, întâi renunți la una existentă.`, { when: `când ai cel mult ${RULES.maxStocks} acțiuni`, info: true });
  // 4. vânzări rapide (FIFO, cu data cumpărării)
  const lots = {}, quick = [];
  for (const t of trades) {
    const L = (lots[t.symbol] ||= []);
    if (t.type === "Buy") { L.push({ q: t.qty, c: -t.net / t.qty, d: t.date }); continue; }
    let need = -t.qty, cost = 0, first = null;
    while (need > 1e-9 && L.length) { const u = Math.min(L[0].q, need); first ??= L[0].d; cost += u * L[0].c; L[0].q -= u; need -= u; if (L[0].q <= 1e-9) L.shift(); }
    if (first && dd(first, t.date) < RULES.minHold) quick.push({ s: t.symbol, from: first, to: t.date, days: dd(first, t.date), pl: t.net - cost, px: t.price, ccy: t.ccy });
  }
  if (quick.length) push(quick.some((q) => q.days < 90) ? "bad" : "warn", `${quick.length} ${quick.length === 1 ? "vânzare" : "vânzări"} după mai puțin de un an`,
    quick.map((q) => `${q.s}: cumpărat ${dlabel(q.from)}, vândut ${dlabel(q.to)} după ${q.days} zile (${q.pl >= 0 ? "+" : "−"}${fm(Math.abs(q.pl), 0)} €)`).join("; ") + ". Pe un plan de 20 de ani, asta e speculație: câștigul mic de acum nu compensează riscul de a vinde exact înaintea creșterii mari.",
    `Ții minimum un an. Vinzi doar dacă s-a schimbat motivul pentru care ai cumpărat, niciodată doar pentru că a crescut sau a scăzut prețul.`, { last: quick.map((q) => q.to).sort().at(-1) });
  // 5. du-te-vino: vândut și cumpărat iar
  const sells = trades.filter((t) => t.type === "Sell");
  const back = sells.map((s) => ({ s, b: trades.find((t) => t.type === "Buy" && t.symbol === s.symbol && t.date > s.date && dd(s.date, t.date) <= 120) })).filter((x) => x.b);
  if (back.length) push("warn", `Vândut și cumpărat iar: ${back.map((x) => x.s.symbol).join(", ")}`,
    back.map(({ s, b }) => `${s.symbol}: vândut ${dlabel(s.date)} la ${px(s.price, s.ccy)}, cumpărat din nou ${dlabel(b.date)} la ${px(b.price, b.ccy)}`).join("; ") + ". Asta înseamnă că încerci să ghicești momentul (market timing), ceea ce aproape nimeni nu reușește constant.",
    `Hotărăști o dată dacă vrei compania pe termen lung. Dacă da, o ții; dacă nu, nu te mai întorci la ea.`, { last: back.map((x) => x.b.date).sort().at(-1) });
  // 6. cumpărări în rafală (FOMO)
  const bySym = {}; for (const t of trades) if (t.type === "Buy") (bySym[t.symbol] ||= []).push(t);
  for (const [s, B] of Object.entries(bySym)) {
    if (core.has(s)) continue;
    for (let i = 0; i < B.length; i++) {
      let j = i; while (j + 1 < B.length && dd(B[i].date, B[j + 1].date) <= RULES.burstDays) j++;
      if (j === i) continue;
      const g = B.slice(i, j + 1), sum = g.reduce((a, t) => a + -t.net, 0), share = (sum / (depAt(B[j].date) || sum)) * 100;
      if (share >= RULES.maxBuy) {
        const lo = Math.min(...g.map((t) => t.price)), hi = Math.max(...g.map((t) => t.price)), up = g.at(-1).price > g[0].price;
        const span = dd(g[0].date, g.at(-1).date) + 1; // zile calendaristice, inclusiv prima și ultima
        push("bad", `${s}: ${g.length} cumpărări în ${span === 1 ? "aceeași zi" : span + " zile"}, ${fm(sum, 0)} €`,
          `${fm(share, 0)}% din banii depuși până atunci, puși deodată într-o singură acțiune${up ? `, iar prețul a urcat în timp ce cumpărai (${px(lo, g[0].ccy)} → ${px(hi, g[0].ccy)})` : ""}. Cumpăratul în grabă, când se vorbește mult de o acțiune, e de obicei cel mai scump moment.`,
          `O singură cumpărare pe lună pentru aceeași acțiune și maximum ${RULES.maxBuy}% din portofoliu deodată. Dacă simți că „trebuie acum”, aștepți 7 zile.`, { last: g.at(-1).date });
      }
      i = j;
    }
  }
  // 7. poziții pe minus mare: tentația de a „face media”
  const losers = indiv.filter((x) => x.plPct <= RULES.loser);
  if (losers.length) push("warn", `Pe minus mare: ${losers.map((x) => `${x.symbol} ${fm(x.plPct, 0)}%`).join(", ")}`,
    `Tentația e să cumperi mai mult ca să scazi prețul mediu. Asta mărește exact poziția care merge prost.`,
    `Nu cumperi mai mult dintr-o acțiune doar pentru că a scăzut. Te întrebi: „aș cumpăra-o azi dacă n-o aveam?” Dacă nu, nu adaugi.`, { when: `când revin peste −${Math.abs(RULES.loser)}%`, info: true });
  // 8. poziții prea mici ca să conteze
  const tiny = indiv.filter((x) => (x.value / S.equity) * 100 < 2);
  if (tiny.length) push("warn", `Poziții sub 2%: ${tiny.map((x) => x.symbol).join(", ")}`,
    `Chiar dacă ${tiny.length === 1 ? "se dublează" : "se dublează toate"}, câștigi sub 2% din portofoliu, dar fiecare îți ia atenție și comisioane.`,
    `Nu mai deschizi poziții mai mici de 3% din portofoliu. Pe cele existente nu le mai mărești.`, { when: "când nu mai ai poziții sub 2%", info: true });
  // 9. comenzi mici
  if (G.smallN) push("warn", `${G.smallN} comenzi sub ${RULES.minOrder} €`, `Comisionul e aproape fix, deci la comenzi mici plătești ${fm(G.smallPct, 2)}% în loc de ~0,1%.`,
    `O singură comandă pe lună, de minimum ${RULES.minOrder} €.`, { last: trades.filter((t) => Math.abs(t.net) < RULES.minOrder).at(-1)?.date });
  // 10. depuneri: comisionul băncii e fix, deci strângi ~1.000 € și depui o dată; contează media pe lună și pauzele lungi
  const deps = D.flows.filter((f) => f.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (deps.length) {
    const end = D.endDate || today, gaps = [], sumDep = deps.reduce((a, f) => a + f.amount, 0);
    for (let i = 1; i <= deps.length; i++) { const a = deps[i - 1].date, b = i < deps.length ? deps[i].date : end, g = dd(a, b); if (g > RULES.maxGap) gaps.push({ a, b, g, open: i === deps.length }); }
    const span = Math.max(1, dd(deps[0].date, end) / 30.44), avg = sumDep / span, size = sumDep / deps.length, feePct = (RULES.bankFee / size) * 100;
    const howTo = `Strângi ~${fm(RULES.depositBatch, 0)} € și îi depui dintr-o dată (comisionul băncii de ${RULES.bankFee} € înseamnă ${fm((RULES.bankFee / RULES.depositBatch) * 100, 1)}%), apoi cumperi VWCE în aceeași zi. Nu lași mai mult de ${RULES.maxGap} de zile între depuneri.`;
    if (gaps.length) push("bad", `${gaps.length === 1 ? "O pauză" : `${gaps.length} pauze`} de peste ${RULES.maxGap} de zile între depuneri`,
      gaps.map((x) => `${dlabel(x.a)} → ${x.open ? `${dlabel(x.b)} (extras), încă fără depunere` : dlabel(x.b)}: ${x.g} zile`).join("; ") +
      `. Comisionul nu e scuza: cu ~${fm(avg, 0)} €/lună strângi ${fm(RULES.depositBatch, 0)} € în ~${fm((RULES.depositBatch / avg) * 30.44, 0)} de zile. Restul pauzei înseamnă bani care au stat degeaba în bancă, sau că ai așteptat „un moment mai bun”. Nimeni nu ghicește momentul.`,
      `Transferi în ziua în care ai ${fm(RULES.depositBatch, 0)} €, fără excepții și fără să aștepți scăderi. Pauza maximă: ${RULES.maxGap} de zile.`, { last: gaps.at(-1).b });
    if (p.monthly && avg < p.monthly * 0.9 && span >= 3) push("warn", `În medie depui ${fm(avg, 0)} €/lună; planul tău e ${fm(p.monthly, 0)} €`,
      `Pe 20 de ani, contează suma medie pe lună, nu ziua exactă.`, howTo, { when: "când media ajunge la plan" });
    if (!gaps.length) okDep = `Depui câte ~${fm(size, 0)} € o dată (comisionul băncii: ${fm(feePct, 1)}%), în medie ${fm(avg, 0)} €/lună, fără pauze mai lungi de ${RULES.maxGap} de zile. `;
  }
  // 11. cash neinvestit
  if (G.avgDays > 5) push("warn", `Banii stau în medie ${fm(G.avgDays, 0)} zile în cash`, `Cât timp stau în cash, nu cresc.`, `Cumperi VWCE în ziua în care ajung banii în IBKR.`, { when: "când media scade sub 5 zile", info: true });
  // 12. alegerile tale față de nucleu
  if (G.X.n && G.X.pl < 0 && G.X.pl < G.C.pl) push("warn", `Acțiunile alese de tine: ${fm(G.X.pl, 0)} €; nucleul: +${fm(Math.max(0, G.C.pl), 0)} €`,
    `Pe ${fm(G.X.spent, 0)} € puși în acțiuni individuale ai pierdut, în timp ce VWCE a câștigat. Majoritatea investitorilor care aleg acțiuni nu bat indicele pe 10+ ani.`,
    `Îți pui un termen: dacă peste 12 luni acțiunile individuale sunt tot sub VWCE (vezi pagina Repere), nu mai cumperi acțiuni individuale deloc.`, { when: "când acțiunile tale ajung pe plus", info: true });

  // ce merge bine
  const ok = [];
  if (core.size) ok.push(`Ai un nucleu diversificat (${[...core].join(", ")}): asta e partea care face treaba pe 20 de ani.`);
  if (okDep) ok.push(okDep);
  if (G.feePct <= 0.3) ok.push(`Comisioanele totale sunt mici (${fm(G.feePct, 2)}% din sume).`);
  if (!D.trades.some((t) => t.qty < 0 && t.type === "Buy")) ok.push("Fără vânzări în lipsă și fără levier.");

  // ce ai făcut bine în ultima lună din extras (nota trebuie să vadă și asta)
  const end = D.endDate || today, last30 = trades.filter((t) => t.type === "Buy" && dd(t.date, end) <= 30);
  if (last30.length && last30.every((t) => core.has(t.symbol))) ok.unshift(`În ultimele 30 de zile din extras ai cumpărat doar nucleu (${fm(last30.reduce((a, t) => a - t.net, 0), 0)} €). Așa urcă nota.`);

  for (const x of out) {
    const w = weightAt(x, today); x.w = w; x.lvl = x.info ? "info" : w >= W.bad ? "bad" : w > 0 ? "warn" : "past";
    if (x.last) { const h = add(x.last, FRESH), z = add(x.last, FADE); x.out = z; x.whenTxt = x.base === "warn" ? `până pe ${dlabel(z)}, apoi iese din notă` : today <= h ? `întreg până pe ${dlabel(h)}, pe jumătate până pe ${dlabel(z)}, apoi iese din notă` : `pe jumătate până pe ${dlabel(z)}, apoi iese din notă`; }
    else if (x.fn) x.whenTxt = x.when;
    else if (x.clear) { x.out = x.clear; x.whenTxt = `iese din notă ${x.when ? `${x.when}; estimat ${dlabel(x.clear)}` : `pe ${dlabel(x.clear)}`}`; }
    else x.whenTxt = x.info ? x.when : x.when ? `iese din notă ${x.when}` : "";
  }
  const now = out.filter((x) => x.lvl !== "past"), past = out.filter((x) => x.lvl === "past"), rank = { bad: 0, warn: 1, info: 2 };
  const bad = now.filter((x) => x.lvl === "bad").length, warn = now.filter((x) => x.lvl === "warn").length;
  // cum urcă nota dacă de acum respecți regulile (nicio greșeală nouă, totul în nucleu)
  const future = [3, 6, 12].map((n) => ({ n, d: addM(n), score: scoreAt(out, addM(n)) }));
  const emLift = !p.emergency ? scoreAt(out.filter((x) => x.title !== EMERG), addM(3)) : null;
  return { items: now.sort((a, b) => rank[a.lvl] - rank[b.lvl] || b.w - a.w || (a.out || "9").localeCompare(b.out || "9")), past, ok, bad, warn, score: scoreAt(out, today), future, emLift, M };
}

// verificare înainte de cumpărare: [nivel, text]; nivel: no | warn | ok. newKind: „stock” sau „etf” pentru un simbol nou
export function preTrade(D, pos, S, core, p, sym, amount, newKind) {
  const r = [], add = (l, t) => r.push([l, t]), x = pos.find((y) => y.symbol === sym), known = D.trades.some((t) => t.symbol === sym);
  const k = known || core.has(sym) ? kindOf(D, core, sym) : newKind || "stock";
  const M = monthPlan(pos, S.equity, core, 0, p.target), c = CAP / 100, today = new Date().toISOString().slice(0, 10), y = new Date().getFullYear();
  if (!(amount > 0)) return { verdict: null, r };
  if (!p.emergency) add(k === "core" ? "warn" : "no", k === "core" ? "Nu ai confirmat fondul de urgență: întâi 3–6 luni de cheltuieli în bancă, apoi investești." : "Fără fond de urgență nu faci pariuri.");
  if (amount < RULES.minOrder) add("no", `Sub ${RULES.minOrder} €: comisionul te costă procentual prea mult. Strânge și cumpără o dată pe lună.`);
  else add("ok", `Suma e de minimum ${RULES.minOrder} €.`);
  if (k === "core") add("ok", `${sym} e nucleu: îl cumperi oricând, în ziua depunerii.`);
  else {
    if (k === "stock") {
      const G = diagnose(D, pos, S.equity, core);
      add("no", `Acțiune individuală: oprite în modul strict, inclusiv cele pe care le ai. Până acum: acțiunile tale ${G.X.pl >= 0 ? "+" : "−"}${fm(Math.abs(G.X.pl), 0)} €, nucleul ${G.C.pl >= 0 ? "+" : "−"}${fm(Math.abs(G.C.pl), 0)} €.`);
    }
    if (M.coreNow < p.target) add("no", `Nucleul e la ${fm(M.coreNow, 0)}%, sub ținta de ${p.target}%. Banii ăștia merg în ${[...core][0] || "nucleu"}.`);
    else add("ok", `Nucleul e la ținta de ${p.target}%.`);
    const left = RULES.satYear - satSpent(D, core, y);
    if (amount > left) add("no", `Bugetul de satelit pe ${y}: ${left > 0 ? `mai ai doar ${fm(left, 0)} €` : `epuizat (ai pus ${fm(RULES.satYear - left, 0)} € din ${fm(RULES.satYear, 0)} €)`}. Aștepți anul viitor.`);
    else add("ok", `Încape în bugetul de satelit pe ${y} (mai ai ${fm(left, 0)} €).`);
    if (k === "etf") {
      const other = pos.filter((p2) => p2.symbol !== sym && kindOf(D, core, p2.symbol) === "etf");
      if (other.length) add("no", `Ai deja o temă (${other.map((o) => o.symbol).join(", ")}). O singură temă o dată.`);
      add("warn", `Temă la modă? Dacă ETF-ul a crescut peste 50% în ultimul an, cumperi după ce a crescut, nu înainte. Costul anual (TER) peste 0,5% e prea mare pe 20 de ani.`);
    }
    const v = x?.value || 0, w = ((v + amount) / (S.equity + amount)) * 100, max = Math.max(0, (c * S.equity - v) / (1 - c));
    if (w > CAP) add("no", `După cumpărare, ${sym} ar fi ${fm(w, 1)}% din portofoliu (limita ${CAP}%). ${max >= RULES.minOrder ? `Maximum acum: ${fm(max, 0)} €.` : "Nu mai ai loc deloc."}`);
    if ((amount / (S.equity + amount)) * 100 > RULES.maxBuy) add("no", `${fm((amount / (S.equity + amount)) * 100, 1)}% din portofoliu deodată (maxim ${RULES.maxBuy}%).`);
    if (x && x.plPct <= RULES.loser) add("no", `${sym} e pe ${fm(x.plPct, 0)}%: nu cumperi ca să faci media.`);
    const lastBuy = D.trades.filter((t) => t.symbol === sym && t.type === "Buy").map((t) => t.date).sort().at(-1);
    if (lastBuy && dd(lastBuy, today) < RULES.cooldown) add("no", `Ai cumpărat ${sym} acum ${dd(lastBuy, today)} zile (${dlabel(lastBuy)}). Aștepți minimum ${RULES.cooldown} de zile.`);
    const lastSell = D.trades.filter((t) => t.symbol === sym && t.type === "Sell").map((t) => t.date).sort().at(-1);
    if (lastSell && dd(lastSell, today) < 120) add("no", `Ai vândut ${sym} pe ${dlabel(lastSell)}. Cumpărând-o înapoi, încerci să ghicești momentul.`);
  }
  const verdict = r.some(([l]) => l === "no") ? "no" : r.some(([l]) => l === "warn") ? "warn" : "ok";
  return { verdict, r };
}

// „Am X € — unde îi pun?”: ordine exacte (bucăți întregi) după reguli; ce nu respectă regulile merge în nucleu
export function allocate(D, pos, S, core, p, amount, useCash = true) {
  const today = new Date().toISOString().slice(0, 10), c = CAP / 100;
  const cash = useCash ? Math.max(0, D.cash || 0) : 0, budget = Math.max(0, amount) + cash, T = S.equity + Math.max(0, amount); // T = portofoliul după depunere
  const fee = (s) => { const f = D.trades.filter((t) => t.symbol === s && t.fee).map((t) => Math.abs(t.fee)); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : 1.25; };
  const cp = pos.filter((x) => core.has(x.symbol)).sort((a, b) => b.value - a.value), coreVal = cp.reduce((a, x) => a + x.value, 0);
  const coreNow = S.equity ? (coreVal / S.equity) * 100 : 0;
  // partea pentru acțiuni: doar dacă nucleul rămâne la țintă
  let forStocks = coreNow >= p.target ? Math.min(Math.max(0, RULES.satYear - satSpent(D, core)), Math.max(0, budget - Math.max((budget * p.target) / 100, (p.target / 100) * T - coreVal))) : 0;
  const no = [], picks = [];
  for (const x of pos.filter((y) => !core.has(y.symbol)).sort((a, b) => a.value - b.value)) {
    const w = (x.value / S.equity) * 100, last = D.trades.filter((t) => t.symbol === x.symbol && t.type === "Buy").map((t) => t.date).sort().at(-1);
    const days = last ? Math.round((new Date(today) - new Date(last)) / 864e5) : 999;
    // motivul specific al acțiunii; dacă n-are, regula nucleului (scrisă o singură dată în pagină)
    const own = w > CAP ? `e deja ${fm(w, 0)}% din portofoliu (limita ${CAP}%), blocată până scade sub limită`
      : x.plPct <= RULES.loser ? `e pe ${fm(x.plPct, 0)}%: nu cumperi ca să faci media`
      : w < 2 ? `poziție sub 2%: nu o mai mărești`
      : days < RULES.cooldown ? `ai cumpărat-o acum ${days} zile (aștepți ${RULES.cooldown})` : null;
    const why = own || (kindOf(D, core, x.symbol) === "stock" ? "acțiunile individuale sunt oprite (mod strict)" : coreNow < p.target ? "abia după ce nucleul ajunge la țintă" : forStocks < RULES.minOrder ? `bugetul de satelit pe ${new Date().getFullYear()} e epuizat` : null);
    if (why) { no.push({ s: x.symbol, why }); continue; }
    const room = Math.min((c * T - x.value) / (1 - c), (RULES.maxBuy / 100) * T, forStocks), n = Math.floor(room / x.price);
    if (n * x.price < RULES.minOrder) { no.push({ s: x.symbol, why: forStocks < RULES.minOrder ? "suma rămasă pentru acțiuni e sub 250 €" : "mai are loc sub 250 € până la limita de 10%" }); continue; }
    picks.push({ s: x.symbol, n, cost: n * x.price, price: x.price, fee: fee(x.symbol), core: false }); forStocks -= n * x.price;
  }
  // nucleul primește tot restul, în bucăți întregi (cel mai mare instrument din nucleu)
  let left = budget - picks.reduce((a, o) => a + o.cost + o.fee, 0);
  if (cp.length) { const x = cp[0], f = fee(x.symbol), n = Math.floor((left - f) / x.price); if (n > 0) { picks.unshift({ s: x.symbol, n, cost: n * x.price, price: x.price, fee: f, core: true }); left -= n * x.price + f; } }
  const spentCore = picks.filter((o) => o.core).reduce((a, o) => a + o.cost, 0);
  return { picks, no, left, cash, budget, coreNow, emergency: !!p.emergency, coreAfter: T ? ((coreVal + spentCore) / T) * 100 : 0, fees: picks.reduce((a, o) => a + o.fee, 0),
    stockShare: budget ? (picks.filter((o) => !o.core).reduce((a, o) => a + o.cost, 0) / budget) * 100 : 0 };
}
