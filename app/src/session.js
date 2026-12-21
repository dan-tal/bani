// Sesiunea Cloudflare Access și căderile scurte ale serverului (repornire la deploy).
//
// De ce apărea des „eroarea de reîncărcare”:
// 1. Access dă un cookie cu durată limitată (implicit 24 h). Aplicația rămâne deschisă (tab, sau aplicația
//    instalată pe telefon, care e doar „adormită” și se trezește fără reîncărcare); la prima cerere /api după
//    expirare Cloudflare răspunde cu redirect spre login, pe care fetch nu-l poate urma.
// 2. Până acum doar cererea /api/data la pornire reîncărca pagina, și doar o dată pe sesiune (un flag care
//    rămânea setat); celelalte cereri (plan, buget, prețuri) afișau doar mesajul de eroare.
// 3. La fiecare deploy containerul se oprea forțat după 10 s (fără oprire curată), iar mesajul „Nu pot comunica
//    cu serverul” rămânea pe ecran și după ce serverul revenea.
//
// Acum: orice citire respinsă de Access reîncarcă pagina (cel mult o dată pe minut, ca să nu intre în buclă);
// la o salvare respinsă, ce ai scris rămâne local și pagina se reîncarcă imediat ce nu mai scrii; la întoarcerea
// în aplicație după câteva minute se verifică sesiunea înainte să apuci să editezi; după o cădere se reîncearcă
// singur și mesajul dispare când serverul răspunde din nou.

const RELOAD_KEY = "authReloadAt";
const canReload = () => Date.now() - Number(sessionStorage[RELOAD_KEY] || 0) > 60_000;
const reload = () => { sessionStorage[RELOAD_KEY] = String(Date.now()); location.reload(); };

const editing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
let lastKey = 0;
addEventListener("keydown", () => (lastKey = Date.now()), true);

let pending = null;
// reîncarcă de îndată ce utilizatorul nu mai scrie (datele nesalvate sunt păstrate local și retrimise după reîncărcare)
const reloadWhenIdle = () => {
  if (pending) return;
  pending = setInterval(() => {
    if (!editing() && Date.now() - lastKey > 1500) { clearInterval(pending); pending = null; reload(); }
  }, 1000);
};

// întoarce true dacă pagina se reîncarcă (sau se va reîncărca) singură
export function handleAuthExpired(method) {
  if (!canReload()) return false;
  if (method === "GET" && !editing()) reload();
  else reloadWhenIdle();
  return true;
}

// după o cădere de rețea / repornire a serverului: reîncearcă la câteva secunde până răspunde
let probing = null;
export function waitForServer(onBack) {
  if (probing) return;
  probing = setInterval(async () => {
    try { const r = await fetch("/api/ping", { cache: "no-store" }); if (r.ok) { clearInterval(probing); probing = null; onBack(); } } catch {}
  }, 5000);
}

// la întoarcerea în aplicație după cel puțin 5 minute: verifică sesiunea (un redirect declanșează reîncărcarea)
// și cere datele din nou
let hiddenAt = 0;
export function watchResume(onResume) {
  const f = () => {
    if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) fetch("/api/ping", { cache: "no-store" }).then((r) => r.ok && onResume()).catch(() => {});
  };
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}
