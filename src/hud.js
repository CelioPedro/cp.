// The film-style HUD: timecode and progress bar driven by scroll (or by the film while it plays),
// the chapter readout with its scramble, and the light/blend states the hero switches.
import { env, view, onFrame, timecode, pageTop, FILM_LEN } from "./core.js";
import { navHiddenLong } from "./ui.js";

const $ = (s) => document.querySelector(s);
const tcEl = $(".hud-tc"), barEl = $(".hud-bar i"), numEl = $(".hud-chapter-num"), nameEl = $(".hud-chapter-name");

let chapters = [], workTop = innerHeight;
let filmTime = null; // set while the film plays: the HUD follows the film
let ease = null; // a short glide from the film's time to the scroll's time after the film
let override = null; // the stage names its own sub-chapter (03 DISCIPLINE)
let shown = "";

export function measureChapters() {
  const list = Array.from(document.querySelectorAll("main > .chapter"));
  const max = document.documentElement.scrollHeight - innerHeight;
  const half = innerHeight * 0.5;
  chapters = list.map((el, i) => {
    const next = list[i + 1];
    return {
      el,
      num: el.dataset.ch || "",
      name: el.dataset.name || "",
      top: pageTop(el),
      y0: i === 0 ? half : pageTop(el),
      y1: next ? pageTop(next) : max + half,
      t0: parseFloat(el.dataset.t0 || "0"),
      t1: parseFloat(el.dataset.t1 || "0"),
    };
  });
  const w = document.getElementById("work");
  workTop = w ? pageTop(w) : innerHeight;
}

export const setFilmTime = (t) => (filmTime = t);
export const glideFrom = (t) => (ease = { from: t, t0: performance.now() });
export const setChapterOverride = (c) => (override = c);

export function setHudLight(on, hero = false) {
  const r = document.documentElement;
  if (hero) lightHero = on;
  else lightOther = on;
  r.classList.toggle("hud-light", lightHero || lightOther);
  r.classList.toggle("hero-light", lightHero);
}
let lightHero = false, lightOther = false;

function scrollTime(y) {
  const mid = y + view.h * 0.5;
  if (chapters.length && mid < chapters[0].y0) return chapters[0].t0;
  for (const c of chapters) if (mid >= c.y0 && mid < c.y1) return c.t0 + (c.t1 - c.t0) * ((mid - c.y0) / Math.max(1, c.y1 - c.y0));
  return FILM_LEN;
}
function hudTime(y) {
  if (filmTime !== null) return filmTime;
  if (ease) {
    const k = Math.min(1, (performance.now() - ease.t0) / 700);
    const target = scrollTime(y);
    if (k >= 1) ease = null;
    else return ease.from + (target - ease.from) * (1 - Math.pow(1 - k, 3));
  }
  return scrollTime(y);
}
function hudChapter(y) {
  if (filmTime !== null) return { num: "01", name: "HELLO" };
  const mid = y + view.h * 0.5;
  let cur = chapters[0];
  for (const c of chapters) if (mid >= c.top) cur = c;
  if (override && cur && cur.el.id === "identity") return override;
  return cur ? { num: cur.num, name: cur.name } : { num: "01", name: "HELLO" };
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/<>*+";
let scrambleRaf = 0;
function scrambleName(text) {
  cancelAnimationFrame(scrambleRaf);
  if (env.reduced) return void (nameEl.textContent = text);
  const t0 = performance.now(), dur = 420;
  const rnd = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];
  nameEl.textContent = text.replace(/\S/g, rnd);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    let s = "";
    for (let i = 0; i < text.length; i++) s += text[i] === " " || k > (i / text.length) * 0.75 + 0.25 ? text[i] : rnd();
    nameEl.textContent = s;
    if (k < 1) scrambleRaf = requestAnimationFrame(step);
    else nameEl.textContent = text;
  };
  scrambleRaf = requestAnimationFrame(step);
}

export function startHud() {
  measureChapters();
  let lastTc = "", lastBar = "", blend = null, odd = 0;
  onFrame(() => {
    const y = view.y;
    const b = y < workTop;
    if (b !== blend) (blend = b), document.documentElement.classList.toggle("hud-blend", b);
    const t = hudTime(y);
    const tc = timecode(t);
    // (the timecode freezes while the HUD is tucked away)
    if (tc !== lastTc && !navHiddenLong() && !(env.touch && ++odd & 1)) (lastTc = tc), (tcEl.textContent = tc);
    const bar = `scaleX(${(t / FILM_LEN).toFixed(4)})`;
    if (bar !== lastBar) (lastBar = bar), (barEl.style.transform = bar);
    const c = hudChapter(y);
    const key = c.num + c.name;
    if (key !== shown) {
      const first = !shown;
      shown = key;
      numEl.textContent = c.num;
      if (first || filmTime !== null) nameEl.textContent = c.name;
      else scrambleName(c.name);
    }
  });
  addEventListener("resize", measureChapters);
  addEventListener("load", measureChapters);
}
