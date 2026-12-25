// The phone menu: the Menu button opens a full-screen index over the page, and choosing a section closes it and glides
// there. While it is open the page behind it neither scrolls nor takes focus.
import { env, lockScroll } from "./core.js";
import { setNavHidden } from "./ui.js";

const CLOSE_MS = 420; // matches the closing transition in menu.css

export function initMenu() {
  const root = document.documentElement;
  const menu = document.getElementById("menu");
  const button = document.querySelector(".nav-menu");
  const label = button?.querySelector(".nav-menu-l");
  if (!menu || !label) return;
  const behind = [document.getElementById("top"), document.querySelector(".skip")].filter(Boolean);
  let open = false, timer = 0;

  const set = (on, refocus = false) => {
    if (on === open) return;
    open = on;
    clearTimeout(timer);
    button.setAttribute("aria-expanded", String(on));
    label.textContent = on ? "Fechar" : "Menu";
    behind.forEach((el) => (el.inert = on));
    lockScroll(on);
    if (on) {
      setNavHidden(false);
      menu.hidden = false;
      menu.scrollTop = 0;
      menu.getBoundingClientRect(); // the closed state is painted first, so the opening transition runs
      root.classList.add("menu-open");
    } else {
      root.classList.remove("menu-open");
      timer = setTimeout(() => (menu.hidden = true), env.reduced ? 0 : CLOSE_MS);
      if (refocus) button.focus();
    }
  };

  button.addEventListener("click", () => set(!open));
  // capture: the page is unlocked before the link's own handler scrolls it or the intro replays
  menu.addEventListener("click", (e) => e.target.closest("a, button") && set(false), true);
  document.querySelector(".nav-logo")?.addEventListener("click", () => set(false), true);
  addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") return set(false, true);
    if (e.key !== "Tab") return;
    // Tab goes round the menu's items and the Close button
    const stops = [button, ...menu.querySelectorAll("a, button")];
    const at = stops.indexOf(document.activeElement);
    const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
    e.preventDefault();
    stops[next].focus();
  });
  // the Menu button only exists on narrow screens
  matchMedia("(min-width: 761px)").addEventListener("change", (e) => e.matches && set(false));
}
