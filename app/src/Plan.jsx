import React, { useMemo } from "react";
import { Chart, Legend, fm, sg, cl, km, mlabel, ani } from "./ui.jsx";
import { CAP, SCEN, planDefaults, project, yearsTo, needMonthly, monthPlan } from "./plan.js";

const Y0 = new Date().getFullYear();
const Num = ({ label, v, set, step = 1, min = 0, max, suf }) => <label>{label}
  <span className="inp"><input type="number" inputMode="decimal" min={min} max={max} step={step} value={v} onChange={(e) => set(e.target.value === "" ? 0 : +e.target.value)} />{suf && <i>{suf}</i>}</span></label>;

export default function Plan({ D, pos, S, P, setP, go }) {
  const p = planDefaults(D, P), core = useMemo(() => new Set(p.core), [p.core.join()]);
  const up = (k) => (v) => setP({ ...P, ...p, [k]: v });
  const years = Math.max(1, Math.min(50, Math.round(p.years) || 1)), unit = p.real ? " € (azi)" : " €";
  const o = { start: S.equity, deposited: D.deposits, monthly: p.monthly, years, growth: p.growth, real: p.real, infl: p.infl };
  const sc = useMemo(() => Object.fromEntries(SCEN.map(([k, , r]) => [k, project({ ...o, rate: r })])), [S.equity, D.deposits, p.monthly, years, p.growth, p.real, p.infl]);
  // „doar cât inflația”: aceleași depuneri, crescute exact cu inflația (nominal); ce e peste linie e câștig real
  const inf = useMemo(() => project({ ...o, real: false, rate: p.infl }), [S.equity, D.deposits, p.monthly, years, p.growth, p.infl]);
  const nom = useMemo(() => project({ ...o, real: false, rate: 7 }), [S.equity, D.deposits, p.monthly, years, p.growth]); // tabelul: mereu în euro nominali
  const end = { lo: sc.lo.at(-1).v, mid: sc.mid.at(-1).v, hi: sc.hi.at(-1).v, dep: sc.mid.at(-1).dep, inf: inf.at(-1).v };
  // Planul e în EURO, deci inflația trebuie să fie tot „în euro”:
  // - zona euro (~2%) dacă banii se vor cheltui în euro;
  // - Moldova măsurată în euro = scumpirea în lei corectată cu mișcarea cursului: dacă leul slăbește, un euro cumpără
  //   mai mulți lei și pierderea e mai mică; dacă leul se întărește (ca în 2026), pierderea în euro e chiar mai mare.
  //   Ținta BNM (5%) și inflația în lei descriu prețurile în lei, nu puterea de cumpărare a unui euro în Moldova.
  const mk = Object.keys(D.MD?.mom || {}).sort().slice(-12), md12 = mk.length === 12 ? +((mk.reduce((a, m) => (a * D.MD.mom[m]) / 100, 1) - 1) * 100).toFixed(1) : D.MD?.annual ? +(+D.MD.annual).toFixed(1) : null;
  // cât s-a scumpit euro față de leu în aceleași 12 luni ca inflația (de la sfârșitul lunii dinaintea ferestrei la sfârșitul ultimei luni)
  const fxp = D.MD?.fx || [], fxAt = (d) => [...fxp].reverse().find(([t]) => t <= d)?.[1];
  const endOf = (m) => `${m}-31`, before = (m) => { let [y, mo] = m.split("-").map(Number); if (--mo < 1) { mo = 12; y--; } return `${y}-${String(mo).padStart(2, "0")}`; };
  const fxE = mk.length === 12 ? fxAt(endOf(mk.at(-1))) : fxp.at(-1)?.[1], fxS = mk.length === 12 ? fxAt(endOf(before(mk[0]))) : null;
  const fx12 = fxE && fxS ? fxE / fxS - 1 : null;
  const mdEur = md12 != null && fx12 != null ? +(((1 + md12 / 100) / (1 + fx12) - 1) * 100).toFixed(1) : null;
  const presets = [["Zona euro", 2], ...(mdEur != null ? [["Moldova, în euro (12 luni)", mdEur]] : []), ["Ținta BNM (în lei)", 5], ...(md12 ? [["Moldova în lei (12 luni)", md12]] : [])];
  const leiInfl = (md12 != null && +p.infl === md12) || +p.infl === 5;
  const kEnd = Math.pow(1 + p.infl / 100, years); // cât valorează 1 € de azi peste `years` ani
  const lastMonthly = p.monthly * Math.pow(1 + p.growth / 100, years - 1);
  const goalIn = SCEN.map(([k, n, r]) => [n, yearsTo(p.goal, { ...o, rate: r })]), need = needMonthly(p.goal, { ...o, rate: 7 });
  const M = monthPlan(pos, S.equity, core, p.monthly, p.target);
  const marks = [...new Set([1, 5, 10, 15, 20, 25, 30, 40, 50].filter((y) => y < years).concat(years))];
  const firstDep = D.flows.find((f) => f.amount > 0)?.date;
  return <>
    <div className="card hero plan">
      <div>
        <div className="lbl">{firstDep ? `Început: ${mlabel(firstDep.slice(0, 7))} · ` : ""}în {Y0 + years} (peste {ani(years)}), scenariul de bază</div>
        <div className="big">{fm(end.mid, 0)}{unit}</div>
        <div className="sub" style={{ marginTop: 0 }}>între <b>{fm(end.lo, 0)}</b> (pesimist) și <b>{fm(end.hi, 0)}</b> (optimist)</div>
        {!p.real && <div className="sub" style={{ marginTop: 4 }}>Doar ca să ții pasul cu inflația de {fm(p.infl, 1)}%/an îți trebuie <b>{fm(end.inf, 0)} €</b>; peste inflație: <b className={end.mid >= end.inf ? "pos" : "neg"}>{end.mid >= end.inf ? "+" : "−"}{fm(Math.abs(end.mid - end.inf), 0)} €</b>.</div>}
        <div className="mini" style={{ marginTop: 14 }}>
          <div><span className="lbl">Depui total</span><b>{km(end.dep)} €</b></div>
          <div><span className="lbl">Câștig din randament</span><b className="pos">{km(end.mid - end.dep)} €</b></div>
          <div><span className="lbl">Venit / lună{p.real ? "" : " (azi)"}</span><b>{fm((end.mid * 0.04) / 12 / (p.real ? 1 : kEnd), 0)} €</b>
            {!p.real && <span className="mu" style={{ fontSize: 11 }}>{fm((end.mid * 0.04) / 12, 0)} € în {Y0 + years}</span>}</div>
        </div>
      </div>
      <div className="ctl">
        <Num label="Depui pe lună" v={p.monthly} set={up("monthly")} step={50} suf="€" />
        <Num label="Ani" v={p.years} set={up("years")} min={1} max={50} />
        <Num label="Mărești depunerea anual cu" v={p.growth} set={up("growth")} step={0.5} suf="%" />
        <Num label="Nucleu (ETF) țintă" v={p.target} set={up("target")} step={5} max={100} suf="%" />
        <Num label="Inflație pe an" v={p.infl} set={up("infl")} step={0.5} suf="%" />
        <label className="chk" style={{ gridColumn: "auto", alignSelf: "end", marginBottom: 8 }}><input type="checkbox" checked={p.real} onChange={(e) => up("real")(e.target.checked)} />Arată în banii de azi</label>
        <div className="chips" style={{ gridColumn: "1/-1" }}>{presets.map(([n, v]) => <button key={n} className={"chip" + (+p.infl === v ? " on" : "")} style={{ "--c": "var(--s2)" }} onClick={() => up("infl")(v)}><i />{n} {fm(v, 1)}%</button>)}</div>
        <p className="hint" style={{ gridColumn: "1/-1", margin: 0 }}>Depunerea crește de la {fm(p.monthly, 0)} € la ~{fm(lastMonthly, 0)} €/lună în {Y0 + years - 1}{p.growth > p.infl ? ` (mai repede decât inflația de ${fm(p.infl, 1)}%: presupui că venitul tău crește real în fiecare an)` : ""}.</p>
        {leiInfl && <p className="hint warnc" style={{ gridColumn: "1/-1", margin: 0 }}>⚠️ {fm(p.infl, 1)}% descrie prețurile în lei, dar planul e în euro. Pentru euro contează cât se scumpesc lucrurile măsurat în euro: „Zona euro” dacă îi vei cheltui în euro{mdEur != null ? `, „Moldova, în euro” (${fm(mdEur, 1)}% în ultimele 12 luni) dacă îi vei cheltui aici` : ", sau inflația din Moldova corectată cu cursul EUR/MDL dacă îi vei cheltui aici"}.</p>}
      </div>
    </div>

    <div className="card"><h2><span>Cum crește</span></h2>
      <p className="hint">Randament anual după costuri: pesimist {SCEN[0][2]}%, de bază {SCEN[1][2]}%, optimist {SCEN[2][2]}% (VWCE a făcut istoric ~7–8%/an în EUR, cu ani de −20…−30%). Venit / lună = regula 4%: cât poți retrage fără să termini banii.{!p.real && <> Linia portocalie = cât ar trebui să ai doar ca să ții pasul cu inflația de {fm(p.infl, 1)}%/an; ce e peste ea e câștig real.</>}</p>
      <Legend items={[["De bază", "var(--s1)"], ["Pesimist – optimist", "var(--s1)", "band"], ...(p.real ? [] : [[`Doar cât inflația (${fm(p.infl, 1)}%)`, "var(--s2)", "dash"]]), ["Total depus", "var(--mu)", "dash"]]} />
      <Chart x={sc.mid.map((_, i) => i)} height={260} fy={km} tipY={(v) => fm(v, 0) + " €"}
        fx={(i, full) => (full ? (i ? `${Y0 + i} · peste ${ani(i)}` : `Acum (${Y0})`) : String(Y0 + i))}
        band={{ name: "Pesimist – optimist", lo: sc.lo.map((r) => r.v), hi: sc.hi.map((r) => r.v), color: "var(--s1)" }}
        series={[{ id: "dep", name: "Total depus", color: "var(--mu)", dash: "5 4", width: 1.75, data: sc.mid.map((r) => r.dep) },
          ...(p.real ? [] : [{ id: "inf", name: `Doar cât inflația (${fm(p.infl, 1)}%)`, color: "var(--s2)", dash: "7 4", width: 2, data: inf.map((r) => r.v) }]), { id: "mid", name: "De bază", color: "var(--s1)", width: 2.5, data: sc.mid.map((r) => r.v) }]} />
      <h2 style={{ marginTop: 18 }}><span>Pe ani: cât ai față de inflație</span></h2>
      <p className="hint">Scenariul de bază (7%/an), în euro. <b>Ca să ții pasul</b> = ce ai acum ({fm(S.equity, 0)} €) plus fiecare depunere, crescute doar cu inflația de {fm(p.infl, 1)}%/an: atât trebuie să ai ca să cumperi la fel ca azi. <b>Peste inflație</b> = câștigul real. <b>În banii de azi</b> = valoarea împărțită la inflația adunată până atunci.</p>
      <div className="calc">Exemplu, {Y0 + 1}: pornești de la {fm(S.equity, 0)} € și depui {fm(p.monthly * 12, 0)} € în an. Ca să ții pasul cu inflația îți trebuie <b>{fm(inf[1].v, 0)} €</b>; cu 7% ajungi la <b>{fm(nom[1].v, 0)} €</b>, adică <b className={cl(nom[1].v - inf[1].v)}>{sg(nom[1].v - inf[1].v, 0)} €</b> peste inflație. În banii de azi: {fm(nom[1].v / Math.pow(1 + p.infl / 100, 1), 0)} €.</div>
      <div className="tw nosticky" style={{ marginTop: 10 }}><table><thead><tr><th>Anul</th><th className="hm">Depus total</th><th>Ca să ții pasul</th><th>Valoare</th><th>Peste inflație</th><th className="hm">În banii de azi</th></tr></thead>
        <tbody>{marks.map((y) => { const v = nom[y].v, need = inf[y].v, d = v - need; return <tr key={y}><td>{Y0 + y} <span className="mu">· {ani(y)}</span></td>
          <td className="hm">{fm(nom[y].dep, 0)}</td><td>{fm(need, 0)}</td><td><b>{fm(v, 0)}</b></td>
          <td className={cl(d)}>{sg(d, 0)} <span className="mu">({sg((d / need) * 100, 0)}%)</span></td><td className="hm">{fm(v / Math.pow(1 + p.infl / 100, y), 0)}</td></tr>; })}</tbody></table></div>
    </div>

    <div className="card"><h2><span>Ce faci la fiecare depunere</span></h2>
      <p className="hint">Cu prețurile de azi. Sunt calcule, nu sfaturi financiare.</p>
      <ol className="steps">
        <li><b>În medie {fm(p.monthly, 0)} €/lună.</b> Comisionul băncii e fix (5 €), așa că strângi ~1.000 € și faci un singur transfer în IBKR, imediat ce îi ai: pauză maximă 45 de zile.</li>
        <li>În ziua în care ajung banii (pentru {fm(p.monthly, 0)} €): {M.rows.filter((r) => r.n).length ? M.rows.filter((r) => r.n).map((r, i) => <span key={r.s}>{i ? ", " : ""}cumperi <b>{r.n} × {r.s}</b> (~{fm(r.cost, 0)} €, preț {fm(r.price, 2)} €)</span>) : "nucleul nu are încă un ETF ales (vezi mai jos)"}.
          <span className="mu"> Nucleul trece de la {fm(M.coreNow, 0)}% la {fm(M.coreAfter, 0)}%.</span></li>
        {M.rest > 1 ? <li>Restul de <b>{fm(M.rest + M.left, 0)} €</b> poate merge într-un ETF pe o temă, maximum 1.000 €/an în total și niciodată în acțiuni individuale. Verifică întâi în Control; dacă nu, tot în nucleu.</li>
          : <li>Fără acțiuni individuale luna asta: tot ce depui merge în nucleu până ajunge la {p.target}%{M.k > 1 ? ` (~${M.k} luni)` : ""}.{M.left > 1 && <> Rămân ~{fm(M.left, 0)} € cash pentru luna viitoare.</>}</li>}
        <li><b>Nu vinzi</b> când piața scade; reechilibrezi doar cu banii noi. O dată pe an mărești depunerea cu {fm(p.growth, 1)}%.</li>
      </ol>
    </div>

    <div className="card"><h2><span>Ținta ta</span></h2>
      <div className="ctl one"><Num label={`Vreau să ajung la${p.real ? " (în banii de azi)" : ""}`} v={p.goal} set={up("goal")} step={10000} suf="€" /></div>
      {!p.real && <p className="hint">Suma e în euro din anul în care o atingi. {fm(p.goal, 0)} € în {Y0 + years} cumpără cât ~{fm(p.goal / kEnd, 0)} € azi (inflație {fm(p.infl, 1)}%/an). Bifează „Arată în banii de azi” ca ținta să fie în puterea de cumpărare de acum.</p>}
      <div className="brk">
        {goalIn.map(([n, y]) => <div key={n}><span>{n}</span><b>{y == null ? "peste 60 de ani" : `în ~${y < 10 ? fm(y, 1) + " ani" : ani(y)} (${Y0 + Math.ceil(y)})`}</b></div>)}
        <div><span>Ca s-o atingi în {ani(years)} (scenariul de bază)</span><b>{need == null ? "–" : need === 0 ? "o atingi fără depuneri noi" : `${fm(Math.ceil(need / 10) * 10, 0)} €/lună`}</b></div>
      </div></div>

    <div className="card linkcard" onClick={() => go("ct")} role="button"><b>Verifică-ți greșelile în pagina Control →</b><span className="mu">Ce ai greșit până acum, ce faci de acum, și verificarea „înainte să apeși Cumpără”.</span></div>
  </>;
}
