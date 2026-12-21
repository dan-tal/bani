import React, { useEffect, useMemo, useState } from "react";
import { useSynced } from "./ui.jsx";
import { VALUTE, normalize, newId, makeConv, monthTotals, prevKey, nextKey, thisMonth } from "./budget.js";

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

export default function Buget({ D }) {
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

  const accById = Object.fromEntries(B.accounts.map((a) => [a.id, a]));
  const row = B.months[mk] || {};
  // în lună apar conturile active + cele arhivate care au valori în luna respectivă
  const visible = B.accounts.filter((a) => !a.archived || row[a.id]);
  const entryCur = (a) => row[a.id]?.c || a.cur;

  const setEntry = (id, patch) => {
    const cur = B.months[mk]?.[id] || {};
    const next = { ...cur, ...patch, c: patch.c || cur.c || accById[id].cur };
    save({ ...B, months: { ...B.months, [mk]: { ...B.months[mk], [id]: next } } });
  };
  // început de lună = sfârșitul lunii trecute (doar unde e gol)
  const prev = B.months[prevKey(mk)] || {};
  const canCopy = visible.some((a) => has(prev[a.id]?.e) && !has(row[a.id]?.s));
  const copyPrev = () => {
    const m = { ...row };
    for (const a of visible) if (has(prev[a.id]?.e) && !has(m[a.id]?.s)) m[a.id] = { ...m[a.id], s: prev[a.id].e, c: m[a.id]?.c || prev[a.id].c || a.cur };
    save({ ...B, months: { ...B.months, [mk]: m } });
  };

  const T = monthTotals(B, mk, view, conv);
  const other = view === "EUR" ? "MDL" : "EUR", T2 = monthTotals(B, mk, other, conv);
  const investit = inv(mk);
  const dif = T.s != null && T.e != null ? T.e - T.s : null;

  const hist = keys.map((k) => { const t = monthTotals(B, k, view, conv); return { k, ...t, i: inv(k), d: t.s != null && t.e != null ? t.e - t.s : null }; }).reverse();

  return (<>
    <div className="card">
      <h2>
        <span className="mnav">
          <button className="ghost" onClick={() => setMk(prevKey(mk))} aria-label="Luna anterioară">‹</button>
          <span className="mname">{ml(mk)}</span>
          <button className="ghost" onClick={() => setMk(nextKey(mk))} aria-label="Luna următoare">›</button>
        </span>
        <span className="tabs">{["EUR", "MDL"].map((v) => <button key={v} className={view === v ? "on" : ""} onClick={() => save({ ...B, view: v })}>Totaluri în {v === "EUR" ? "€" : "lei"}</button>)}</span>
      </h2>
      <p className="hint">Scrie pentru fiecare cont cât ai avut la <b>începutul lunii</b> (venitul inclus) și cât a rămas la <b>sfârșit</b>, în valuta contului. Se salvează singur.</p>

      <div className="kpis">
        <div className="kpi"><span className="mu">Început de lună</span><b>{money(T.s, view)}</b><span className="mu">{money(T2.s, other)}</span></div>
        <div className="kpi"><span className="mu">Sfârșit de lună</span><b>{T.e != null ? money(T.e, view) : T.incomplet ? "incomplet" : "–"}</b><span className="mu">{T.e != null ? money(T2.e, other) : T.incomplet ? "lipsește sfârșitul la un cont" : "nescris încă"}</span></div>
        <div className="kpi"><span className="mu">Diferență în lună</span><b className={dif == null ? "" : dif >= 0 ? "pos" : "neg"}>{dif == null ? "–" : `${sg(dif)} ${SYM[view]}`}</b><span className="mu">sfârșit − început</span></div>
        <div className="kpi"><span className="mu">Investit în IBKR</span><b>{investit ? money(investit, view) : "–"}</b><span className="mu">{dif != null && investit ? `cheltuit fără investiții: ${money(Math.max(0, -dif - investit), view)}` : "depuneri din extras"}</span></div>
      </div>
      {T.faraCurs.length > 0 && <p className="hint" style={{ marginTop: 8 }}>⚠️ Lipsește cursul pentru {T.faraCurs.join(", ")}; acele sume nu sunt în total.</p>}

      <div className="mrows">
        <div className="mrow head"><span>Cont</span><span>Început</span><span>Sfârșit</span><span>Diferență</span></div>
        {visible.map((a) => {
          const v = row[a.id] || {}, c = entryCur(a), d = has(v.s) && has(v.e) ? +v.e - +v.s : null;
          return <div className="mrow" key={a.id}>
            <span className="mname2"><b>{a.name}</b>
              <select value={c} onChange={(e) => setEntry(a.id, { c: e.target.value })} title="Valuta în care e scrisă suma în luna asta">{VALUTE.map((x) => <option key={x}>{x}</option>)}</select>
              {c !== a.cur && <span className="mu" style={{ fontSize: 11 }}> (contul e acum în {a.cur})</span>}
            </span>
            <input type="number" inputMode="decimal" value={v.s ?? ""} placeholder={has(prev[a.id]?.e) ? String(prev[a.id].e) : ""} onChange={(e) => setEntry(a.id, { s: e.target.value })} aria-label={`${a.name} început`} />
            <input type="number" inputMode="decimal" value={v.e ?? ""} onChange={(e) => setEntry(a.id, { e: e.target.value })} aria-label={`${a.name} sfârșit`} />
            <span className={d == null ? "mu" : d >= 0 ? "pos" : "neg"}>{d == null ? "–" : `${sg(d)} ${SYM[c] || c}`}</span>
          </div>;
        })}
        <div className="mrow tot"><span><b>Total</b></span><span>{money(T.s, view)}</span><span>{T.e != null ? money(T.e, view) : T.incomplet ? "incomplet" : "–"}</span><span className={dif == null ? "mu" : dif >= 0 ? "pos" : "neg"}>{dif == null ? "–" : `${sg(dif)} ${SYM[view]}`}</span></div>
      </div>

      <div className="mfoot">
        {canCopy && <button className="ghost" onClick={copyPrev}>Început = sfârșitul lunii trecute</button>}
        <label className="mu">Curs € → lei în {mls(mk)}: <input type="number" step="0.01" value={B.rates?.[mk] ?? ""} placeholder={(rate("MDL", mk) || 0).toFixed(2)} onChange={(e) => save({ ...B, rates: { ...B.rates, [mk]: e.target.value } })} style={{ width: 90 }} /></label>
        {used.filter((c) => c !== "MDL").map((c) => <span key={c} className="mu">1 € = {rate(c, mk) ? fm(rate(c, mk), 3) : "?"} {c}</span>)}
      </div>
    </div>

    <Conturi B={B} save={save} />

    <div className="card"><h2><span>Pe luni</span></h2>
      <p className="hint">Totaluri în {view === "EUR" ? "euro" : "lei"}, fiecare lună cu cursul ei. Atinge o lună ca s-o deschizi.</p>
      <div className="tw"><table className="nosticky"><thead><tr><th>Luna</th><th>Început</th><th>Sfârșit</th><th>Diferență</th><th className="hm">Investit</th></tr></thead>
        <tbody>{hist.map((r) => <tr key={r.k} className={"clk" + (r.k === mk ? " sel" : "")} onClick={() => { setMk(r.k); scrollTo(0, 0); }}>
          <td><b>{mls(r.k)}</b></td><td>{r.s != null ? fm(r.s) : "–"}</td><td>{r.e != null ? fm(r.e) : r.incomplet ? <span className="mu">incomplet</span> : "–"}</td>
          <td className={r.d == null ? "" : r.d >= 0 ? "pos" : "neg"}>{r.d == null ? "–" : sg(r.d)}</td><td className="hm">{r.i ? fm(r.i) : "–"}</td></tr>)}</tbody></table></div>
    </div>
  </>);
}

