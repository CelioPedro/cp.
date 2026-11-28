// 05–08 — Manifesto, Services, About, Contact.
// Manifesto: the statement fills in word by word while its panel holds the screen. Headers rise letter by letter,
// rows and paragraphs slide in as they arrive, the stack marquee runs while visible, the footer keeps local time.
import { env, gsap, onFrame, view, pageTop, ScrollTrigger } from "./core.js";
import { SplitText } from "gsap/SplitText";
import { setHudLight } from "./hud.js";

gsap.registerPlugin(SplitText);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// a title rises letter by letter, its eyebrow and intro follow
function titleReveal(box) {
  const title = box.querySelector("[data-split]");
  if (!title || env.reduced) return;
  const split = SplitText.create(title, { type: "lines,chars", linesClass: "split-line", charsClass: "split-ch" });
  const extra = Array.from(box.querySelectorAll(".eyebrow, .sec-intro, .ct-row"));
  const hide = () => (gsap.set(split.chars, { yPercent: 115 }), gsap.set(extra, { opacity: 0, y: 18 }));
  let tl = null;
  hide();
  ScrollTrigger.create({
    trigger: title,
    start: "top 88%",
    onEnter: () => {
      tl?.kill();
      tl = gsap
        .timeline()
        .to(split.chars, { yPercent: 0, duration: 1.05, ease: "expo.out", stagger: 0.026 }, 0)
        .to(extra, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out", stagger: 0.1 }, 0.15);
    },
    onLeaveBack: () => (tl?.kill(), hide()),
  });
}

function manifesto() {
  const sec = document.getElementById("manifesto");
  const text = sec?.querySelector("[data-words]");
  if (!text) return;
  const label = text.textContent.trim();
  text.setAttribute("aria-label", label);
  text.innerHTML = label
    .split(/\s+/)
    .map((w) => `<span class="mf-w" aria-hidden="true">${w}</span>`)
    .join(" ");
  const words = Array.from(text.querySelectorAll(".mf-w"));
  if (env.reduced) return words.forEach((w) => w.classList.add("is-on"));

  let top = 0, len = 1, lastOn = -1, light = false, lastY = -1;
  const measure = () => ((top = pageTop(sec)), (len = Math.max(1, sec.offsetHeight - view.h)), (lastY = -1));
  ScrollTrigger.addEventListener("refresh", measure);
  measure();
  onFrame(() => {
    const y = view.y;
    if (y === lastY) return;
    lastY = y;
    // the words fill from just before the panel locks until a little before it lets go
    const p = clamp01((y - top + view.h * 0.35) / (len + view.h * 0.15));
    const on = Math.round(p * words.length);
    if (on !== lastOn) {
      words.forEach((w, i) => w.classList.toggle("is-on", i < on));
      lastOn = on;
    }
    // the HUD turns dark while the light panel is under it
    const under = y > top - 40 && y < top + sec.offsetHeight - view.h + 40;
    if (under !== light) setHudLight((light = under));
  });
}

function reveals() {
  const items = gsap.utils.toArray("#services [data-reveal], #about [data-reveal]");
  if (!items.length || env.reduced) return;
  gsap.set(items, { opacity: 0, y: 34 });
  ScrollTrigger.batch(items, {
    start: "top 90%",
    onEnter: (b) => gsap.to(b, { opacity: 1, y: 0, duration: 1, ease: "expo.out", stagger: 0.09, overwrite: true }),
    onLeaveBack: (b) => gsap.set(b, { opacity: 0, y: 34, overwrite: true }),
  });
}

function marquee() {
  const track = document.querySelector(".ab-track");
  if (!track) return;
  track.innerHTML += track.innerHTML;
  if (env.reduced) return;
  const tw = gsap.to(track, { xPercent: -50, duration: 38, ease: "none", repeat: -1, paused: true });
  ScrollTrigger.create({
    trigger: track,
    start: "top bottom",
    end: "bottom top",
    onToggle: (s) => (s.isActive ? tw.play() : tw.pause()),
  });
}

function footer() {
  const y = document.querySelector(".ft-y"), t = document.querySelector(".ft-time");
  if (y) y.textContent = String(new Date().getFullYear());
  if (!t) return;
  const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const tick = () => (t.textContent = fmt.format(new Date()));
  tick();
  setInterval(tick, 15000);
}


// About portrait: the photo redrawn as a grid of code characters. Brighter areas get denser glyphs. When the portrait
// comes into view every cell scrambles and settles from the top down; near the pointer the cells scramble again.
// a long ramp from sparse to dense, so the face keeps its tones
const RAMP = " .'`,:;-~+=<>il1tfjrxnuvczYUJCLQ0OZmwqpdbkhao*#MW&8%B@";
const NOISE = "01<>/\{}[]#*+=;:$&";
function asciiPortrait() {
  const canvas = document.querySelector(".ab-ascii");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const img = new Image();
  img.src = canvas.dataset.src;
  let cells = [], cols = 0, rows = 0, cw = 0, chH = 0, fs = 0, dpr = 1;
  let revealT0 = -1, pointer = null, running = false, visible = false;
  const rnd = () => NOISE[(Math.random() * NOISE.length) | 0];

  const layout = () => {
    if (!img.complete || !img.naturalWidth) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    fs = Math.max(5.5, Math.min(9, w / 84));
    cw = fs * 0.62;
    chH = fs * 1.02;
    cols = Math.floor(w / cw);
    rows = Math.floor(h / chH);
    // sample the picture (grey + alpha) into the grid
    const s = document.createElement("canvas");
    s.width = cols;
    s.height = rows;
    const g = s.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = (r * cols + c) * 4, a = d[k + 3] / 255;
        // contrast curve: midtones drop, so shadows (eyes, beard, hair) open up and highlights stay dense
        const l = Math.pow(d[k] / 255, 1.7);
        if (a < 0.35) continue;
        const ch = RAMP[Math.min(RAMP.length - 1, Math.round(l * (RAMP.length - 1)))];
        if (ch === " ") continue;
        cells.push({ c, r, ch, l, delay: (r / rows) * 0.9 + Math.random() * 0.55, glyph: rnd(), next: 0, warm: 0 });
      }
    draw(performance.now());
  };

  const draw = (now) => {
    const t = revealT0 < 0 ? -1 : (now - revealT0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `500 ${fs}px "JetBrains Mono", monospace`;
    ctx.textBaseline = "top";
    let busy = false;
    const pr = cw * 9; // pointer radius
    for (const e of cells) {
      // reveal: hidden → scrambling → settled
      const p = env.reduced ? 9 : t < 0 ? -1 : t - e.delay;
      if (p < 0) { busy = busy || t >= 0; continue; }
      let ch = e.ch, alpha = 0.18 + e.l * 0.82;
      if (p < 0.45) {
        busy = true;
        if (now > e.next) (e.glyph = rnd()), (e.next = now + 45);
        ch = e.glyph;
        alpha *= 0.4 + p;
      }
      // pointer: nearby cells warm up, scramble and brighten, then cool down
      if (pointer && !env.reduced) {
        const dx = e.c * cw - pointer.x, dy = e.r * chH - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < pr * pr) e.warm = Math.max(e.warm, 1 - Math.sqrt(d2) / pr);
      }
      if (e.warm > 0.02) {
        busy = true;
        if (Math.random() < e.warm * 0.6) ch = rnd();
        alpha = Math.min(1, alpha + e.warm * 0.5);
        e.warm *= 0.92;
      } else e.warm = 0;
      ctx.fillStyle = `rgba(237,237,237,${alpha.toFixed(3)})`;
      ctx.fillText(ch, e.c * cw, e.r * chH);
    }
    return busy;
  };

  const loop = (now) => {
    const busy = draw(now);
    if ((busy || pointer) && visible) requestAnimationFrame(loop);
    else running = false;
  };
  const kick = () => {
    if (!running && visible) (running = true), requestAnimationFrame(loop);
  };

  img.onload = () => (layout(), env.reduced && draw(performance.now()));
  if (img.complete) img.onload();
  new ResizeObserver(() => layout()).observe(canvas);
  new IntersectionObserver(([en]) => ((visible = en.isIntersecting), visible && kick())).observe(canvas);
  if (env.reduced) return void (revealT0 = 0);
  ScrollTrigger.create({
    trigger: canvas,
    start: "top 75%",
    onEnter: () => ((revealT0 = performance.now()), cells.forEach((e) => (e.warm = 0)), kick()),
    onLeaveBack: () => ((revealT0 = -1), draw(performance.now())),
  });
  if (env.finePointer) {
    canvas.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      kick();
    });
    canvas.addEventListener("pointerleave", () => (pointer = null));
  }
}

export function initSections() {
  document.querySelectorAll("#services .sec-head, #about .sec-head, #contact .ct-in").forEach(titleReveal);
  manifesto();
  reveals();
  marquee();
  asciiPortrait();
  footer();
}
