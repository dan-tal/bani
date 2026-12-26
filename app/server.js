import express from "express";
import fs from "fs"; import path from "path"; import os from "os";
import { fileURLToPath } from "url";
import { analyze, diagnose } from "./parse.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.CSV_DIR || path.dirname(here); // aici se citește (și se salvează) extrasul IBKR
const PORT = +process.argv[2] || 8765, HOST = process.argv[3] || "0.0.0.0";
const DATA = process.env.DATA_DIR || path.join(here, "data");
const BUD = path.join(DATA, "buget.json"), PLAN = path.join(DATA, "plan.json"), SNAP = path.join(DATA, "snapshot.json");
const DIST = path.join(here, "dist");
const app = express();
app.disable("x-powered-by");
app.use("/api", (_, res, next) => { res.set("Cache-Control", "no-store"); next(); });

// cache mic în memorie: Yahoo are limite, iar telefonul reîncarcă des
const cache = new Map();
const cached = async (key, ttl, fn) => {
  const h = cache.get(key); if (h && Date.now() - h.t < ttl) return h.v;
  const v = await fn(); cache.set(key, { t: Date.now(), v }); return v;
};
const decode = (b) => (b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le") : b.toString("utf8")); // Excel „Unicode text” e UTF-16
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return def; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };

// ---------- buget + plan ----------
app.get("/api/budget", (_, res) => res.json(readJson(BUD, { accounts: ["Card 1", "Card 2", "Cash"], months: {} })));
app.put("/api/budget", express.json({ limit: "1mb" }), (req, res) => {
  const b = req.body;
  if (!b || !Array.isArray(b.accounts) || typeof b.months !== "object") return res.status(400).json({ error: "format invalid" });
  writeJson(BUD, b); res.json({ ok: true });
});
app.get("/api/plan", (_, res) => res.json(readJson(PLAN, {})));
app.put("/api/plan", express.json({ limit: "64kb" }), (req, res) => {
  const b = req.body;
  if (!b || typeof b !== "object" || Array.isArray(b)) return res.status(400).json({ error: "format invalid" });
  writeJson(PLAN, b); res.json({ ok: true });
});

// ---------- Yahoo Finance (gratuit, fără cheie) ----------
const YH = "https://query1.finance.yahoo.com/v8/finance/chart/", UA = { "User-Agent": "Mozilla/5.0" };
const yq = async (sym) => {
  const r = await fetch(`${YH}${encodeURIComponent(sym)}?range=1d&interval=1d`, { headers: UA, signal: AbortSignal.timeout(8000) });
  const m = (await r.json()).chart.result[0].meta; return { price: m.regularMarketPrice, ccy: m.currency, time: m.regularMarketTime };
};
// închideri zilnice [[data, preț]]
const yh = async (sym, p1, p2) => {
  const r = await fetch(`${YH}${encodeURIComponent(sym)}?period1=${p1}&period2=${p2}&interval=1d`, { headers: UA, signal: AbortSignal.timeout(10000) });
  const c = (await r.json()).chart.result[0], cl = c.indicators.quote[0].close;
  return { ccy: c.meta.currency, pts: c.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), cl[i]]).filter((x) => x[1] != null) };
};
const at = (pts, d) => { let v = null; for (const [t, p] of pts) { if (t <= d) v = p; else break; } return v; };
const fromParam = (q) => (/^\d{4}-\d{2}-\d{2}$/.test(q) ? q : "2025-01-01");
const range = (from) => [Math.floor(new Date(from).getTime() / 1000) - 7 * 86400, Math.floor(Date.now() / 1000) + 86400];
const parseItems = (s) => String(s || "").split(",").filter(Boolean).map((x) => x.split(":")).filter(([a]) => /^[A-Z0-9.\-]{1,12}$/.test(a));
// pentru EUR încearcă bursele europene, pentru USD simbolul american
const venues = (sym, ccy) => (ccy === "EUR" ? [sym + ".DE", sym + ".AS", sym + ".MI", sym] : [sym]);
const eurSeries = (h, fx) => h.pts.map(([d, p]) => [d, +(h.ccy === "USD" ? p / (at(fx, d) || 1) : p).toFixed(4)]);

