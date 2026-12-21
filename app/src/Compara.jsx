import React, { useMemo } from "react";
import { xirr, ffill, stats, monthly } from "./calc.js";
import { Chart, Legend, fm, sg, cl, mlabel, dlabel, dshort } from "./ui.jsx";
import { planDefaults } from "./plan.js";
import { locOf } from "./inflatie.js";

const pc = (v, d = 1) => (v == null ? "–" : sg(v * 100, d) + "%");
// culori pe entitate (fixe): portofoliul = slotul 1; inflația = referință neutră, punctată
const COLOR = { port: "var(--s1)", world: "var(--s2)", sp500: "var(--s3)", ndx: "var(--s4)", infl: "var(--mu)" };
const NAME_BASE = { port: "Portofoliul tău", world: "Doar VWCE", sp500: "S&P 500", ndx: "Nasdaq 100", infl: "Inflația Moldova" };
const SHORT_BASE = { port: "Tu", world: "Doar VWCE", sp500: "S&P 500", ndx: "Nasdaq 100", infl: "Inflație MD" };
const TABLE_ONLY = new Set(["ndx"]); // repere doar în tabel și verdict, nu în grafic sau carduri
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;

// indicele prețurilor din Moldova pe zile (1 la începutul primei luni), din variațiile lunare BNS sau din rata anuală
export function cpiDaily(MD, grid) {
  if (!MD) return null;
  const mom = MD.mom || {}, known = Object.keys(mom).sort(), lastF = known.length ? mom[known.at(-1)] / 100 : Math.pow(1 + (MD.annual || 0) / 100, 1 / 12);
  const f = (m) => (mom[m] ? mom[m] / 100 : lastF); // luna nepublicată încă: ultima variație cunoscută
  let base = 1, cur = grid[0].slice(0, 7);
  return grid.map((d) => {
    const m = d.slice(0, 7);
    while (cur < m) { base *= f(cur); const [y, mm] = cur.split("-").map(Number); cur = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`; }
    const dim = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
    return base * Math.pow(f(m), +d.slice(8, 10) / dim);
  });
}

export default function Compara({ D, H, B, P = {} }) {
  const start = D.flows[0]?.date;
  // inflația de comparat = locul ales în Plan 20 ani: pentru Moldova datele lunare reale (BNS + curs EUR/MDL),
  // pentru celelalte locuri procentul anual din plan, aplicat zi cu zi
  const pl = planDefaults(D, P), loc = locOf(pl.loc), inflName = `Inflația ${loc.scurt}`, inflRate = +pl.infl;
  const NAME = { ...NAME_BASE, infl: inflName }, SHORT = { ...SHORT_BASE, infl: loc.md ? "Inflație MD" : loc.custom ? "Inflație" : `Infl. ${loc.scurt}` };

  const M = useMemo(() => {
    if (!H || !B || !start) return null;
    const ids = ["world", "sp500", "ndx"].filter((k) => B[k]?.prices?.length > 5);
    if (!ids.length) return null;
    const grid = B[ids[0]].prices.map((x) => x[0]).filter((d) => d >= start), n = grid.length;
    if (n < 5) return null;
    // depunerile pe grilă (o depunere din weekend intră în prima zi de tranzacționare următoare)
    const F = Array(n).fill(0); for (const f of D.flows) { const i = grid.findIndex((d) => d >= f.date); if (i >= 0) F[i] += f.amount; }
    const cum = []; F.reduce((a, v, i) => (cum[i] = a + v), 0);
    // valoarea portofoliului pe zi: cash + cantitate × preț (istoric Yahoo, în EUR)
    const syms = [...new Set(D.trades.map((t) => t.symbol))], tr = [...D.trades].sort((a, b) => a.date.localeCompare(b.date));
    const px = Object.fromEntries(syms.map((s) => [s, ffill(H[s]?.prices || [], grid)]));
    const missing = syms.filter((s) => !H[s]?.prices?.length);
    const cash = ffill(D.cashSeries || [], grid).map((v) => v ?? 0), q = Object.fromEntries(syms.map((s) => [s, 0]));
    let k = 0;
    const V = grid.map((d, i) => { while (k < tr.length && tr[k].date <= d) q[tr[k].symbol] += tr[k++].qty; let v = cash[i]; for (const s of syms) if (Math.abs(q[s]) > 1e-9) v += q[s] * (px[s][i] ?? 0); return v; });
    // randament ponderat în timp (TWR): depunerile nu contează ca randament
    const Wp = [1]; for (let i = 1; i < n; i++) { const den = V[i - 1] + F[i]; Wp.push(Wp[i - 1] * (den > 1e-6 ? V[i] / den : 1)); }
    const W = { port: Wp }, Vb = { port: V };
    const into = (p) => { let u = 0; return p.map((x, i) => { u += F[i] / x; return u * x; }); }; // aceleași depuneri, în aceleași zile
    for (const id of ids) {
      let p = ffill(B[id].prices, grid); const f0 = p.find((x) => x != null); p = p.map((x) => x ?? f0);
      W[id] = p.map((x) => x / p[0]); Vb[id] = into(p);
    }
    // inflația din Moldova, exprimată în EUR: cât trebuia să valoreze fiecare depunere ca să cumperi în lei la fel ca în ziua depunerii
    const I = loc.md ? cpiDaily(D.MD, grid) : null, all = ["port", ...ids];
    let infl = null;
    if (!loc.md && Number.isFinite(inflRate)) {
      // „prețul” în EUR al coșului de consum, crescut cu procentul anual ales
      const p = grid.map((d) => Math.pow(1 + inflRate / 100, days(grid[0], d) / 365));
      W.infl = p; Vb.infl = into(p); all.push("infl");
      infl = { custom: true, rate: inflRate };
    } else if (I) {
      const R = ffill(D.MD.fx || [], grid), r0 = R.find((x) => x != null) || 1, Rf = R.map((x) => x ?? r0); // curs EUR/MDL
      const p = I.map((x, i) => x / Rf[i]); // „prețul” în EUR al coșului de consum din Moldova
      W.infl = p.map((x) => x / p[0]); Vb.infl = into(p); all.push("infl");
      const mk = Object.keys(D.MD.mom || {}).sort().slice(-12);
      infl = { src: D.MD.src, y12: mk.length === 12 ? (mk.reduce((a, m) => (a * D.MD.mom[m]) / 100, 1) - 1) * 100 : D.MD.annual, lastM: mk.at(-1),
        lei: (I.at(-1) / I[0] - 1) * 100, fxChg: (Rf.at(-1) / Rf[0] - 1) * 100 };
    }
    const last = grid.at(-1), st = {}, xi = {}, mo = {};
    for (const id of all) { st[id] = stats(W[id], grid); xi[id] = xirr(D.flows, Vb[id].at(-1), last); mo[id] = monthly(W[id], grid); }
    const mrows = mo.port.map((m, i) => { const r = { d: m.month }; for (const id of all) r[id] = (mo[id][i]?.r ?? 0) * 100; return r; });
    return { ids, all, grid, cum, Vb, st, xi, mrows, missing, last, infl, days: days(grid[0], last) };
  }, [D, H, B, start, loc.id, inflRate]);

  if (!start) return <div className="card">Nu există depuneri în CSV, nu am față de ce compara.</div>;
  if (!M) return <div className="card">Nu am istoricul reperelor (Yahoo Finance nu a răspuns la ultimul calcul). Apasă „Actualizează la zi”.</div>;

  const endV = (id) => M.Vb[id].at(-1), gain = (id) => M.Vb[id].map((v, i) => v - M.cum[i]);
  const vs = (id) => endV("port") - endV(id);
  const verdict = [
    M.Vb.world && [vs("world") >= 0 ? "ok" : "warn", vs("world") >= 0 ? <>Ai bătut varianta <b>doar VWCE</b> cu {fm(vs("world"), 0)} €: alegerile tale au adus ceva în plus.</>
      : <>Varianta <b>doar VWCE</b> ar fi avut cu <b>{fm(-vs("world"), 0)} € mai mult</b>. Acțiunile alese de tine au costat bani față de a nu face nimic în plus.</>],
    M.Vb.sp500 && [vs("sp500") >= 0 ? "ok" : "warn", <>Față de <b>S&P 500</b> (piața americană din care îți alegi acțiunile): {vs("sp500") >= 0 ? `peste cu ${fm(vs("sp500"), 0)} €` : `sub cu ${fm(-vs("sp500"), 0)} €`}.</>],
    M.Vb.ndx && [vs("ndx") >= 0 ? "ok" : "warn", <>Față de <b>Nasdaq 100</b> (ETF-ul SXRV, cu dividende), reperul pentru acțiuni tech ca GOOG, NFLX, INTC: {vs("ndx") >= 0 ? `peste cu ${fm(vs("ndx"), 0)} €` : <>sub cu <b>{fm(-vs("ndx"), 0)} €</b>. Un ETF pe Nasdaq ar fi bătut alegerile tale tech</>}.</>],
    M.Vb.infl && [vs("infl") >= 0 ? "ok" : "warn", vs("infl") >= 0 ? <>Ești peste <b>{"inflația " + loc.scurt}</b> cu {fm(vs("infl"), 0)} €: banii tăi cumpără mai mult decât în ziua depunerii.</>
      : <>Ești sub <b>{"inflația " + loc.scurt}</b> cu <b>{fm(-vs("infl"), 0)} €</b>: azi cumperi mai puțin cu banii ăștia decât în ziua în care i-ai depus.</>],
  ].filter(Boolean);

  return <>
    <div className="card">
      <h2><span>Tu față de repere</span></h2>
      <p className="hint">{dlabel(M.grid[0])} → {dlabel(M.last)}. Pentru fiecare reper: <b>aceleași depuneri, în aceleași zile</b>. Toate în EUR.</p>
      <div className="kpis">
        {M.all.filter((id) => !TABLE_ONLY.has(id)).map((id) => { const d = vs(id); return <div className={"kpi" + (id === "port" ? " main" : "")} key={id}>
          <span className="lbl"><i className={"key" + (id === "infl" ? " dash" : "")} style={{ background: COLOR[id] }} />{NAME[id]}</span><b>{fm(endV(id), 0)} €</b>
          <span className={cl(endV(id) - M.cum.at(-1))}>{sg(endV(id) - M.cum.at(-1), 0)} € {id === "infl" ? "necesar ca să ții pasul" : "câștig"}</span>
          {id !== "port" && <span className={"vs " + cl(d)}>{d >= 0 ? "Ești peste cu " : "Ești sub cu "}{fm(Math.abs(d), 0)} €</span>}</div>; })}
      </div>
      {M.Vb.infl && <p className="hint" style={{ marginTop: 10 }}>Cum se calculează „{NAME.infl}”: fiecare depunere a ta, în ziua în care ai făcut-o, crescută cu {M.infl?.custom ? `${fm(M.infl.rate, 1)}% pe an` : "scumpirea prețurilor din Moldova (BNS), corectată cu cursul EUR/MDL"} până azi. E suma de care aveai nevoie azi ca să cumperi cât cumpărai cu depunerile în ziua în care le-ai făcut.</p>}
      <ul className="ins" style={{ marginTop: 14 }}>{verdict.map(([t, x], i) => <li key={i}><i className={"gl " + t}>{t === "ok" ? "✓" : "!"}</i><span>{x}</span></li>)}</ul>
      {M.days < 365 && <div className="sub">Sub un an e puțin pentru concluzii definitive, dar direcția contează: dacă după 2–3 ani ești tot sub „doar VWCE”, renunță la acțiunile individuale.</div>}
      {M.missing.length > 0 && <div className="note" style={{ marginTop: 12 }}>⚠️ <span>Lipsește istoricul de preț pentru {M.missing.join(", ")}, așa că valoarea portofoliului e subestimată.</span></div>}
    </div>

    <div className="card"><h2><span>Câștig în €, cu aceleași depuneri</span></h2>
      <Legend items={M.all.filter((id) => !TABLE_ONLY.has(id)).map((id) => [NAME[id], COLOR[id], id === "infl" ? "dash" : null])} />
      <Chart x={M.grid} height={270} zero fx={(d, full) => (full ? dlabel(d) : dshort(d))} tipY={(v) => sg(v, 0) + " €"}
        series={[...M.all.filter((id) => id !== "port" && !TABLE_ONLY.has(id)).map((id) => ({ id, name: NAME[id], color: COLOR[id], width: 1.75, dash: id === "infl" ? "5 4" : undefined, data: gain(id) })),
          { id: "port", name: NAME.port, color: COLOR.port, width: 2.75, data: gain("port") }]} />
      <div className="tw nosticky" style={{ marginTop: 12 }}><table className="cmp"><thead><tr><th>Măsură</th>{M.all.map((id) => <th key={id}>{SHORT[id]}</th>)}</tr></thead><tbody>
        <tr><td>Câștig cu aceleași depuneri</td>{M.all.map((id) => <td key={id} className={cl(endV(id) - M.cum.at(-1))}>{sg(endV(id) - M.cum.at(-1), 0)} €</td>)}</tr>
        <tr><td>Randament (fără efectul depunerilor)</td>{M.all.map((id) => <td key={id} className={cl(M.st[id].total)}>{pc(M.st[id].total)}</td>)}</tr>
        <tr><td>Pe an (XIRR)</td>{M.all.map((id) => <td key={id} className={M.xi[id] == null ? "" : cl(M.xi[id])}>{pc(M.xi[id])}</td>)}</tr>
        <tr><td>Cea mai mare scădere</td>{M.all.map((id) => <td key={id} className={id === "infl" ? "" : "neg"}>{id === "infl" ? "–" : fm(M.st[id].mdd * 100, 1) + "%"}</td>)}</tr>
        <tr><td>Volatilitate</td>{M.all.map((id) => <td key={id}>{id === "infl" ? "–" : fm(M.st[id].vol * 100, 0) + "%"}</td>)}</tr>
      </tbody></table></div>
      {M.infl?.custom && <p className="hint" style={{ marginTop: 10 }}>{inflName}: presupunere de {fm(M.infl.rate, 1)}% pe an, aleasă în Plan 20 ani („Unde vei cheltui banii”). Schimb-o acolo ca să compari cu alt loc.</p>}
      {M.infl && !M.infl.custom && <p className="hint" style={{ marginTop: 10 }}>Inflația Moldova: {M.infl.y12 != null && <>ultimele 12 luni <b>{fm(M.infl.y12, 1)}%</b> în lei{M.infl.lastM && ` (până în ${mlabel(M.infl.lastM)})`}; </>}
        în perioada ta prețurile în lei au urcat {fm(M.infl.lei, 1)}%, iar euro {M.infl.fxChg >= 0 ? "s-a scumpit" : "s-a ieftinit"} cu {fm(Math.abs(M.infl.fxChg), 1)}% față de leu. Sursa: {M.infl.src}.</p>}
      <details className="fold"><summary>Pe luni (%)</summary><div className="tw nosticky"><table><thead><tr><th>Luna</th>{M.all.map((id) => <th key={id}>{SHORT[id]}</th>)}</tr></thead>
        <tbody>{[...M.mrows].reverse().map((r) => <tr key={r.d}><td>{mlabel(r.d)}</td>{M.all.map((id) => <td key={id} className={cl(r[id])}>{sg(r[id], 1)}%</td>)}</tr>)}</tbody></table></div></details>
      <details className="fold"><summary>De ce aceste repere</summary><ul className="how">
        <li><b>Doar VWCE</b> e reperul principal: e alternativa reală pe care o ai deja. Dacă toate depunerile mergeau doar în VWCE, fără nicio alegere, cât aveai? Dacă ești sub, alegerea acțiunilor te-a costat.</li>
        <li><b>S&P 500</b> (cu dividende): toate acțiunile tale individuale sunt americane, deci ele trebuie să bată măcar piața americană.</li>
        <li><b>Inflația</b> locului ales în Plan 20 ani („Unde vei cheltui banii”): întrebarea de bază e dacă banii tăi cumpără mai mult acolo unde îi vei cheltui. Pentru Moldova se folosesc datele lunare reale și cursul EUR/MDL; pentru celelalte locuri, procentul anual din plan.</li>
        <li><b>Nasdaq 100</b> (ETF-ul SXRV în EUR, cu dividende) e doar în tabel: se suprapune mult cu S&P 500, dar e reperul cel mai dur pentru acțiunile tech pe care le alegi. Dacă nu-l bați, un ETF pe Nasdaq făcea treaba mai bine.</li>
        <li><b>Randamentul fără depuneri</b> (TWR) măsoară doar alegerile. Dacă e peste reper, dar câștigul în € e sub, diferența vine din cash ținut sau din momentul cumpărării.</li>
      </ul></details>
    </div>
  </>;
}
