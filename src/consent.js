// Cookie consent and measurement. Google Tag Manager is only requested after the visitor accepts; until then events
// just sit in the local dataLayer, and they are never sent if the visitor refuses.
import "./consent.css";

const GTM_ID = "GTM-W3CDJG8F";
const KEY = "cp-consent"; // "granted" | "denied"
const MEASURE_COOKIES = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/;

const layer = (window.dataLayer = window.dataLayer || []);
let loaded = false, memory = null; // memory: the choice when storage is blocked

export const track = (event, params) => layer.push({ event, ...params });

export function consent() {
  try {
    return localStorage.getItem(KEY) || memory;
  } catch {
    return memory;
  }
}

function loadGTM() {
  if (loaded) return;
  loaded = true;
  // first in line, so GTM starts before it reads the events that were waiting for the choice
  layer.unshift({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(s);
}

function clearCookies() {
  const parts = location.hostname.split(".");
  const domains = ["", ...parts.map((_, i) => `; domain=${parts.slice(i).join(".")}`)];
  for (const c of document.cookie.split("; ")) {
    const name = c.split("=")[0];
    if (MEASURE_COOKIES.test(name)) domains.forEach((d) => (document.cookie = `${name}=; max-age=0; path=/${d}`));
  }
}

export function setConsent(value) {
  memory = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {}
  if (value === "granted") return loadGTM();
  clearCookies();
  // tags that are already running can only be stopped by a fresh page
  if (loaded) location.reload();
}

// a refusal made elsewhere also stops this page: in another tab, or before coming back here with the browser's Back
const stopIfRefused = () => loaded && consent() === "denied" && (clearCookies(), location.reload());
addEventListener("storage", (e) => e.key === KEY && stopIfRefused());
addEventListener("pageshow", (e) => e.persisted && stopIfRefused());

// WhatsApp links say where they are with data-wa="topo | menu | contato"
export function trackWhatsApp() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[data-wa]");
    if (a) track("whatsapp_click", { posicao: a.dataset.wa });
  }, true);
}

// called once the intro is over: loads GTM for who already accepted, asks who has not chosen yet
export function startConsent({ notice = true } = {}) {
  const choice = consent();
  if (choice === "granted") {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    return void idle(() => consent() === "granted" && loadGTM(), { timeout: 3000 });
  }
  // again after a refusal: a tag that was running rewrites its cookie as the old page closes
  if (choice === "denied") clearCookies();
  if (choice || !notice || document.querySelector(".ck")) return;
  const el = document.createElement("section");
  el.className = "ck";
  el.setAttribute("aria-label", "Aviso de cookies");
  el.innerHTML =
    '<p>Posso usar cookies para medir as visitas e os anúncios? <a href="/privacidade/">Privacidade</a></p>' +
    '<div class="ck-btns"><button type="button" value="denied">Recusar</button><button type="button" value="granted">Aceitar</button></div>';
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) el.remove(), setConsent(b.value);
  });
  document.body.insertBefore(el, document.querySelector("main"));
}
