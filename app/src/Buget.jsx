import React, { useEffect, useRef, useState } from "react";
import { useMedia, useSynced } from "./ui.jsx";

const fm = (n, d = 0) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ro-RO", { minimumFractionDigits: d, maximumFractionDigits: d });
const MN = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];
const ml = (k) => `${MN[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
const prevKey = (k) => { let [y, m] = k.split("-").map(Number); if (--m < 1) { m = 12; y--; } return `${y}-${String(m).padStart(2, "0")}`; };
const num = (v) => (v === "" || v == null ? 0 : +v);

export default function Buget({ D }) {
  const phone = useMedia();
  // ultima variantă cunoscută se ține local: pagina apare instant, apoi se ia de pe server
  const ls = (k, d) => { try { return JSON.parse(localStorage[k] || "null") ?? d; } catch { return d; } }, keep = (k, set) => (v) => { set(v); try { localStorage[k] = JSON.stringify(v); } catch {} };
  const [Bv, save, failed] = useSynced("budget", "/api/budget", null), B = failed ? false : Bv;
  const [live, setLive0] = useState(() => ls("rateLive", null)), [avg, setAvg0] = useState(() => ls("rateMonths", {}));
  const setLive = keep("rateLive", setLive0), setAvg = keep("rateMonths", setAvg0);
  useEffect(() => { fetch("/api/rate").then((r) => r.json()).then((x) => x.mdl && setLive(x.mdl)).catch(() => {}); }, []);
  const first = B && [...D.monthly.map((m) => m.month), ...Object.keys(B.months)].sort()[0];
  useEffect(() => { if (first) fetch(`/api/rate-months?from=${first}-01`).then((r) => r.json()).then((x) => !x.error && setAvg(x)).catch(() => {}); }, [first]);
  if (B === false) return <div className="card">Nu am putut încărca bugetul de la server. Reîncarcă pagina.</div>;
  if (!B) return <div className="card">Se încarcă…</div>;

  const set = (mk, acc, f, v) => save({ ...B, months: { ...B.months, [mk]: { ...B.months[mk], [acc]: { ...B.months[mk]?.[acc], [f]: v } } } });
  const keys = [...new Set([...D.monthly.map((m) => m.month), ...Object.keys(B.months)])].sort();
  // moneda fiecărui cont; totalurile se calculează în EUR sau MDL, după alegere
  const cur = (c) => B.cur?.[c] || "EUR", view = B.view || "EUR", sym = view === "MDL" ? "MDL" : "€";
  // curs EUR→MDL al lunii: introdus manual, altfel media lunii (Yahoo), altfel cel live
  const rateOf = (mk) => +B.rates?.[mk] || avg[mk] || live || 20;
  const conv = (v, c, mk) => (cur(c) === "MDL" ? v / rateOf(mk) : v) * (view === "MDL" ? rateOf(mk) : 1);
  const inv = Object.fromEntries(D.monthly.map((m) => [m.month, m.deposits * (view === "MDL" ? rateOf(m.month) : 1)]));
  const tot = (mk, f) => B.accounts.reduce((a, c) => a + conv(num(B.months[mk]?.[c]?.[f]), c, mk), 0);
  const rows = keys.map((k) => { const s = tot(k, "s"), e = tot(k, "e"), i = inv[k] || 0; return { k, s, e, i, spent: s - e }; });
  const filled = rows.filter((r) => r.s || r.e);
  const T = filled.reduce((a, r) => ({ s: a.s + r.s, e: a.e + r.e, i: a.i + r.i }), { s: 0, e: 0, i: 0 });
  const pc = (a, b) => (b > 0 ? fm((a / b) * 100) + "%" : "–");

  const addAcc = () => { const n = prompt("Numele contului (ex. Card 3):"); if (n && !B.accounts.includes(n)) save({ ...B, accounts: [...B.accounts, n] }); };
  const delAcc = (c) => confirm(`Ștergi contul „${c}" și valorile lui?`) && save({ ...B, accounts: B.accounts.filter((x) => x !== c), months: Object.fromEntries(Object.entries(B.months).map(([m, v]) => [m, Object.fromEntries(Object.entries(v).filter(([a]) => a !== c))])) });
  const renAcc = (c) => { const n = prompt("Nume nou:", c); if (!n || n === c || B.accounts.includes(n)) return;
    save({ ...B, cur: Object.fromEntries(Object.entries(B.cur || {}).map(([a, v]) => [a === c ? n : a, v])), accounts: B.accounts.map((x) => (x === c ? n : x)), months: Object.fromEntries(Object.entries(B.months).map(([m, v]) => [m, Object.fromEntries(Object.entries(v).map(([a, x]) => [a === c ? n : a, x]))])) }); };
  const In = (mk, c, f) => <input type="number" inputMode="decimal" value={B.months[mk]?.[c]?.[f] ?? ""} onChange={(e) => set(mk, c, f, e.target.value)} style={{ width: phone ? "100%" : 82 }} />;

  return (<>
    <div className="card"><h2><span>Buget lunar</span> <span><button className="ghost" onClick={addAcc}>+ Cont</button> <button className="ghost" onClick={() => save({ ...B, months: { ...B.months, [prevKey(keys[0])]: {} } })}>+ Lună anterioară</button></span></h2>
      <span className="tabs" style={{ marginBottom: 10, display: "inline-flex" }}>{["EUR", "MDL"].map((v) => <button key={v} className={view === v ? "on" : ""} onClick={() => save({ ...B, view: v })}>Totaluri în {v}</button>)}</span>
      <p className="hint">Pe fiecare lună și cont: <b>Început</b> (cât ai avut, venituri incluse) și <b>Sfârșit</b> (cât a rămas). Se salvează automat pe server. Cursul EUR/MDL e media lunii (Yahoo), îl poți suprascrie. <b>Investit</b> = depunerile în IBKR din lună.</p>
      <div className="kpis">{[["Venit (început)", fm(T.s) + " " + sym], ["Rămas la sfârșit (economie)", fm(T.e) + " " + sym], ["Investit în IBKR", fm(T.i) + " " + sym], ["Rămas din venit", pc(T.e, T.s)], ["Investit din rămas", pc(T.i, T.e)]].map(([k, v]) =>
        <div className="mini" key={k} style={{ display: "block" }}><div><span className="lbl">{k}</span><b>{v}</b></div></div>)}</div>
      {phone && <div className="accs" style={{ marginTop: 12 }}>{B.accounts.map((c) => <span className="acc" key={c}><span onClick={() => renAcc(c)}>{c}</span>
        <select value={cur(c)} onChange={(e) => save({ ...B, cur: { ...B.cur, [c]: e.target.value } })}><option>EUR</option><option>MDL</option></select>
        <button onClick={() => delAcc(c)} aria-label={"Șterge " + c}>×</button></span>)}</div>}
      {phone ? <div className="list" style={{ marginTop: 6 }}>{[...rows].reverse().map((r) => <div className="pc" key={r.k} style={{ cursor: "default" }}>
        <div className="r1"><b>{ml(r.k)}</b><span className="r3" style={{ margin: 0 }}>curs <input type="number" step="0.01" value={B.rates?.[r.k] ?? ""} placeholder={(avg[r.k] || live || 0).toFixed(2)} onChange={(e) => save({ ...B, rates: { ...B.rates, [r.k]: e.target.value } })} style={{ width: 80 }} /></span></div>
        <div className="bgrid"><span /><span className="lbl" style={{ textAlign: "right" }}>Început</span><span className="lbl" style={{ textAlign: "right" }}>Sfârșit</span>
          {B.accounts.flatMap((c) => [<span key={c}>{c}</span>, <span key={c + "s"}>{In(r.k, c, "s")}</span>, <span key={c + "e"}>{In(r.k, c, "e")}</span>])}</div>
        {(r.s || r.e) && <div className="r2" style={{ marginTop: 4 }}><span>Rămas <b>{fm(r.e)}</b> din {fm(r.s)} ({pc(r.e, r.s)})</span></div>}
        {r.i > 0 && <div className="r2"><span>Investit <b>{fm(r.i)}</b>{r.e > 0 && <> ({pc(r.i, r.e)} din rămas)</>}</span></div>}</div>)}</div> :
      <div className="tw" style={{ marginTop: 14 }}><table className="nosticky">
        <thead><tr><th rowSpan={2}>Luna</th>{B.accounts.map((c) => <th key={c} colSpan={2} style={{ textAlign: "center" }}><span onClick={() => renAcc(c)}>{c}</span> <span onClick={() => delAcc(c)} style={{ opacity: .5 }}>×</span>
            <select value={cur(c)} onChange={(e) => save({ ...B, cur: { ...B.cur, [c]: e.target.value } })} style={{ marginLeft: 6, background: "var(--card2)", color: "var(--tx)", border: "1px solid var(--bd)", borderRadius: 6, fontSize: 11 }}><option>EUR</option><option>MDL</option></select></th>)}
          <th rowSpan={2}>Curs<br />€→MDL</th><th colSpan={5} style={{ textAlign: "center" }}>Total ({view})</th></tr>
          <tr>{B.accounts.flatMap((c) => [<th key={c + "s"}>Început</th>, <th key={c + "e"}>Sfârșit</th>])}<th>Început</th><th>Rămas</th><th>%</th><th>Investit</th><th>% din rămas</th></tr></thead>
        <tbody>{[...rows].reverse().map((r) => <tr key={r.k}><td><b>{ml(r.k)}</b></td>
          {B.accounts.flatMap((c) => [<td key={c + "s"}>{In(r.k, c, "s")}</td>, <td key={c + "e"}>{In(r.k, c, "e")}</td>])}
          <td><input type="number" step="0.01" value={B.rates?.[r.k] ?? ""} placeholder={(avg[r.k] || live || 0).toFixed(2)} onChange={(e) => save({ ...B, rates: { ...B.rates, [r.k]: e.target.value } })} style={{ width: 70 }} /></td><td>{r.s ? fm(r.s) : "–"}</td><td><b>{r.s || r.e ? fm(r.e) : "–"}</b></td><td>{pc(r.e, r.s)}</td><td>{r.i ? fm(r.i) : "–"}</td><td>{pc(r.i, r.e)}</td></tr>)}</tbody></table></div>}</div></>);
}
