import React, { useEffect, useMemo, useRef, useState } from "react";
import { xirr } from "./calc.js";
import { Icon, dlabel, useSynced, SaveToast } from "./ui.jsx";
import Prezentare from "./Prezentare.jsx";
import Luni from "./Luni.jsx";
import Tranzactii from "./Tranzactii.jsx";
import Plan from "./Plan.jsx";
import Control from "./Control.jsx";
import Compara from "./Compara.jsx";
import Buget from "./Buget.jsx";
import Administrare from "./Administrare.jsx";
import { handleAuthExpired, waitForServer, watchResume } from "./session.js";

// [id, cale, text desktop, text telefon, iconiță, în meniu]
const TABS = [["ov", "/", "Acasă", "Acasă", "home", 1], ["pl", "/plan", "Plan 20 ani", "Plan", "target", 1], ["ct", "/control", "Control", "Control", "shield", 1],
  ["mo", "/luni", "Pe luni", "Luni", "cal", 1], ["cm", "/comparatie", "Repere", "Repere", "bars", 1], ["bu", "/buget", "Buget", "Buget", "wallet", 1], ["ad", "/administrare", "Administrare", "Admin", "gear", 1], ["tr", "/tranzactii", "Tranzacții", "Tranz.", "list", 0]];
const OLD = { "/pozitii": "/", "/propuneri": "/control" }; // linkuri vechi
const readUrl = () => {
  const path = OLD[location.pathname.replace(/\/+$/, "")] || location.pathname.replace(/\/+$/, "") || "/";
  return { tab: TABS.find((t) => t[1] === path)?.[0] || "ov", sel: new URLSearchParams(location.search).get("simbol") };
};
const Wait = () => <div className="card">Se încarcă…</div>;