// administrarea conturilor: nume, valută, arhivare. Valuta nouă se aplică doar sumelor scrise de acum încolo.
function Conturi({ B, save }) {
  const [name, setName] = useState(""), [cur, setCur] = useState("MDL"), [showArch, setShowArch] = useState(false);
  const used = (id) => Object.values(B.months).some((m) => m[id] && (has(m[id].s) || has(m[id].e)));
  const upd = (id, patch) => save({ ...B, accounts: B.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const add = () => {
    const n = name.trim(); if (!n) return;
    if (B.accounts.some((a) => a.name.toLowerCase() === n.toLowerCase())) return alert("Există deja un cont cu numele ăsta.");
    save({ ...B, accounts: [...B.accounts, { id: newId(), name: n, cur }] }); setName("");
  };
  const del = (a) => {
    if (used(a.id)) return upd(a.id, { archived: true });
    if (confirm(`Ștergi contul „${a.name}”?`)) save({ ...B, accounts: B.accounts.filter((x) => x.id !== a.id) });
  };
  const list = B.accounts.filter((a) => showArch || !a.archived), nArch = B.accounts.filter((a) => a.archived).length;

  return <div className="card"><h2><span>Conturi</span>{nArch > 0 && <button className="ghost" onClick={() => setShowArch((x) => !x)}>{showArch ? "Ascunde arhivate" : `Arhivate (${nArch})`}</button>}</h2>
    <p className="hint">Dă fiecărui cont numele lui real și valuta lui. Dacă schimbi valuta, lunile deja completate rămân în valuta în care le-ai scris; doar sumele noi folosesc valuta nouă. Un cont cu istoric se arhivează în loc să fie șters.</p>
    <div className="list">{list.map((a) => <div className="accrow" key={a.id} style={{ opacity: a.archived ? 0.55 : 1 }}>
      <input defaultValue={a.name} key={a.name} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== a.name && !B.accounts.some((x) => x.id !== a.id && x.name.toLowerCase() === n.toLowerCase())) upd(a.id, { name: n }); else e.target.value = a.name; }} aria-label="Numele contului" />
      <select value={a.cur} onChange={(e) => upd(a.id, { cur: e.target.value })} aria-label="Valuta contului">{VALUTE.map((x) => <option key={x}>{x}</option>)}</select>
      {a.archived ? <button className="ghost" onClick={() => upd(a.id, { archived: false })}>Reactivează</button>
        : <button className="ghost" onClick={() => del(a)}>{used(a.id) ? "Arhivează" : "Șterge"}</button>}
    </div>)}</div>
    <div className="accrow" style={{ marginTop: 12 }}>
      <input placeholder="Cont nou, ex. MAIB salariu" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <select value={cur} onChange={(e) => setCur(e.target.value)}>{VALUTE.map((x) => <option key={x}>{x}</option>)}</select>
      <button className="btn" onClick={add} disabled={!name.trim()}>Adaugă</button>
    </div>
  </div>;
}
