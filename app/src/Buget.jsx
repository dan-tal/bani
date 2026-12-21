import React, { useEffect, useMemo, useState } from "react";
import { useSynced } from "./ui.jsx";
import { normalize, makeConv, monthTotals, startOf, prevKey, nextKey, thisMonth } from "./budget.js";

const fm = (n, d = 0) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ro-RO", { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (n, d = 0) => (n > 0 ? "+" : "") + fm(n, d);
const MN = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];
const ml = (k) => `${MN[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
const MS = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];
const mls = (k) => `${MS[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
const has = (x) => x !== "" && x != null && Number.isFinite(+x);
const SYM = { EUR: "€", MDL: "lei" };
const money = (v, c, d = 0) => (v == null ? "–" : `${fm(v, d)} ${SYM[c] || c}`);
const ls = (k, d) => { try { return JSON.parse(localStorage[k] || "null") ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch {} };

export default function Buget({ D, go }) {
  const [raw, saveRaw, failed] = useSynced("budget", "/api/budget", null);
  const B = useMemo(() => (raw ? normalize(raw) : null), [raw]);
  const save = (nb) => saveRaw({ ...nb, v: 2 });
  const [mk, setMk] = useState(thisMonth());

  // cursuri: EUR→MDL live + medii lunare pentru fiecare valută folosită (Yahoo, prin server)
  const [live, setLive] = useState(() => ls("rateLive", null));
  const [avg, setAvg] = useState(() => ({ MDL: ls("rateMonths", {}), ...ls("rateMonthsX", {}) }));
  useEffect(() => { fetch("/api/rate").then((r) => r.json()).then((x) => { if (x.mdl) { setLive(x.mdl); lsSet("rateLive", x.mdl); } }).catch(() => {}); }, []);
  const keys = useMemo(() => {
    if (!B) return [];
    const k = new Set([...(D?.monthly || []).map((m) => m.month), ...Object.keys(B.months), thisMonth()]);
    return [...k].sort();
  }, [B, D]);
  const used = useMemo(() => {
    if (!B) return [];
    const s = new Set(["MDL", B.view, ...B.accounts.map((a) => a.cur)]);
    for (const row of Object.values(B.months)) for (const v of Object.values(row)) v?.c && s.add(v.c);
    return [...s].filter((c) => c && c !== "EUR").sort();
  }, [B]);
  const first = keys[0];
  useEffect(() => {
    if (!first) return;
    for (const c of used) {
      fetch(`/api/rate-months?from=${first}-01${c === "MDL" ? "" : `&ccy=${c}`}`).then((r) => r.json()).then((x) => {
        if (x.error) return;
        setAvg((a) => { const n = { ...a, [c]: x }; lsSet("rateMonths", n.MDL || {}); const { MDL, ...rest } = n; lsSet("rateMonthsX", rest); return n; });
      }).catch(() => {});
    }
  }, [first, used.join()]);

  if (failed) return <div className="card">Nu am putut încărca bugetul de la server. Reîncarcă pagina.</div>;
  if (!B) return <div className="card">Se încarcă…</div>;

  const view = B.view === "MDL" ? "MDL" : "EUR";
  // câte unități din valuta `c` pentru 1 EUR, în luna `k`: MDL scris de mână > media lunii > ultimul curs cunoscut
  const rate = (c, k) => {
    if (c === "EUR") return 1;
    if (c === "MDL" && has(B.rates?.[k])) return +B.rates[k];
    const m = avg[c] || {};
    if (m[k]) return m[k];
    if (c === "MDL" && live) return live;
    const ks = Object.keys(m).sort(); return ks.length ? m[ks.at(-1)] : null;
  };
  const conv = makeConv(rate);
  const inv = (k) => { const d = (D?.monthly || []).find((m) => m.month === k)?.deposits || 0; return d ? conv(d, "EUR", k, view) : 0; };

  const row = B.months[mk] || {};
  // în lună apar conturile active + cele arhivate care au sold scris în luna respectivă
  const visible = B.accounts.filter((a) => !a.archived || has(row[a.id]?.e));
  const entryCur = (a) => row[a.id]?.c || a.cur;
  const setEnd = (a, val) => {
    const cur = row[a.id] || {};
    save({ ...B, months: { ...B.months, [mk]: { ...row, [a.id]: { ...cur, e: val, c: cur.c || a.cur } } } });
  };

  const T = monthTotals(B, mk, view, conv);
  const other = view === "EUR" ? "MDL" : "EUR", T2 = monthTotals(B, mk, other, conv);
  const investit = inv(mk);
  const hist = keys.map((k) => ({ k, ...monthTotals(B, k, view, conv), i: inv(k) })).filter((r) => r.eP != null || r.s != null || r.i).reverse();
  const S = SYM[view];

  return (<>
    <div className="card">
      <h2>
        <span className="mnav">
          <button className="ghost" onClick={() => setMk(prevKey(mk))} aria-label="Luna anterioară">‹</button>
          <span className="mname">{ml(mk)}</span>
          <button className="ghost" onClick={() => setMk(nextKey(mk))} aria-label="Luna următoare">›</button>
        </span>
        <span className="tabs">{["EUR", "MDL"].map((v) => <button key={v} className={view === v ? "on" : ""} onClick={() => save({ ...B, view: v })}>{v === "EUR" ? "€" : "lei"}</button>)}</span>
      </h2>
      <p className="hint">La sfârșitul lunii scrii pentru fiecare cont <b>cât a rămas</b>, în valuta lui. Începutul lunii îl iau singur din soldul lunii trecute, iar diferența îți arată cât a crescut sau a scăzut. Se salvează singur, și poți anula jos. Conturile le schimbi în <a className="lnk" onClick={() => go?.("ad")}>Administrare</a>.</p>

      <div className="kpis">
        <div className="kpi main"><span className="mu">Am la sfârșitul lunii</span><b>{T.e != null ? money(T.e, view) : T.eP != null ? money(T.eP, view) + "…" : "–"}</b>
          <span className="mu">{T.e != null ? money(T2.e, other) : T.lipsa.length ? `lipsește: ${T.lipsa.join(", ")}` : "nescris încă"}</span></div>
        <div className="kpi"><span className="mu">Față de sfârșitul lunii trecute</span><b className={T.d == null ? "" : T.d >= 0 ? "pos" : "neg"}>{T.d == null ? "–" : `${sg(T.d)} ${S}`}</b>
          <span className="mu">{T.s != null ? `la început: ${money(T.s, view)}` : "nu am luna trecută"}</span></div>
        <div className="kpi"><span className="mu">Pus în IBKR luna asta</span><b>{investit ? money(investit, view) : "–"}</b>
          <span className="mu">{T.d != null && investit ? `fără IBKR, conturile s-ar fi schimbat cu ${sg(T.d + investit)} ${S}` : "depuneri din extras"}</span></div>
      </div>
      {T.faraCurs.length > 0 && <p className="hint" style={{ marginTop: 8 }}>⚠️ Lipsește cursul pentru {T.faraCurs.join(", ")}; acele sume nu sunt în total.</p>}

      <div className="mrows">
        <div className="mrow head"><span>Cont</span><span>Cât a rămas</span><span>Schimbare</span></div>
        {visible.map((a) => {
          const v = row[a.id] || {}, c = entryCur(a), st = startOf(B, mk, a.id);
          const stC = st ? (st.c === c ? st.v : conv(st.v, st.c, mk, c)) : null;
          const d = stC != null && has(v.e) ? +v.e - stC : null;
          return <div className="mrow" key={a.id}>
            <span className="mname2"><b>{a.name}</b><span className="badge core">{c}</span>
              <small className="mu">{stC != null ? `la început ${fm(stC)} ${SYM[c] || c}` : "prima lună"}</small></span>
            <span className="inp"><input type="number" inputMode="decimal" enterKeyHint="next" value={v.e ?? ""} placeholder={stC != null ? fm(stC).replace(/\./g, "") : "0"} onChange={(e) => setEnd(a, e.target.value)} aria-label={`${a.name}: cât a rămas la sfârșitul lunii`} /><i>{SYM[c] || c}</i></span>
            <span className={d == null ? "mu" : d >= 0 ? "pos" : "neg"}>{d == null ? "–" : `${sg(d)} ${SYM[c] || c}`}</span>
          </div>;
        })}
        {!visible.length && <p className="hint">Nu ai conturi încă. Adaugă-le în <a className="lnk" onClick={() => go?.("ad")}>Administrare</a>.</p>}
        <div className="mrow tot"><span><b>Total</b></span><span>{T.e != null ? money(T.e, view) : "–"}</span><span className={T.d == null ? "mu" : T.d >= 0 ? "pos" : "neg"}>{T.d == null ? "–" : `${sg(T.d)} ${S}`}</span></div>
      </div>

      <div className="mfoot">
        <label className="mu">Curs € → lei în {mls(mk)}: <input type="number" inputMode="decimal" step="0.01" value={B.rates?.[mk] ?? ""} placeholder={(rate("MDL", mk) || 0).toFixed(2)} onChange={(e) => save({ ...B, rates: { ...B.rates, [mk]: e.target.value } })} style={{ width: 96 }} /></label>
        {used.filter((c) => c !== "MDL").map((c) => <span key={c} className="mu">1 € = {rate(c, mk) ? fm(rate(c, mk), 3) : "?"} {c}</span>)}
      </div>
    </div>

    <div className="card"><h2><span>Pe luni</span></h2>
      <p className="hint">Totaluri în {view === "EUR" ? "euro" : "lei"}, fiecare lună cu cursul ei. „Schimbare” = față de sfârșitul lunii dinainte. Atinge o lună ca s-o deschizi.</p>
      <div className="tw"><table className="nosticky"><thead><tr><th>Luna</th><th>Sold final</th><th>Schimbare</th><th className="hm">În IBKR</th></tr></thead>
        <tbody>{hist.map((r) => <tr key={r.k} className={"clk" + (r.k === mk ? " sel" : "")} onClick={() => { setMk(r.k); scrollTo(0, 0); }}>
          <td><b>{mls(r.k)}</b></td><td>{r.e != null ? fm(r.e) : r.incomplet ? <span className="mu">incomplet</span> : "–"}</td>
          <td className={r.d == null ? "" : r.d >= 0 ? "pos" : "neg"}>{r.d == null ? "–" : sg(r.d)}</td><td className="hm">{r.i ? fm(r.i) : "–"}</td></tr>)}</tbody></table></div>
    </div>
  </>);
}
