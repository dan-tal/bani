import React, { useState } from "react";
import { useSynced, dlabel } from "./ui.jsx";
import { VALUTE, normalize, newId } from "./budget.js";

const has = (x) => x !== "" && x != null && Number.isFinite(+x);

// Administrare: conturile din Buget (nume, valută EUR/MDL, arhivare) și importul extrasului IBKR
export default function Administrare({ D, Upload }) {
  const [raw, saveRaw, failed] = useSynced("budget", "/api/budget", null);
  const B = raw ? normalize(raw) : null;
  const save = (nb) => saveRaw({ ...nb, v: 2 });

  return <>
    <div className="card"><h2><span>Import extras IBKR</span></h2>
      <p className="hint">Încarcă extrasul <b>Transaction History</b> din Interactive Brokers (Reports → Transaction History, CSV). Se salvează pe server și înlocuiește extrasul anterior.</p>
      <div className="accrow"><Upload text="Încarcă CSV" />
        <span className="mu">{D?.endDate ? `Extrasul curent: până la ${dlabel(D.endDate)} · ${D.trades?.length || 0} tranzacții, ${D.flows?.length || 0} depuneri/retrageri` : "Nu e încărcat niciun extras."}</span></div>
    </div>
    {failed ? <div className="card">Nu am putut încărca conturile de la server. Reîncarcă pagina.</div>
      : !B ? <div className="card">Se încarcă…</div> : <Conturi B={B} save={save} />}
  </>;
}

// conturile din Buget: nume, valută (EUR sau MDL), arhivare. Valuta nouă se aplică doar sumelor scrise de acum încolo.
function Conturi({ B, save }) {
  const [name, setName] = useState(""), [cur, setCur] = useState("MDL"), [debt, setDebt] = useState(false), [showArch, setShowArch] = useState(false);
  const used = (id) => Object.values(B.months).some((m) => m[id] && (has(m[id].s) || has(m[id].e)));
  const upd = (id, patch) => save({ ...B, accounts: B.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const add = () => {
    const n = name.trim(); if (!n) return;
    if (B.accounts.some((a) => a.name.toLowerCase() === n.toLowerCase())) return alert("Există deja un cont cu numele ăsta.");
    save({ ...B, accounts: [...B.accounts, { id: newId(), name: n, cur, ...(debt ? { debt: true } : {}) }] }); setName(""); setDebt(false);
  };
  const del = (a) => {
    if (used(a.id)) return upd(a.id, { archived: true });
    if (confirm(`Ștergi contul „${a.name}”?`)) save({ ...B, accounts: B.accounts.filter((x) => x.id !== a.id) });
  };
  const list = B.accounts.filter((a) => showArch || !a.archived), nArch = B.accounts.filter((a) => a.archived).length;

  return <div className="card"><h2><span>Conturi</span>{nArch > 0 && <button className="ghost" onClick={() => setShowArch((x) => !x)}>{showArch ? "Ascunde arhivate" : `Arhivate (${nArch})`}</button>}</h2>
    <p className="hint">Conturile care apar în Buget. Dă fiecărui cont numele lui real și valuta lui (euro sau lei). Dacă schimbi valuta, lunile deja completate rămân în valuta în care le-ai scris; doar sumele noi folosesc valuta nouă. Un cont cu istoric se arhivează în loc să fie șters. La un împrumut alege „Datorie”: scrii cât mai ai de dat (fără minus), iar suma se scade din total.</p>
    <div className="list">{list.map((a) => <div className="accrow" key={a.id} style={{ opacity: a.archived ? 0.55 : 1 }}>
      <input defaultValue={a.name} key={a.name} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== a.name && !B.accounts.some((x) => x.id !== a.id && x.name.toLowerCase() === n.toLowerCase())) upd(a.id, { name: n }); else e.target.value = a.name; }} aria-label="Numele contului" />
      <select value={a.cur} onChange={(e) => upd(a.id, { cur: e.target.value })} aria-label="Valuta contului">{VALUTE.map((x) => <option key={x}>{x}</option>)}</select>
      <select value={a.debt ? "d" : "b"} onChange={(e) => upd(a.id, { debt: e.target.value === "d" })} aria-label="Tipul contului"><option value="b">Bani</option><option value="d">Datorie</option></select>
      {a.archived ? <button className="ghost" onClick={() => upd(a.id, { archived: false })}>Reactivează</button>
        : <button className="ghost" onClick={() => del(a)}>{used(a.id) ? "Arhivează" : "Șterge"}</button>}
    </div>)}</div>
    <div className="accrow" style={{ marginTop: 12 }}>
      <input placeholder="Cont nou, ex. MAIB salariu" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <select value={cur} onChange={(e) => setCur(e.target.value)} aria-label="Valuta">{VALUTE.map((x) => <option key={x}>{x}</option>)}</select>
      <select value={debt ? "d" : "b"} onChange={(e) => setDebt(e.target.value === "d")} aria-label="Tipul contului"><option value="b">Bani</option><option value="d">Datorie</option></select>
      <button className="btn" onClick={add} disabled={!name.trim()}>Adaugă</button>
    </div>
  </div>;
}
