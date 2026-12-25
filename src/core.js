// Shared runtime: environment flags, math helpers, one GSAP ticker for everything, Lenis smooth scroll,
// and the scroll state the stage and the HUD read every frame.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const mq = (q) => typeof matchMedia === "function" && matchMedia(q).matches;
const coarse = mq("(hover: none), (pointer: coarse)");
const weak = (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;

export const env = {
  reduced: mq("(prefers-reduced-motion: reduce)"),
  touch: coarse,
  finePointer: mq("(hover: hover) and (pointer: fine)"),
  tier: coarse && weak ? "low" : "high",
  pixelRatio() {
    const d = window.devicePixelRatio || 1;
    return this.tier === "low" ? Math.min(d, 1) : Math.min(d, 2);
  },
};

// the film's full running time, which the HUD timecode and bar count against
export const FILM_LEN = 18.197;
// where the hero film hands over to the stage
export const FILM_END = 5.6;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const range = (v, a, b) => clamp((v - a) / (b - a));
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function timecode(t) {
  const s = Math.max(0, Math.min(FILM_LEN, t));
  const whole = Math.floor(s);
  const sub = Math.floor((s - whole) * 60);
  const p = (n) => String(n).padStart(2, "0");
  return `00:00:${p(whole)}:${p(sub)}`;
}

// ── ticker ──────────────────────────────────────────────────────────────────────────────
const wrapped = new WeakMap();
export function onFrame(fn, prioritize = false) {
  offFrame(fn);
  let failed = false;
  const w = (time, dt, frame, lag) => {
    try {
      fn(time, dt, frame, lag);
    } catch (e) {
      if (!failed) (failed = true), console.error("[frame]", e);
    }
  };
  wrapped.set(fn, w);
  gsap.ticker.add(w, false, prioritize);
}
export function offFrame(fn) {
  const w = wrapped.get(fn);
  if (w) gsap.ticker.remove(w), wrapped.delete(fn);
}

// ── scroll ──────────────────────────────────────────────────────────────────────────────
let lenis = null;
export const view = { y: window.scrollY, w: innerWidth, h: innerHeight };
const nativeY = ScrollTrigger.getScrollFunc(window);
onFrame(() => {
  view.y = lenis ? lenis.animatedScroll : nativeY();
}, true);
addEventListener("resize", () => {
  view.w = innerWidth;
  view.h = innerHeight;
  view.y = window.scrollY;
});

let lastScrollAt = 0;
addEventListener("scroll", () => (lastScrollAt = performance.now()), { passive: true });
export const scrollingRecently = () => performance.now() - lastScrollAt < 160;

let lastY = 0, lastT = 0, frameMs = 16.67, smoothV = 0;
export function startScroll() {
  if (!env.reduced) {
    const maxStep = 0.75;
    lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      wheelMultiplier: 1,
      anchors: false,
      autoRaf: false,
      // touch keeps the phone's own scrolling: driving it from here loses the flick's momentum and stutters with the stage
      syncTouch: false,
      virtualScroll: (e) => {
        if (e.event.type !== "wheel" || e.event.ctrlKey) return true;
        // a fast wheel can't run more than three quarters of a screen ahead of the page
        const cap = innerHeight * maxStep;
        const ahead = lenis.targetScroll - lenis.animatedScroll;
        const same = Math.sign(e.deltaY) === Math.sign(ahead);
        if (same && Math.abs(ahead) >= cap) {
          if (e.event.cancelable) e.event.preventDefault();
          return false;
        }
        if (same && Math.abs(ahead + e.deltaY) > cap) e.deltaY = Math.sign(e.deltaY) * (cap - Math.abs(ahead));
        return true;
      },
    });
    lenis.on("scroll", ScrollTrigger.update);
    onFrame((t) => lenis.raf(t * 1000), true);
    gsap.ticker.lagSmoothing(0);
  }
  lastY = view.y;
  lastT = performance.now();
  const root = document.documentElement;
  let scrolling = false, until = 0;
  onFrame(() => {
    const y = view.y, now = performance.now();
    frameMs = Math.max(8, now - lastT);
    let d = y - lastY;
    if (env.touch) {
      d = (d / frameMs) * 16.67;
      d = Math.abs(d) > 400 ? 0 : clamp(d, -150, 150);
    }
    smoothV = smoothV * 0.8 + d * 0.2;
    lastY = y;
    lastT = now;
    if (!env.finePointer) return;
    if (Math.abs(scrollVelocity()) > 0.8) {
      until = now + 180;
      if (!scrolling) (scrolling = true), root.classList.add("is-scrolling");
    } else if (scrolling && now > until) (scrolling = false), root.classList.remove("is-scrolling");
  });
}
export const scrollVelocity = () => (lenis && !env.touch ? lenis.velocity : smoothV);
export function lockScroll(on) {
  if (lenis) on ? lenis.stop() : lenis.start();
  document.documentElement.style.overflow = on ? "hidden" : "";
}
export function scrollToY(y, instant = false) {
  if (lenis) lenis.scrollTo(y, { duration: instant ? 0 : 1.8, immediate: instant, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else window.scrollTo({ top: y, behavior: instant || env.reduced ? "auto" : "smooth" });
}
export const pageTop = (el) => el.getBoundingClientRect().top + window.scrollY;

// pointer pick state shared by the stage (tiles) and the custom cursor
export const pick = { rect: null, onChange: null, domBusy: false };

export { gsap, ScrollTrigger };
