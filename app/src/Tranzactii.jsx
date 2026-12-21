import React, { useMemo, useState } from "react";
import { useMedia, dlabel, fm, sg, cl, qty } from "./ui.jsx";

export default function Tranzactii({ D, sel, go }) {
  const phone = useMedia(), [q, setQ] = useState("");
  const rows = useMemo(() => D.trades.filter((t) => (!sel || t.symbol === sel) && (!q || (t.symbol + t.type + t.date).toLowerCase().includes(q.toLowerCase()))), [D, sel, q]);
  const tip = (t) => (t.type === "Buy" ? "Cumpărare" : "Vânzare");
  return <div className="card"><h2><span>Tranzacții</span> {sel && <button className="ghost" onClick={() => go("tr")}>{sel} ✕</button>}
    <input type="search" placeholder="Caută…" value={q} onChange={(e) => setQ(e.target.value)} className="search" /></h2>
    {!rows.length ? <div className="hint">Nicio tranzacție.</div> : phone ? <div className="list">
      {rows.map((t, i) => <div key={i} className="pc">
        <div className="r1"><b>{t.symbol} <span className={"badge " + (t.type === "Buy" ? "buy" : "sell")}>{tip(t)}</span></b><b className={cl(t.net)}>{sg(t.net)} €</b></div>
        <div className="r2"><span>{dlabel(t.date)}</span><span>{qty(Math.abs(t.qty))} × {fm(t.price)} {t.ccy}</span></div></div>)}
    </div> :
      <div className="tw"><table><thead><tr><th>Data</th><th>Tip</th><th>Simbol</th><th>Cant.</th><th>Preț</th><th>Comision</th><th>Net €</th></tr></thead>
        <tbody>{rows.map((t, i) => <tr key={i}><td>{t.date}</td><td>{tip(t)}</td><td><b>{t.symbol}</b></td><td>{qty(Math.abs(t.qty))}</td><td>{fm(t.price)} {t.ccy}</td><td>{fm(t.fee)}</td><td className={cl(t.net)}>{sg(t.net)}</td></tr>)}</tbody></table></div>}
  </div>;
}
