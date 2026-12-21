import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

export const fm = (n, d = 2) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ro-RO", { minimumFractionDigits: d, maximumFractionDigits: d });
export const sg = (n, d = 2) => (n > 0 ? "+" : "") + fm(n, d);
export const cl = (n) => (n >= 0 ? "pos" : "neg");
export const qty = (n) => fm(n, 3).replace(/,?0+$/, ""); // 30,000 -> 30
export const MN = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];
export const mlabel = (k) => `${MN[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`; // apr 2026
export const dlabel = (d) => (d ? `${+d.slice(8, 10)} ${MN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "–"); // 15 apr 2026
export const dshort = (d) => `${+d.slice(8, 10)} ${MN[+d.slice(5, 7) - 1]}`; // 15 apr (pe axe)


// ecran îngust (telefon): paginile trec de la tabele la liste de carduri
export function useMedia(q = "(max-width:700px)") {
  const [m, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q), f = () => set(mq.matches); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, [q]);
  return m;
}

export function useSort(rows, init) {
  const [s, setS] = useState(init);
  const sorted = useMemo(() => [...rows].sort((a, b) => (a[s.k] > b[s.k] ? 1 : -1) * (s.asc ? 1 : -1)), [rows, s]);
  return [sorted, s, (k) => setS((o) => ({ k, asc: o.k === k ? !o.asc : false }))];
}

const IC = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  pie: "M21 12A9 9 0 1 1 12 3v9z",
  bars: "M5 20V11M12 20V4M19 20v-6",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z",
  wallet: "M3 7h17a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 7l2-3h12M16 14h2",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  refresh: "M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
};
export const Icon = ({ n }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={IC[n]} /></svg>;

// sumă scurtă pentru axe: 250k, 1,2 mil
export const km = (n) => { const a = Math.abs(n); return a >= 1e6 ? fm(n / 1e6, a >= 1e7 ? 0 : 1) + " mil" : a >= 1e4 ? fm(n / 1e3, 0) + "k" : fm(n, 0); };

const niceTicks = (lo, hi, n = 4) => {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const out = []; for (let v = Math.floor(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  if (out.at(-1) < hi) out.push(out.at(-1) + step);
  return out;
};

// Grafic cu linii în SVG: series [{id, name, color, data, width?, dash?}], band opțional {lo, hi, color}; tooltip la hover/atingere
export function Chart({ x, series, band, fx = (v) => v, fy = (v) => fm(v, 0), tipY = fy, height = 240, zero = false }) {
  const box = useRef(null), tip = useRef(null), [w, setW] = useState(600), [hi, setHi] = useState(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width))); o.observe(box.current); return () => o.disconnect(); }, []);
  const n = x.length, all = [...series.flatMap((s) => s.data), ...(band ? [...band.lo, ...band.hi] : []), ...(zero ? [0] : [])].filter((v) => v != null && Number.isFinite(v));
  const ticks = niceTicks(Math.min(...all), Math.max(...all)), y0 = ticks[0], y1 = ticks.at(-1);
  const L = 8 + Math.max(...ticks.map((t) => fy(t).length)) * 6.6, R = 10, T = 10, B = 24, pw = w - L - R, ph = height - T - B;
  const X = (i) => L + (n > 1 ? (i / (n - 1)) * pw : pw / 2), Y = (v) => T + ph - ((v - y0) / (y1 - y0 || 1)) * ph;
  const path = (d) => d.map((v, i) => (v == null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).filter(Boolean).map((p, i) => (i ? "L" : "M") + p).join("");
  const xt = Math.min(n, Math.max(2, Math.floor(pw / 90))), xi = [...new Set(Array.from({ length: xt }, (_, k) => Math.round((k * (n - 1)) / (xt - 1 || 1))))];
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left; setHi(Math.max(0, Math.min(n - 1, Math.round(((px - L) / pw) * (n - 1))))); };
  // tooltip lângă cursor, pe partea cu loc, dar mereu în interiorul graficului
  useLayoutEffect(() => { const t = tip.current; if (!t || hi == null) return; const tw = t.offsetWidth, x = X(hi);
    t.style.left = Math.max(0, Math.min(w - tw, x > w / 2 ? x - tw - 12 : x + 12)) + "px"; });
  return <div className="chart" ref={box}>
    <svg width={w} height={height} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHi(null)} role="img" aria-label={series.map((s) => s.name).join(", ")}>
      {ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={Y(t)} y2={Y(t)} className={t === 0 ? "ax0" : "grid"} /><text x={L - 8} y={Y(t) + 4} textAnchor="end" className="axt">{fy(t)}</text></g>)}
      {xi.map((i) => <text key={i} x={X(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="axt">{fx(x[i])}</text>)}
      {band && <path d={`${path(band.hi)}L${band.lo.map((v, i) => [i, v]).reverse().map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("L")}Z`} fill={band.color} fillOpacity=".16" stroke="none" />}
      {series.map((s) => <path key={s.id} d={path(s.data)} fill="none" stroke={s.color} strokeWidth={s.width || 2} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />)}
      {hi != null && <g><line x1={X(hi)} x2={X(hi)} y1={T} y2={T + ph} className="cross" />
        {series.map((s) => s.data[hi] != null && <circle key={s.id} cx={X(hi)} cy={Y(s.data[hi])} r="4.5" fill={s.color} className="ring" />)}</g>}
    </svg>
    {hi != null && <div className="tip" ref={tip} style={{ top: 8 }}>
      <b>{fx(x[hi], true)}</b>
      {[...series].filter((s) => s.data[hi] != null).sort((a, b) => b.data[hi] - a.data[hi]).map((s) => <div key={s.id}><span><i className="key" style={{ background: s.color }} />{s.name}</span><b>{tipY(s.data[hi])}</b></div>)}
      {band && band.lo[hi] != null && <div><span><i className="key" style={{ background: band.color, opacity: .4 }} />{band.name}</span><b>{tipY(band.lo[hi])} – {tipY(band.hi[hi])}</b></div>}
    </div>}
  </div>;
}

// legendă: o singură linie deasupra graficului
export const Legend = ({ items }) => <div className="legend">{items.map(([name, color, kind]) => <span key={name}><i className={"key" + (kind === "band" ? " band" : kind === "dash" ? " dash" : "")} style={{ background: color, "--kc": color }} />{name}</span>)}</div>;

// „1 an”, „5 ani”, „20 de ani”
export const ani = (n) => { const k = Math.round(n); return k === 1 ? "1 an" : k % 100 >= 20 || (k % 100 === 0 && k) ? `${k} de ani` : `${k} ani`; };

// Stare salvată pe server, cu copie locală. O modificare rămâne marcată „nesalvată” (cheie + "Dirty") până confirmă serverul:
// la deschidere are prioritate față de ce e pe server și se retrimite (de ex. după ce expiră sesiunea Cloudflare Access).
const lsGet = (k) => { try { return JSON.parse(localStorage[k] || "null"); } catch { return null; } };
// Date salvate pe server, cu copie locală. Anunță aplicația ce se întâmplă cu salvarea (evenimentul „save-state”):
// saving = se trimite, saved = e pe server, local = e doar pe acest dispozitiv și se trimite când revine conexiunea.
// Anulează: modificările făcute una după alta (de ex. tastarea unei sume) formează un singur pas de anulat.
const announce = (d) => dispatchEvent(new CustomEvent("save-state", { detail: d }));
export function useSynced(key, url, def) {
  const [v, setV] = useState(() => lsGet(key) ?? def), [err, setErr] = useState(false), timer = useRef();
  const cur = useRef(v), hist = useRef([]), lastAt = useRef(0);
  cur.current = v;
  const dirty = key + "Dirty";
  const push = (val) => fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val) })
    .then((r) => { if (r.ok) { delete localStorage[dirty]; announce({ key, st: "saved", undo: hist.current.length > 0 }); } else announce({ key, st: "local", undo: hist.current.length > 0 }); })
    .catch(() => announce({ key, st: "local", undo: hist.current.length > 0 }));
  useEffect(() => {
    fetch(url).then((r) => r.json()).then((x) => {
      if (localStorage[dirty]) push(lsGet(key));
      else if (x && Object.keys(x).length) { setV(x); localStorage[key] = JSON.stringify(x); }
    }).catch(() => setErr(true));
    const retry = () => { if (localStorage[dirty]) { const val = lsGet(key); if (val) push(val); } };
    const undo = (e) => {
      if (e.detail?.key !== key || !hist.current.length) return;
      const prev = hist.current.pop(); lastAt.current = 0; write(prev, true);
    };
    addEventListener("api-ok", retry); addEventListener("save-undo", undo);
    return () => { removeEventListener("api-ok", retry); removeEventListener("save-undo", undo); };
  }, []);
  const write = (nv, undone) => {
    setV(nv); cur.current = nv; localStorage[key] = JSON.stringify(nv); localStorage[dirty] = "1";
    announce({ key, st: "saving", undo: hist.current.length > 0, undone });
    clearTimeout(timer.current); timer.current = setTimeout(() => push(nv), 600);
  };
  const set = (nv) => {
    const now = Date.now();
    if (now - lastAt.current > 1500) { hist.current.push(cur.current); if (hist.current.length > 30) hist.current.shift(); }
    lastAt.current = now; write(nv);
  };
  return [v, set, err && v == null];
}

// Bara mică de jos care arată când se salvează și oferă „Anulează” pentru ultima modificare
const WHAT = { budget: "Bugetul", plan: "Setările" };
export function SaveToast() {
  const [t, setT] = useState(null), hide = useRef();
  useEffect(() => {
    const f = (e) => {
      const d = e.detail; clearTimeout(hide.current); setT({ ...d, at: Date.now() });
      if (d.st === "saved") hide.current = setTimeout(() => setT(null), d.undo ? 6000 : 2500);
    };
    addEventListener("save-state", f); return () => removeEventListener("save-state", f);
  }, []);
  if (!t) return null;
  const txt = t.st === "saving" ? "Se salvează…" : t.st === "saved" ? (t.undone ? "Am anulat ultima modificare" : `${WHAT[t.key] || "Modificarea"} salvat${t.key === "plan" ? "e" : ""} pe server`)
    : "Salvat pe acest dispozitiv. Se trimite la server când revine conexiunea.";
  return <div className={"toast " + t.st} role="status" aria-live="polite">
    <span className="tdot" />{txt}
    {t.undo && <button onClick={() => dispatchEvent(new CustomEvent("save-undo", { detail: { key: t.key } }))}>Anulează</button>}
  </div>;
}
