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
  const [open, setOpen] = useState({}); // câmpurile opționale deschise: { 'id:s': true, 'id:a': true }
  const tog = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));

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
  const setField = (a, f, val) => {
    const cur = row[a.id] || {}, next = { ...cur, [f]: val, c: cur.c || a.cur };
    if (val === "" || val == null) delete next[f];
    save({ ...B, months: { ...B.months, [mk]: { ...row, [a.id]: next } } });
  };

  const T = monthTotals(B, mk, view, conv);
  const other = view === "EUR" ? "MDL" : "EUR", T2 = monthTotals(B, mk, other, conv);
  const investit = inv(mk);
  const hist = keys.map((k) => ({ k, ...monthTotals(B, k, view, conv), i: inv(k) })).filter((r) => r.eP != null || r.s != null || r.k === mk).reverse();
  const S = SYM[view];
  const num = (v) => fm(v).replace(/\./g, "");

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
      <p className="hint">La sfârșitul lunii scrii pentru fiecare cont <b>cât a rămas</b> (la o datorie: cât mai ai de dat, fără minus; se scade din total). Începutul îl iau din luna trecută (îl poți corecta), iar dacă ai primit bani în lună (salariu, cadou) îi scrii la „am primit bani”. Cheltuit = început + primit − rămas. Mutările între conturile tale nu le scrie, se anulează singure în total.</p>

      <div className="kpis">
        <div className="kpi main"><span className="mu">Am la sfârșitul lunii</span><b>{T.e != null ? money(T.e, view) : "–"}</b>
          <span className="mu">{T.e != null ? money(T2.e, other) : T.lipsa.length ? `lipsește: ${T.lipsa.join(", ")}` : "nescris încă"}</span></div>
        <div className="kpi"><span className="mu">Cheltuit în lună</span><b className={T.out != null && T.out < 0 ? "pos" : ""}>{T.out == null ? "–" : money(T.out - investit, view)}</b>
          <span className="mu">{T.out == null ? (T.s != null ? `la început: ${money(T.s, view)}` : "nu am începutul lunii") : investit ? `fără cei ${money(investit, view)} puși în IBKR` : `început ${money(T.s, view)}${T.a ? ` + primit ${money(T.a, view)}` : ""}`}</span></div>
        <div className="kpi"><span className="mu">Primit în lună</span><b>{T.a ? money(T.a, view) : "–"}</b>
          <span className="mu">{investit ? `pus în IBKR: ${money(investit, view)}` : "salariu, cadouri"}</span></div>
      </div>
      {T.out != null && T.out < 0 && <p className="hint" style={{ marginTop: 8 }}>Ai mai mult decât la început plus ce ai primit. Probabil ai primit bani pe care nu i-ai scris la „am primit bani”.</p>}
      {T.faraCurs.length > 0 && <p className="hint" style={{ marginTop: 8 }}>⚠️ Lipsește cursul pentru {T.faraCurs.join(", ")}; acele sume nu sunt în total.</p>}

      <div className="mrows">
        <div className="mrow head"><span>Cont</span><span>Cât a rămas</span><span>Cheltuit</span></div>
        {visible.map((a) => {
          const v = row[a.id] || {}, c = entryCur(a), sym = SYM[c] || c, st = startOf(B, mk, a.id);
          const stC = st ? (st.c === c ? st.v : conv(st.v, st.c, mk, c)) : null;
          const debt = !!a.debt, add = has(v.a) && !debt ? +v.a : 0;
          const startAbs = stC != null ? Math.abs(stC) : null, endAbs = has(v.e) ? Math.abs(+v.e) : null;
          // la datorie: cât s-a schimbat datoria (în minus = ai returnat); la bani: cheltuit = început + primit − rămas
          const out = startAbs != null && endAbs != null ? (debt ? endAbs - startAbs : stC + add - +v.e) : null;
          const showS = open[a.id + ":s"] || (st?.manual && st.prev), showA = !debt && (open[a.id + ":a"] || has(v.a));
          return <div className="mrow" key={a.id}>
            <span className="mname2"><b>{a.name}</b><span className="badge core">{c}</span>{debt && <span className="badge sell">datorie</span>}
              <small className="mu">{startAbs != null ? `${debt ? "datorai la început" : "la început"} ${fm(startAbs)} ${sym}` : "prima lună"}{st?.manual && st.prev ? " (corectat)" : ""}
                {" · "}<a className="lnk" onClick={() => tog(a.id + ":s")}>{showS ? "gata" : "corectează"}</a>
                {!showA && !debt && <>{" · "}<a className="lnk" onClick={() => tog(a.id + ":a")}>am primit bani</a></>}</small></span>
            <span className="inp"><input type="number" inputMode="decimal" value={v.e ?? ""} placeholder={startAbs != null ? num(debt ? startAbs : stC + add) : "0"} onChange={(e) => setField(a, "e", e.target.value)} aria-label={`${a.name}: ${debt ? "cât mai ai de dat" : "cât a rămas"} la sfârșitul lunii`} /><i>{sym}</i></span>
            <span className={out == null ? "mu" : debt ? (out <= 0 ? "pos" : "neg") : out < 0 ? "pos" : ""}>{out == null ? "–" : debt ? (out === 0 ? "neschimbată" : out < 0 ? `returnat ${fm(-out)} ${sym}` : `+${fm(out)} ${sym} datorie`) : out < 0 ? `+${fm(-out)} ${sym}` : `${fm(out)} ${sym}`}</span>
            {(showS || showA) && <div className="mextra">
              {showS && <label>Început de lună<span className="inp"><input type="number" inputMode="decimal" value={v.s ?? ""} placeholder={st?.prev ? num(st.prev.v) : stC != null && !st?.manual ? num(stC) : "0"} onChange={(e) => setField(a, "s", e.target.value)} /><i>{sym}</i></span>
                {st?.manual && st.prev ? <a className="lnk" onClick={() => setField(a, "s", "")}>ia din luna trecută ({fm(st.prev.v)})</a> : <span className="mu">gol = sfârșitul lunii trecute</span>}</label>}
              {showA && <label>Am primit în lună<span className="inp"><input type="number" inputMode="decimal" value={v.a ?? ""} placeholder="0" onChange={(e) => setField(a, "a", e.target.value)} /><i>{sym}</i></span>
                <span className="mu">salariu, cadouri; nu mutări între conturile tale</span></label>}
            </div>}
          </div>;
        })}
        {!visible.length && <p className="hint">Nu ai conturi încă. Adaugă-le în <a className="lnk" onClick={() => go?.("ad")}>Administrare</a>.</p>}
        <div className="mrow tot"><span><b>Total</b></span><span>{T.e != null ? money(T.e, view) : "–"}</span><span>{T.out == null ? "–" : money(T.out, view)}</span></div>
      </div>

      <div className="mfoot">
        <label className="mu">Curs € → lei în {mls(mk)}: <input type="number" inputMode="decimal" step="0.01" value={B.rates?.[mk] ?? ""} placeholder={(rate("MDL", mk) || 0).toFixed(2)} onChange={(e) => save({ ...B, rates: { ...B.rates, [mk]: e.target.value } })} style={{ width: 96 }} /></label>
        {used.filter((c) => c !== "MDL").map((c) => <span key={c} className="mu">1 € = {rate(c, mk) ? fm(rate(c, mk), 3) : "?"} {c}</span>)}
        <span className="mu">Conturile le schimbi în <a className="lnk" onClick={() => go?.("ad")}>Administrare</a>.</span>
      </div>
    </div>

    <div className="card"><h2><span>Pe luni</span></h2>
      <p className="hint">Totaluri în {view === "EUR" ? "euro" : "lei"}, fiecare lună cu cursul ei. „Cheltuit” include banii puși în IBKR. Atinge o lună ca s-o deschizi.</p>
      <div className="tw"><table className="nosticky"><thead><tr><th>Luna</th><th>Rămas</th><th>Primit</th><th>Cheltuit</th><th>În IBKR</th></tr></thead>
        <tbody>{hist.map((r) => <tr key={r.k} className={"clk" + (r.k === mk ? " sel" : "")} onClick={() => { setMk(r.k); scrollTo(0, 0); }}>
          <td><b>{mls(r.k)}</b></td><td>{r.e != null ? fm(r.e) : r.incomplet ? <span className="mu">incomplet</span> : "–"}</td>
          <td>{r.a ? fm(r.a) : "–"}</td><td>{r.out != null ? fm(r.out) : "–"}</td><td>{r.i ? fm(r.i) : "–"}</td></tr>)}</tbody></table></div>
    </div>
  </>);
}
