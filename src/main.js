// Boot: the intro starts at once (its first act needs only the typeface), the stage loads meanwhile and plays the
// intro's second act; when the intro hands over, the hero's interface comes in and the name scrambles in.
import "./fonts.css";
import "./hero.css";
import "./intro.css";
import "./work.css";
import "./sections.css";
import "./menu.css";
import { env, startScroll, lockScroll, scrollToY, ScrollTrigger } from "./core.js";
import { startHud, measureChapters } from "./hud.js";
import { playIntro } from "./intro.js";
import { initSound } from "./sound.js";
import { trueFocus, letterSwap, magnetic, buttonFill, cursor, navLinks, navAutoHide } from "./ui.js";
import { initMenu } from "./menu.js";
import { startConsent, trackWhatsApp } from "./consent.js";
import { initWork } from "./work.js";
import { initSections } from "./sections.js";

const root = document.documentElement;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const yieldTask = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

async function boot() {
  root.classList.add("dg-booted");
  if ("scrollRestoration" in history && !location.hash) (history.scrollRestoration = "manual"), window.scrollTo(0, 0);
  startScroll();
  startHud();
  navAutoHide();
  cursor();
  initSound();
  initMenu();
  trackWhatsApp();
  if (root.classList.contains("intro-pending")) lockScroll(true);

  const fonts = Promise.all([
    document.fonts.load("900 100px Satoshi"),
    document.fonts.load("700 40px Satoshi"),
    document.fonts.load("500 24px Satoshi"),
    document.fonts.load('500 12px "JetBrains Mono"'),
  ]).catch(() => {});

  const director = (async () => {
    await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
    const { createDirector } = await import("./stage/director.js");
    await nextFrame();
    return createDirector();
  })().catch((e) => {
    console.warn("[stage] static fallback:", e);
    root.classList.add("no-webgl", "hero-static");
    requestAnimationFrame(() => ScrollTrigger.refresh());
    return null;
  });
  const introDone = playIntro(director);

  await Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]);
  // a beat before the text effects start, so the focus brackets keep the reference's rhythm
  await new Promise((r) => setTimeout(r, 50));
  for (let i = 0; i < 8; i++) await yieldTask();
  // sections below the hero (their text splits need the final fonts)
  try {
    initWork();
  } catch (e) {
    console.error("[work]", e);
  }
  try {
    initSections();
  } catch (e) {
    console.error("[sections]", e);
  }
  document.querySelectorAll("[data-truefocus]").forEach((el) => trueFocus(el, { pause: el.classList.contains("hero-sub") ? 1.3 : 1 }));
  letterSwap();
  magnetic();
  buttonFill();
  navLinks();
  ScrollTrigger.refresh();
  measureChapters();

  const d = await director;
  await introDone;
  d?.enterHero(env.reduced);
  root.classList.add("hero-in");
  ScrollTrigger.refresh();
  measureChapters();
  startConsent();

  // "Replay intro": back to the top and play it again
  let replaying = false;
  document.querySelectorAll(".js-film").forEach((b) =>
    b.addEventListener("click", async () => {
      if (replaying || root.classList.contains("intro-run")) return;
      replaying = true;
      b.blur();
      scrollToY(0, true);
      root.classList.remove("hero-in");
      d?.resetHero();
      await playIntro(Promise.resolve(d), { replay: true });
      d?.enterHero(env.reduced);
      root.classList.add("hero-in");
      replaying = false;
    }),
  );
}

boot().catch((e) => {
  console.error("[boot]", e);
  root.classList.remove("intro-pending", "intro-run", "hud-film");
  root.classList.add("intro-done", "hero-in", "rm");
  lockScroll(false);
  startConsent();
});