export default function App() {
  // datele calculate pe server (extras + istoric + indici) se țin și local: pagina se deschide instant, apoi se verifică serverul
  const [D, setDs] = useState(() => { try { return JSON.parse(localStorage.snap || "null"); } catch { return null; } });
  const setD = (x) => { setDs(x); try { localStorage.snap = JSON.stringify(x); } catch {} };
  const [down, setDown] = useState(null), [upErr, setUpErr] = useState(null), [busy, setBusy] = useState(null);
  const [route, setRoute] = useState(readUrl), { tab, sel } = route;
  const [prices, setPrices] = useState(() => { try { return JSON.parse(localStorage.prices || "{}"); } catch { return {}; } });
  const [live, setLive] = useState({ busy: false, at: null, err: null });
  // setările planului: pe server (aceleași pe telefon și calculator), cu copie locală
  const [P, setP] = useSynced("plan", "/api/plan", {});

  // sesiunea Cloudflare Access a expirat → reîncărcare automată (vezi session.js); cădere de rețea → reîncearcă singur
  // versiunea de pe server (o crește deploy.sh): se vede jos în pagină, ca să știi că a ajuns un deploy nou
  const [ver, setVer] = useState(null);
  const loadVersion = () => fetch("/api/version").then((x) => x.json()).then((x) => x?.version && setVer(x.version)).catch(() => {});
  const loadData = () => { loadVersion(); return fetch("/api/data").then((x) => x.json()).then((x) => { setDown(null); if (x && x.key !== undefined) setD(x); }).catch(() => {}); };
  useEffect(() => {
    const a = (e) => { setDown("auth"); handleAuthExpired(e.detail?.method); };
    const n = () => { setDown((d) => d || "net"); waitForServer(() => { setDown(null); loadData(); }); };
    const ok = () => setDown((d) => (d === "net" ? null : d));
    addEventListener("api-auth", a); addEventListener("api-down", n); addEventListener("api-ok", ok);
    const unwatch = watchResume(loadData);
    return () => { removeEventListener("api-auth", a); removeEventListener("api-down", n); removeEventListener("api-ok", ok); unwatch(); };
  }, []);
  useEffect(() => { const f = () => setRoute(readUrl()); addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []);
  const go = (t, s = null) => { history.pushState(null, "", TABS.find((x) => x[0] === t)[1] + (s ? `?simbol=${encodeURIComponent(s)}` : "")); setRoute({ tab: t, sel: s }); scrollTo(0, 0); };

  useEffect(() => { loadData(); }, []);
  // CSV nou: serverul îl salvează și face toate calculele o dată (durează câteva secunde, apoi paginile sunt instant)
  const upload = async (f) => {
    setUpErr(null); setBusy("Se calculează extrasul nou…");
    try { const r = await fetch("/api/upload", { method: "POST", body: f }), j = await r.json(); if (r.ok) { setDown(null); setD(j); refresh(j); } else setUpErr(j); } catch {}
    setBusy(null);
  };
  // „Actualizează”: prețuri live + istoric și indici până azi
  const update = async () => {
    setBusy("Se actualizează la zi…");
    await Promise.all([refresh(), fetch("/api/refresh", { method: "POST" }).then((r) => (r.ok ? r.json() : null)).then((x) => x && setD(x)).catch(() => {})]);
    setBusy(null);
  };

  // prețuri la zi (se păstrează în localStorage ca să existe ceva afișat și fără rețea)
  const refresh = async (d = D) => {
    if (!d?.positions.length) return;
    setLive((l) => ({ ...l, busy: true, err: null }));
    try {
      const r = await (await fetch("/api/prices?s=" + d.positions.map((p) => `${p.symbol}:${p.ccy}`).join(","))).json();
      const np = {}; for (const [k, v] of Object.entries(r.prices)) np[k] = +v.eur.toFixed(4);
      if (!Object.keys(np).length) throw new Error("niciun preț primit");
      setPrices((p) => ({ ...p, ...np })); setLive({ busy: false, at: new Date(), err: null, miss: d.positions.filter((p) => !(p.symbol in np)).map((p) => p.symbol) });
    } catch (e) { setLive({ busy: false, at: null, err: String(e.message || e) }); }
  };
  useEffect(() => { if (D) refresh(D); }, [D?.key]); // prețurile de azi se iau în fundal la deschidere
  useEffect(() => { localStorage.prices = JSON.stringify(prices); }, [prices]);


  const pos = useMemo(() => (D?.positions || []).map((p) => {
    const price = prices[p.symbol] ?? D.H?.[p.symbol]?.prices?.at(-1)?.[1] ?? p.lastEur, value = p.qty * price, pl = value - p.cost;
    return { ...p, price, value, pl, plPct: (pl / p.cost) * 100, avg: p.cost / p.qty, manual: p.symbol in prices };
  }), [D, prices]);
  const S = useMemo(() => {
    if (!D) return null;
    const posVal = pos.reduce((a, p) => a + p.value, 0), posCost = pos.reduce((a, p) => a + p.cost, 0), equity = posVal + D.cash, profit = equity - D.deposits;
    const end = live.at ? new Date().toISOString().slice(0, 10) : D.endDate; // cu prețuri de azi, perioada se măsoară până azi
    return { posVal, posCost, equity, profit, pct: D.deposits ? (profit / D.deposits) * 100 : 0, unr: posVal - posCost,
      real: Object.values(D.realized).reduce((a, b) => a + b, 0), div: D.dividends + D.tax, xirr: D.flows.length ? xirr(D.flows, equity, end) : null };
  }, [D, pos, live.at]);

  const Down = () => down && <div className="note">⚠️ <span>{down === "auth" ? "Sesiunea Cloudflare a expirat. Ce ai scris rămâne păstrat pe acest dispozitiv; pagina se reîncarcă singură când termini de scris și apoi se salvează pe server." : "Nu pot comunica cu serverul (poate repornește după o actualizare). Reîncerc singur la câteva secunde."}</span><button className="btn" onClick={() => location.reload()}>Reîncarcă</button></div>;
  if (!D) return <main><Down /><Wait /></main>;

  const Upload = ({ cls = "btn", text }) => <label className={cls} title="Încarcă extras CSV"><Icon n="upload" />{text && <span className="t">{text}</span>}
    <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; f && upload(f); }} /></label>;
  const empty = !D.trades.length && !D.flows.length;
  const stale = pos.filter((p) => !p.manual).length;
  const liveTxt = `Extras IBKR până la ${dlabel(D.endDate || "")}` + (live.at ? ` · prețuri la zi ${live.at.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}${live.miss?.length ? " (lipsă: " + live.miss.join(", ") + ")" : ""}` : live.err ? " · prețuri live indisponibile" : "");

  return (<>
    <div className="top"><div>
      <div className="logo"><i />Portofoliu</div>
      <nav className="nav">{TABS.filter((x) => x[5]).map(([k, , t, s, ic]) => <button key={k} className={(tab === k ? "on " : "") + "k-" + k} onClick={() => go(k)} aria-label={t}><Icon n={ic} /><span className="l">{t}</span><span className="s">{s}</span></button>)}</nav>
      <div className="sp" />
      <button className="ghost iconbtn" disabled={!!busy} onClick={update} title="Actualizează prețurile la zi"><Icon n="refresh" /><span className="t">{busy ? "Se actualizează…" : "Actualizează la zi"}</span></button>
      <button className={"ghost iconbtn adm" + (tab === "ad" ? " on" : "")} onClick={() => go("ad")} title="Administrare: import CSV și conturi" aria-label="Administrare"><Icon n="gear" /></button>
    </div></div>
    <main>
      <Down />
      {busy && <div className="note busy"><i className="spin" /><span>{busy}</span></div>}
      {upErr && <div className="note">⚠️ <span>{upErr.error || "Încărcarea a eșuat"} ({Math.round((upErr.bytes || 0) / 1024)} KB{upErr.sections?.length ? "; secțiuni: " + upErr.sections.join(", ") : ""}{upErr.dataRows != null ? `; ${upErr.dataRows} rânduri` : ""}{upErr.columns?.length ? "; coloane: " + upErr.columns.join(" | ") : ""}{upErr.types?.length ? "; tipuri: " + upErr.types.join(", ") : ""}). Trebuie extrasul <b>Transaction History</b> din IBKR (Reports → Transaction History, CSV).</span></div>}
      {empty && tab !== "bu" && tab !== "ad" && <div className="card"><h2><span>Nu am încă date</span></h2><p className="hint">Încarcă extrasul din Interactive Brokers (Reports → Transaction History, CSV). Se salvează pe server, deci îl încarci o singură dată.</p><button className="btn" onClick={() => go("ad")}>Mergi la Administrare</button></div>}
        {tab === "ov" && <Prezentare D={D} pos={pos} S={S} P={P} setP={setP} go={go} liveTxt={liveTxt} stale={stale} />}
        {tab === "pl" && <Plan D={D} pos={pos} S={S} P={P} setP={setP} go={go} />}
        {tab === "ct" && <Control D={D} pos={pos} S={S} P={P} setP={setP} />}
        {tab === "mo" && <Luni D={D} H={D.H} />}
        {tab === "cm" && <Compara D={D} H={D.H} B={D.B} P={P} />}
        {tab === "bu" && <Buget D={D} go={go} />}
        {tab === "ad" && <Administrare D={D} Upload={Upload} />}
        {tab === "tr" && <Tranzactii D={D} sel={sel} go={go} />}
      {ver && <footer className="ver">Versiunea {ver}</footer>}
    </main>
    <SaveToast /></>);
}
