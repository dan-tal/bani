import React from "react";
import { useMedia, fm, sg, cl, qty, ani } from "./ui.jsx";
import { CAP, planDefaults } from "./plan.js";
import Propunere from "./Propunere.jsx";

export default function Prezentare({ D, pos, S, P, setP, go, liveTxt, stale }) {
  const phone = useMedia(), p = planDefaults(D, P), core = new Set(p.core);
  const rows = [...pos.map((x) => ({ ...x, w: (x.value / S.equity) * 100, core: core.has(x.symbol) })).sort((a, b) => b.value - a.value),
    ...(D.cash > 0.5 ? [{ symbol: "Cash", value: D.cash, w: (D.cash / S.equity) * 100, cash: true }] : [])];
  const maxW = Math.max(...rows.map((r) => r.w), 1);
  const Bar = ({ r }) => <span className="wbar"><i style={{ width: `${(r.w / maxW) * 100}%` }} className={r.core ? "core" : r.w > CAP && !r.cash ? "over" : ""} /></span>;

  return <>
    <div className="card hero">
      <div><div className="lbl">Cât am acum</div>
        <div className="big">{fm(S.equity)} €</div>
        <span className={"pill " + cl(S.profit)}>{sg(S.profit)} € · {sg(S.pct, 1)}%</span>
        <div className="sub">față de <b>{fm(D.deposits, 0)} €</b> depuși{S.xirr != null && <> · pe an (XIRR) <b className={cl(S.xirr)}>{sg(S.xirr * 100, 1)}%</b></>}</div>
        <div className="sub" style={{ marginTop: 4 }}>din care: poziții deschise <b className={cl(S.unr)}>{sg(S.unr, 0)} €</b> · vânzări <b className={cl(S.real)}>{sg(S.real, 0)} €</b> · dividende <b className={cl(S.div)}>{sg(S.div, 0)} €</b></div>
        {liveTxt && <div className="sub" style={{ marginTop: 4, fontSize: 12 }}>{liveTxt}</div>}</div>
      <div className="next">
        <Propunere D={D} pos={pos} S={S} P={P} setP={setP} go={go} compact />
      </div>
    </div>
    {stale > 0 && <div className="note">⚠️ <span>{stale} din {pos.length} poziții au ultimul preț din extras, nu cel de azi (Yahoo nu a răspuns).</span></div>}

    <div className="card"><h2><span>Poziții</span><button className="ghost" onClick={() => go("tr")}>Toate tranzacțiile →</button></h2>
      <p className="hint">Albastru = nucleu (ETF), roșu = peste {CAP}% într-o singură acțiune. Atinge o poziție pentru tranzacțiile ei.</p>
      {phone ? <div className="list">{rows.map((r) => <div key={r.symbol} className="pc" onClick={() => !r.cash && go("tr", r.symbol)}>
        <div className="r1"><b>{r.symbol}{r.core && <span className="badge core">nucleu</span>}</b><b>{fm(r.value, 0)} €</b></div>
        <div className="r2"><Bar r={r} /><span>{fm(r.w, 1)}%</span></div>
        {!r.cash && <div className="r2"><span>{qty(r.qty)} buc. · cost {fm(r.cost, 0)} €</span><span className={cl(r.pl)}>{sg(r.pl, 0)} € · {sg(r.plPct, 1)}%</span></div>}</div>)}</div> :
        <div className="tw nosticky"><table><thead><tr><th>Simbol</th><th>Bucăți</th><th>Cost</th><th>Valoare</th><th>Profit</th><th>%</th><th style={{ width: "28%" }}>Pondere</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.symbol} className={r.cash ? "" : "clk"} onClick={() => !r.cash && go("tr", r.symbol)}>
            <td><b>{r.symbol}</b>{r.core && <span className="badge core">nucleu</span>}</td>
            <td>{r.cash ? "–" : qty(r.qty)}</td><td>{r.cash ? "–" : fm(r.cost, 0)}</td><td><b>{fm(r.value, 0)}</b></td>
            <td className={r.cash ? "" : cl(r.pl)}>{r.cash ? "–" : sg(r.pl, 0)}</td><td className={r.cash ? "" : cl(r.pl)}>{r.cash ? "–" : sg(r.plPct, 1) + "%"}</td>
            <td><span className="wcell"><Bar r={r} /><span>{fm(r.w, 1)}%</span></span></td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td /><td>{fm(S.posCost, 0)}</td><td>{fm(S.equity, 0)}</td><td className={cl(S.unr)}>{sg(S.unr, 0)}</td><td className={cl(S.unr)}>{sg((S.unr / S.posCost) * 100, 1)}%</td><td /></tr></tfoot></table></div>}
    </div>
  </>;
}
