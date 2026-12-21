import React from "react";
import { fm } from "./ui.jsx";
import { planDefaults } from "./plan.js";
import { allocate } from "./control.js";

// „Am X € — unde îi pun?”: ordinele exacte, cu bucăți întregi, după regulile din Control
export default function Propunere({ D, pos, S, P, setP, compact, go }) {
  const p = planDefaults(D, P), core = new Set(p.core), amount = P?.invest ?? p.monthly;
  const A = allocate(D, pos, S, core, p, amount);
  const setAmt = (v) => setP({ ...P, invest: v });
  return <div className={compact ? "prop compact" : "prop"}>
    <label className="amt"><span className="lbl">Am de investit</span>
      <span className="inp"><input type="number" inputMode="decimal" min="0" step="100" value={amount} onChange={(e) => setAmt(e.target.value === "" ? 0 : +e.target.value)} /><i>€</i></span></label>
    {!A.emergency && <div className="emnote"><b>Întâi fondul de urgență.</b> Dacă nu ai 3–6 luni de cheltuieli puse deoparte în bancă, banii ăștia merg acolo, nu în IBKR. {compact ? <a onClick={() => go("ct")} role="button">Am fond →</a> : "Dacă îl ai, bifează mai sus."}</div>}
    {A.cash > 1 && <div className="mu small">+ {fm(A.cash, 0)} € cash deja în cont = <b>{fm(A.budget, 0)} €</b> de pus</div>}
    <div className="orders">
      {A.picks.length ? A.picks.map((o) => <div key={o.s} className={"order" + (o.core ? " core" : "")}>
        <span className="q">{o.n} ×</span><b>{o.s}</b><span className="mu">{o.core ? "nucleu" : "acțiune"} · {fm(o.price, 2)} €</span><b className="sum">{fm(o.cost, 0)} €</b></div>)
        : <div className="mu">Suma e prea mică pentru o bucată întreagă. Strânge până luna viitoare.</div>}
      {A.left > 1 && <div className="order rest"><span className="q" /><span>Rămân în cont</span><span className="mu">pentru luna viitoare</span><b className="sum">{fm(A.left, 0)} €</b></div>}
    </div>
    <div className="mu small">Comisioane ~{fm(A.fees, 2)} € · nucleul trece de la {fm(A.coreNow, 0)}% la <b>{fm(A.coreAfter, 0)}%</b> (țintă {p.target}%){A.stockShare > 0 ? ` · ${fm(A.stockShare, 0)}% în acțiuni` : ""}.</div>
    {!compact && A.no.length > 0 && <div className="nobuy"><span className="lbl">Nu cumpăra acum</span>
      {A.coreNow < p.target && <div className="mu small">Nucleul e {fm(A.coreNow, 0)}%, sub ținta de {p.target}%: până ajunge acolo, toți banii merg în nucleu, nicio acțiune individuală.</div>}
      <ul className="ins">{A.no.map((x) => <li key={x.s}><i className="gl bad">✕</i><span><b>{x.s}</b>: {x.why}.</span></li>)}</ul></div>}
    {compact && A.no.length > 0 && <div className="mu small">Nu cumpăra acum: {A.no.map((x) => x.s).join(", ")}. <a onClick={() => go("ct")} role="button">De ce →</a></div>}
  </div>;
}
