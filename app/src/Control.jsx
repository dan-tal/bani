import React, { useMemo, useState } from "react";
import { fm, dlabel, mlabel } from "./ui.jsx";
import { planDefaults } from "./plan.js";
import { RULES, audit, preTrade, satSpent } from "./control.js";
import Propunere from "./Propunere.jsx";

const ICON = { bad: "✕", warn: "!", ok: "✓", no: "✕", past: "·", info: "i" };
const Item = ({ x }) => <div className={"ai " + x.lvl}>
  <div className="t"><i className={"gl " + (x.lvl === "past" || x.lvl === "info" ? "mu" : x.lvl)}>{ICON[x.lvl]}</i><b>{x.title}</b></div>
  <p>{x.detail}</p>
  <p className="fix"><b>Ce faci:</b> {x.fix}</p>
  {x.lvl === "info" ? <p className="when">Nu scade nota: e situația de acum, nu o greșeală nouă. Se rezolvă {x.whenTxt}.</p>
    : x.lvl !== "past" && x.whenTxt && <p className="when"><b>−{fm(x.w, 1).replace(/,0$/, "")} din notă</b> · {x.whenTxt}</p>}
</div>;

export default function Control({ D, pos, S, P, setP }) {
  const p = planDefaults(D, P), core = useMemo(() => new Set(p.core), [p.core.join()]);
  const A = useMemo(() => audit(D, pos, S, core, p), [D, pos, S, core, p.monthly, p.target, p.emergency]);
  const syms = [...new Set([...pos.map((x) => x.symbol), ...D.trades.map((t) => t.symbol)])];
  const [sym, setSym] = useState(syms.find((s) => !core.has(s)) || syms[0] || ""), [newSym, setNew] = useState(""), [amt, setAmt] = useState(500);
  const isNew = sym === "__stock" || sym === "__etf", target = isNew ? newSym.trim().toUpperCase() || "NOU" : sym;
  const T = preTrade(D, pos, S, core, p, target, amt, sym === "__etf" ? "etf" : sym === "__stock" ? "stock" : undefined);
  const Y = new Date().getFullYear(), sat = satSpent(D, core, Y);
  const toggle = (s) => { const n = new Set(core); n.has(s) ? n.delete(s) : n.add(s); setP({ ...P, ...p, core: [...n] }); };
  const grade = A.score >= 8 ? "ok" : A.score >= 5 ? "warn" : "bad";

  return <>
    <div className="card hero">
      <div><div className="lbl">Disciplina ta · extras până la {dlabel(D.endDate)}</div>
        <div className="big"><span className={"grade " + grade}>{A.score}</span><span className="of">/10</span></div>
        <div className="sub" style={{ marginTop: 0 }}><b className="neg">{A.bad} {A.bad === 1 ? "greșeală" : "greșeli"}</b> de corectat · <b className="warnc">{A.warn} {A.warn === 1 ? "atenționare" : "atenționări"}</b>{A.items.some((x) => x.lvl === "info") && <> · {A.items.filter((x) => x.lvl === "info").length} de urmărit</>}</div>
        <div className="climb"><span className="lbl">Cum urcă nota dacă respecți regulile de acum încolo</span>
          <div className="steps3">{[{ l: "Azi", score: A.score }, ...A.future.map((f) => ({ l: mlabel(f.d.slice(0, 7)), score: f.score }))].map((f, i) =>
            <div key={i}><b className={f.score >= 8 ? "pos" : f.score >= 5 ? "warnc" : "neg"}>{f.score}</b><span>{f.l}</span></div>)}</div>
          {A.emLift != null && <p className="hint" style={{ margin: "6px 0 0" }}>Dacă ai deja fond de urgență și îl bifezi, nota din {mlabel(A.future[0].d.slice(0, 7))} devine {A.emLift}.</p>}
          <p className="hint" style={{ margin: "6px 0 0" }}>Cumpărările făcute după {dlabel(D.endDate)} intră în notă după ce încarci CSV-ul nou. O cumpărare corectă nu șterge greșelile, dar ele ies din notă pe rând: o greșeală contează întreg 90 de zile, pe jumătate până la 180 de zile, apoi rămâne doar lecție.</p></div>
        <label className="chk em"><input type="checkbox" checked={!!p.emergency} onChange={(e) => setP({ ...P, ...p, emergency: e.target.checked })} />Am fond de urgență: 3–6 luni de cheltuieli în bancă, în afara IBKR</label>
        <div className="sub">Satelit {Y}: <b className={sat > RULES.satYear ? "neg" : ""}>{fm(sat, 0)} €</b> din {fm(RULES.satYear, 0)} €/an.</div>
        <div className="sub">Mod strict. Sunt calcule, nu sfaturi financiare.</div></div>
      <div className="rules"><span className="lbl">Regulile tale</span><ol>
        <li>Întâi <b>fondul de urgență</b>, apoi investiții.</li>
        <li>Nucleul (VWCE) ≥ <b>{p.target}%</b>; banii noi merg întâi acolo.</li>
        <li><b>Fără acțiuni individuale</b>: nici noi, nici din cele pe care le ai.</li>
        <li>Satelit: maximum <b>{fm(RULES.satYear, 0)} €/an</b>, doar un ETF pe <b>o singură temă</b>, numai cu nucleul la țintă.</li>
        <li>Strângi <b>~{fm(RULES.depositBatch, 0)} €</b> și depui o dată (comisionul băncii e fix), la cel mult <b>{RULES.maxGap} de zile</b>; cumperi în aceeași zi, comandă de minimum <b>{RULES.minOrder} €</b>; maximum <b>{RULES.cap}%</b> în orice nu e nucleu.</li>
        <li>Ții minimum <b>un an</b>; nu vinzi din cauza prețului.</li>
      </ol></div>
    </div>

    <div className="card"><h2><span>Am bani de investit: unde îi pun?</span></h2>
      <p className="hint">Scrie suma depusă. Îți dau ordinele exacte (bucăți întregi), după regulile de mai sus. Ce nu trece de reguli merge în nucleu.</p>
      <Propunere D={D} pos={pos} S={S} P={P} setP={setP} />
    </div>

    <div className="card"><h2><span>Vrei totuși altceva? Verifică înainte să apeși „Cumpără”</span></h2>
      <p className="hint">Scrie ce vrei să cumperi. Dacă iese „NU”, nu cumperi.</p>
      <div className="ctl pre">
        <label>Ce cumperi<select value={sym} onChange={(e) => setSym(e.target.value)}>{syms.map((s) => <option key={s} value={s}>{s}{core.has(s) ? " (nucleu)" : ""}</option>)}<option value="__etf">ETF pe o temă, nou (armament, energie…)</option><option value="__stock">Acțiune nouă</option></select></label>
        {isNew && <label>Simbol<input value={newSym} onChange={(e) => setNew(e.target.value)} placeholder={sym === "__etf" ? "ex. DFNS" : "ex. MSFT"} /></label>}
        <label>Sumă<span className="inp"><input type="number" inputMode="decimal" min="0" step="50" value={amt} onChange={(e) => setAmt(+e.target.value)} /><i>€</i></span></label>
      </div>
      {T.verdict && <div className={"verdict " + T.verdict}>{T.verdict === "no" ? "NU cumpăra" : T.verdict === "warn" ? "Gândește-te de două ori" : "Da, respectă regulile"}<span>{target} · {fm(amt, 0)} €</span></div>}
      <ul className="ins" style={{ marginTop: 12 }}>{T.r.map(([l, t], i) => <li key={i}><i className={"gl " + (l === "no" ? "bad" : l)}>{ICON[l]}</i><span>{t}</span></li>)}</ul>
    </div>

    <div className="card"><h2><span>Ce ai greșit și ce faci de acum</span></h2>
      {!A.items.length ? <p className="hint">Nicio problemă găsită. Continuă la fel.</p> :
        <div className="audit">{A.items.map((x, i) => <Item key={i} x={x} />)}</div>}
      {A.past.length > 0 && <details className="fold"><summary>Lecții vechi, nu mai scad nota ({A.past.length})</summary>
        <div className="audit">{A.past.map((x, i) => <Item key={i} x={x} />)}</div></details>}
      {A.ok.length > 0 && <><h2 style={{ marginTop: 18 }}><span>Ce faci bine</span></h2>
        <ul className="ins">{A.ok.map((t, i) => <li key={i}><i className="gl ok">✓</i><span>{t}</span></li>)}</ul></>}
      <details className="fold"><summary>Ce e „nucleu” (atinge ca să schimbi)</summary>
        <div className="chips" style={{ marginTop: 10 }}>{syms.map((s) => <button key={s} className={"chip" + (core.has(s) ? " on" : "")} style={{ "--c": "var(--s1)" }} onClick={() => toggle(s)} aria-pressed={core.has(s)}><i />{s}</button>)}</div>
        <p className="hint" style={{ marginTop: 8 }}>Nucleu = ETF larg diversificat (de exemplu VWCE: ~3.700 de companii din toată lumea). Restul sunt acțiuni individuale.</p></details>
    </div>
  </>;
}