// curs EUR/USD zilnic; Yahoo refuză uneori cererile dese, așa că se reîncearcă de două ori
const usdFx = async (p1, p2) => { for (let i = 0; i < 3; i++) { try { return (await yh("EURUSD=X", p1, p2)).pts; } catch { await new Promise((r) => setTimeout(r, 1500 * (i + 1))); } } return []; };
// istoric zilnic în EUR pentru simboluri [[SIMBOL, VALUTA]]
async function history(from, items) {
  const [p1, p2] = range(from); const fx = await usdFx(p1, p2);
  const out = {};
  await Promise.all(items.map(async ([sym, ccy]) => {
    for (const t of venues(sym, ccy)) { try { out[sym] = { ticker: t, prices: eurSeries(await yh(t, p1, p2), fx) }; return; } catch {} }
  }));
  return out;
}
// repere în EUR: All-World prin VWCE (alternativa „doar nucleul”), S&P 500 TR (acțiunile individuale sunt americane),
// Nasdaq 100 prin ETF-ul SXRV (EUR, cu dividende reinvestite): reperul cel mai dur pentru acțiunile tech; doar în tabel
const BENCH = [["world", "Doar VWCE", "VWCE.DE"], ["sp500", "S&P 500", "^SP500TR"], ["ndx", "Nasdaq 100 (SXRV)", "SXRV.DE"]];
async function bench(from) {
  const [p1, p2] = range(from); const fx = await usdFx(p1, p2);
  const o = {};
  await Promise.all(BENCH.map(async ([id, name, t]) => {
    try { const h = await yh(t, p1, p2); if (h.ccy !== "USD" || fx.length) o[id] = { name, ticker: t, prices: eurSeries(h, fx) }; } catch {}
  }));
  return o;
}

// inflația în Moldova: IPC lunar (luna precedentă = 100) de la Biroul Național de Statistică; rezervă: Banca Mondială (anual)
const BNS = "https://statbank.statistica.md/PxWeb/api/v1/ro/40%20Statistica%20economica/05%20PRE/PRE010/serii%20lunare/PRE012200.px";
async function mdInflation(from) {
  // cursul EUR/MDL cel puțin pe ultimele 13 luni, ca Plan să poată calcula inflația Moldovei „în euro” pe 12 luni
  // chiar dacă prima depunere e mai recentă de un an
  const yearAgo = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const p = range(from < yearAgo ? from : yearAgo); let fx = []; try { fx = (await yh("EURMDL=X", ...p)).pts; } catch {}
  try {
    const meta = await (await fetch(BNS, { signal: AbortSignal.timeout(15000) })).json();
    const years = meta.variables.find((v) => v.code === "Ani").values.filter((y) => y >= String(+from.slice(0, 4) - 1));
    const q = { query: [{ code: "Grupe majore", selection: { filter: "item", values: ["0"] } }, { code: "Ani", selection: { filter: "item", values: years } }], response: { format: "json-stat2" } };
    const j = await (await fetch(BNS, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(q), signal: AbortSignal.timeout(15000) })).json();
    const mom = {}; years.forEach((y, i) => j.value.slice(i * 12, i * 12 + 12).forEach((v, m) => { if (v != null) mom[`${y}-${String(m + 1).padStart(2, "0")}`] = v; }));
    if (Object.keys(mom).length) return { src: "Biroul Național de Statistică", mom, fx };
  } catch {}
  try {
    const w = await (await fetch("https://api.worldbank.org/v2/country/MDA/indicator/FP.CPI.TOTL.ZG?format=json&per_page=3", { signal: AbortSignal.timeout(15000) })).json();
    const last = w[1].find((x) => x.value != null); return { src: `Banca Mondială (${last.date}, anual)`, annual: last.value, fx };
  } catch {}
  return null;
}

// ---------- extras IBKR + snapshot ----------
// Snapshot = extrasul analizat + istoricul de prețuri + indicii, calculat o dată (la încărcarea CSV-ului sau cu „Actualizează”)
// și salvat pe disc: paginile se deschid instant, fără să aștepte după Yahoo.
const latestCsv = () => fs.readdirSync(root).filter((n) => n.toLowerCase().endsWith(".csv")).map((n) => ({ p: path.join(root, n), m: fs.statSync(path.join(root, n)).mtimeMs }))
  .sort((a, b) => b.m - a.m)[0];
