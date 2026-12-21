import React from "react"; import { createRoot } from "react-dom/client"; import App from "./App.jsx"; import "./style.css";
// Cererile către /api folosesc redirect "manual": un redirect de la Cloudflare Access (sesiune expirată sau neacceptată) apare ca
// "opaqueredirect" și îl distingem de o cădere de rețea; altfel browserul îl raportează doar ca eroare CORS
const _fetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const api = (typeof input === "string" ? input : input?.url || "").startsWith("/api");
  try {
    const r = await _fetch(input, api ? { redirect: "manual", ...init } : init);
    if (api && r.type === "opaqueredirect") { window.dispatchEvent(new CustomEvent("api-auth", { detail: { method: (init?.method || "GET").toUpperCase(), url: String(input) } })); throw new TypeError("auth"); }
    if (api && r.ok) window.dispatchEvent(new Event("api-ok"));
    return r;
  } catch (e) {
    if (api && e?.name !== "AbortError" && e?.message !== "auth") window.dispatchEvent(new Event("api-down"));
    throw e;
  }
};
createRoot(document.getElementById("root")).render(<App />);
