import React, { useMemo, useState } from "react";
import { useMedia, fm, sg, cl, mlabel, dlabel } from "./ui.jsx";

export default function Luni({ D, H }) {
  const phone = useMedia(), [mode, setMode] = useState("chg");
  // valoarea portofoliului la sfârșit de lună, pe poziții, cu prețurile de atunci
  const hist = useMemo(() => {
    if (!H || !Object.keys(H).length) return null;
    const syms = [...new Set(D.trades.map((t) => t.symbol))];
    const ends = D.monthly.map((m) => { const [y, mm] = m.month.split("-").map(Number), e = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); return e > D.endDate ? D.endDate : e; });
    const px = (s, d) => { let v = null; for (const [t, p] of H[s]?.prices || []) { if (t <= d) v = p; else break; } return v; };
    const rows = D.monthly.map((m, i) => {
      const d = ends[i], r = { ...m }; let tot = m.cash;
      for (const s of syms) {
        const tr = D.trades.filter((t) => t.symbol === s && t.date <= d), q = tr.reduce((a, t) => a + t.qty, 0);
        r[s] = q > 1e-9 ? q * (px(s, d) ?? 0) : 0; tot += r[s];
        r["pl_" + s] = r[s] + tr.reduce((x, t) => x + t.net, 0); // profit cumulat = valoare + fluxuri nete (comisioane incluse)
      }
      return { ...r, total: tot, profit: tot - m.cumDeposits, pct: m.cumDeposits ? ((tot - m.cumDeposits) / m.cumDeposits) * 100 : 0 };
    });
    rows.forEach((r, i) => { r.gain = r.profit - (i ? rows[i - 1].profit : 0); syms.forEach((s) => { r["chg_" + s] = r["pl_" + s] - (i ? rows[i - 1]["pl_" + s] : 0); }); });
    return { rows, syms: syms.filter((s) => rows.some((r) => Math.abs(r["pl_" + s]) > 0.5)) };
  }, [D, H]);

  if (!hist) return <div className="card">Nu am istoricul de prețuri (Yahoo Finance nu a răspuns la ultimul calcul). Apasă „Actualizează la zi”.</div>;
  const rows = [...hist.rows].reverse(), last = hist.rows.at(-1);
  const good = hist.rows.filter((r) => r.gain > 0).length;

  return <>
    <div className="card"><h2><span>Pe luni</span></h2>
      <p className="hint">Valoarea la sfârșitul fiecărei luni, cu prețurile de atunci. <b>Câștig în lună</b> = cât a adus piața, fără depuneri. Ultima lună = data extrasului ({dlabel(D.endDate)}).</p>
      <div className="mini" style={{ marginBottom: 14 }}>
        <div><span className="lbl">Luni pe plus</span><b>{good} din {hist.rows.length}</b></div>
        <div><span className="lbl">Cea mai bună</span><b className="pos">{sg(Math.max(...hist.rows.map((r) => r.gain)), 0)} €</b></div>
        <div><span className="lbl">Cea mai slabă</span><b className={cl(Math.min(...hist.rows.map((r) => r.gain)))}>{sg(Math.min(...hist.rows.map((r) => r.gain)), 0)} €</b></div>
      </div>
      {phone ? <div className="list">{rows.map((r) => <div className="pc" key={r.month} style={{ cursor: "default" }}>
        <div className="r1"><b>{mlabel(r.month)}</b><b>{fm(r.total, 0)} €</b></div>
        <div className="r2"><span>{r.deposits ? `depus ${fm(r.deposits, 0)} €` : "fără depunere"}</span><span className={cl(r.gain)}>în lună {sg(r.gain, 0)} €</span></div>
        <div className="r2"><span>total depus {fm(r.cumDeposits, 0)} €</span><span className={cl(r.profit)}>{sg(r.profit, 0)} € · {sg(r.pct, 1)}%</span></div></div>)}</div> :
        <div className="tw nosticky"><table><thead><tr><th>Luna</th><th>Depus în lună</th><th>Câștig în lună</th><th>Valoare</th><th>Total depus</th><th>Profit total</th><th>%</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.month}><td><b>{mlabel(r.month)}</b></td><td>{r.deposits ? fm(r.deposits, 0) : "–"}</td><td className={cl(r.gain)}>{sg(r.gain, 0)}</td>
            <td><b>{fm(r.total, 0)}</b></td><td>{fm(r.cumDeposits, 0)}</td><td className={cl(r.profit)}>{sg(r.profit, 0)}</td><td className={cl(r.profit)}>{sg(r.pct, 1)}%</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td>{fm(D.deposits, 0)}</td><td className={cl(last.profit)}>{sg(last.profit, 0)}</td><td>{fm(last.total, 0)}</td><td /><td className={cl(last.profit)}>{sg(last.profit, 0)}</td><td className={cl(last.profit)}>{sg(last.pct, 1)}%</td></tr></tfoot></table></div>}

      <details className="fold"><summary>Pe fiecare poziție</summary>
        <span className="tabs seg" style={{ marginTop: 10, display: "inline-flex" }}>{[["chg", "În lună"], ["pl", "Cumulat"]].map(([k, t]) => <button key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{t}</button>)}</span>
        <p className="hint" style={{ marginTop: 8 }}>{mode === "chg" ? "Plus/minus din mișcarea prețului în lună." : "Plus/minus de la prima cumpărare, inclusiv partea vândută."} Fără dividende, în €.</p>
        <div className="tw"><table><thead><tr><th>Poziție</th>{hist.rows.map((r) => <th key={r.month}>{mlabel(r.month)}</th>)}</tr></thead>
          <tbody>{hist.syms.map((s) => <tr key={s}><td><b>{s}</b></td>{hist.rows.map((r) => { const v = r[(mode === "chg" ? "chg_" : "pl_") + s], z = Math.abs(v) < 0.5;
            return <td key={r.month} className={z ? "mu" : cl(v)}>{z ? "–" : sg(v, 0)}</td>; })}</tr>)}</tbody></table></div>
      </details></div>
  </>;
}