const csvKey = (f) => (f ? path.basename(f.p) + ":" + f.m : "");
async function buildSnap(D, key) {
  const items = [...new Map(D.trades.map((t) => [t.symbol, t.ccy])).entries()];
  const [H, B, MD] = D.trades.length ? await Promise.all([history(D.firstDate, items).catch(() => ({})), D.flows[0] ? bench(D.flows[0].date).catch(() => ({})) : {},
    D.flows[0] ? mdInflation(D.flows[0].date).catch(() => null) : null]) : [{}, {}, null];
  // dacă Yahoo n-a răspuns, snapshot-ul e marcat vechi ca să se reîncerce la următoarea deschidere
  // ce n-a venit acum de la Yahoo se ia din calculul anterior; snapshot-ul incomplet se reface la următoarea deschidere
  const prev = snap || {};
  for (const [k, v] of Object.entries(prev.H || {})) if (!H[k] && items.some(([s]) => s === k)) H[k] = v;
  for (const [k, v] of Object.entries(prev.B || {})) if (!B[k]) B[k] = v;
  const ok = !D.trades.length || (items.every(([s]) => H[s]) && BENCH.every(([id]) => B[id]));
  return { ...D, H, B, MD, key, v: SNAP_V, at: new Date(ok ? Date.now() : Date.now() - 5 * 3600e3).toISOString() }; // incomplet: se reîncearcă peste ~1 oră
}
let snap = readJson(SNAP, null), building = null, gen = 0;
// un singur calcul o dată; force (CSV nou) îl înlocuiește pe cel în curs, iar rezultatul vechi nu mai e salvat
const rebuild = (D, key, force = false) => {
  if (building && !force) return building;
  const g = ++gen;
  building = buildSnap(D, key).then((s) => { if (g === gen) { snap = s; writeJson(SNAP, s); } return s; }).finally(() => { if (g === gen) building = null; });
  return building;
};
const current = () => { const f = latestCsv(); return { f, key: csvKey(f) }; };
const SNAP_V = 4; // se mărește când se schimbă ce conține snapshot-ul (ex. repere noi): forțează recalcularea
const fresh = (s) => s && s.v === SNAP_V && Date.now() - new Date(s.at).getTime() < 6 * 3600e3;

app.get("/api/data", async (_, res) => {
  const { f, key } = current();
  if (!snap || snap.key !== key) { // CSV nou pus direct în folder: se calculează o dată
    await rebuild(analyze(f ? decode(fs.readFileSync(f.p)) : ""), key).catch(() => {});
  } else if (!fresh(snap) && !building) rebuild(snap, key).catch(() => {}); // istoricul se completează în fundal până azi
  res.json(snap);
});
// „Actualizează”: istoric și indici până azi
app.post("/api/refresh", async (_, res) => {
  const { f, key } = current();
  try { res.json(await rebuild(snap && snap.key === key ? snap : analyze(f ? decode(fs.readFileSync(f.p)) : ""), key)); } catch { res.status(502).json({ error: "Yahoo indisponibil" }); }
});
// CSV-ul încărcat se salvează (upload.csv în CSV_DIR; e cel mai nou, deci îl folosește /api/data) și rămâne până încarci altul
app.post("/api/upload", express.raw({ type: "*/*", limit: "10mb" }), async (req, res) => {
  const text = decode(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
  const a = analyze(text);
  if (!a.trades.length && !a.flows.length) {
    const sections = [...new Set(text.split(/\r?\n/).map((l) => l.split(",")[0].replace(/"/g, "").trim()).filter(Boolean))].slice(0, 8);
    return res.status(422).json({ error: "Nu am găsit tranzacții în fișier", bytes: Buffer.byteLength(text), sections, ...diagnose(text) });
  }
  let key = "upload";
  try { const p = path.join(root, "upload.csv"); fs.writeFileSync(p, text); key = csvKey({ p, m: fs.statSync(p).mtimeMs }); } catch (e) { console.error("nu pot salva CSV:", e.message); }
  res.json(await rebuild(a, key, true)); // un CSV nou are prioritate față de o actualizare în curs
});

// verificare ușoară a sesiunii Cloudflare Access din aplicație (când revii în tab / în aplicația de pe telefon)
app.get("/api/ping", (_, res) => res.json({ ok: true }));
// versiunea: în imagine e în fișierul VERSION (numărul de commituri, scris de Dockerfile); APP_VERSION o poate forța
const VERSION = process.env.APP_VERSION || (() => { try { return fs.readFileSync(path.join(here, "VERSION"), "utf8").trim(); } catch { return "dev"; } })();
app.get("/api/version", (_, res) => res.json({ version: VERSION }));
// verificare de sănătate (Docker HEALTHCHECK); /healthz nu e sub /api
app.get("/healthz", (_, res) => res.set("Cache-Control", "no-store").json({ ok: true }));

app.get("/api/rate", async (_, res) => {
  try { res.json(await cached("rate", 5 * 60000, async () => ({ mdl: (await yq("EURMDL=X")).price }))); } catch { res.status(502).json({ error: "indisponibil" }); }
});
// curs mediu EUR/valută pe fiecare lună (implicit MDL); ?ccy=USD|RON|GBP|CHF|UAH pentru conturile în altă valută
const RATE_CCY = new Set(["MDL", "USD", "RON", "GBP", "CHF", "UAH"]);
app.get("/api/rate-months", async (req, res) => {
  const from = fromParam(req.query.from), ccy = RATE_CCY.has(req.query.ccy) ? req.query.ccy : "MDL";
  try {
    res.json(await cached("rm" + ccy + from, 3600000, async () => {
      const acc = {}; for (const [d, p] of (await yh(`EUR${ccy}=X`, ...range(from))).pts) (acc[d.slice(0, 7)] ||= []).push(p);
      return Object.fromEntries(Object.entries(acc).map(([m, v]) => [m, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4)]));
    }));
  } catch { res.status(502).json({ error: "indisponibil" }); }
});
// prețuri live (Acasă și Plan)
app.get("/api/prices", async (req, res) => {
  const items = parseItems(req.query.s);
  res.json(await cached("p" + req.query.s, 60000, async () => {
    let fx = 1; try { fx = (await yq("EURUSD=X")).price; } catch {}
    const out = {};
    await Promise.all(items.map(async ([sym, ccy]) => {
      for (const t of venues(sym, ccy)) {
        try { const q = await yq(t); out[sym] = { ticker: t, local: q.price, ccy: q.ccy, eur: q.ccy === "USD" ? q.price / fx : q.price, time: q.time }; return; } catch {}
      }
    }));
    return { fx, prices: out, fetched: new Date().toISOString() };
  }));
});

// ---------- fișiere statice: JS/CSS cu hash în nume se țin în cache un an, index.html niciodată ----------
app.use("/assets", express.static(path.join(DIST, "assets"), { maxAge: "1y", immutable: true }));
app.use(express.static(DIST, { setHeaders: (res) => res.set("Cache-Control", "no-cache") }));
// rute SPA (/luni, /plan, ...) -> index.html
app.use((req, res, next) => (req.method === "GET" && !req.path.startsWith("/api") ? res.sendFile(path.join(DIST, "index.html")) : next()));
const server = app.listen(PORT, HOST, (err) => {
  if (err) { console.error(err.message); process.exit(1); } // Express 5 cheamă callback-ul și la eroare (port ocupat)
  const ip = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address || "127.0.0.1";
  console.log(`Versiunea ${VERSION}. Deschide http://${ip}:${PORT}  (local: http://127.0.0.1:${PORT})`);
  // la pornire: dacă snapshot-ul lipsește sau e vechi, se pregătește în fundal
  const { f, key } = current();
  if (!snap || snap.key !== key || !fresh(snap)) rebuild(snap && snap.key === key ? snap : analyze(f ? decode(fs.readFileSync(f.p)) : ""), key).catch(() => {});
});

// oprire curată la `docker stop` / repornirea făcută de Watchtower: Node e PID 1 în container și fără handler ignoră SIGTERM,
// așa că Docker așteaptă 10 s și îl omoară forțat; în tot timpul ăsta site-ul dă eroare (502 de la Traefik/Cloudflare)
const shutdown = (sig) => { console.log(`${sig}: opresc serverul`); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
