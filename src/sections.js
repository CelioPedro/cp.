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


// About portrait: a stylised portrait (studio/portrait.py) redrawn as code characters on a canvas.
// · Every cell holds a code character (hex, leaning to binary); the portrait is in their brightness, and the strong
//   lines inside the face are a step brighter.
// · It reveals as a wave from the face outward: each cell scrambles, flashes and settles.
// · The pointer is a lens: cells around it lift away from it and brighten, the ring at its edge scrambles.
// · At rest a few cells flicker now and then. The settled picture is cached, so a frame only redraws what moves.
const GLYPHS = "0123456789ABCDEF0101"; // the texture: hex, leaning to binary
const NOISE = "01<>/\\{}[]#*+=;:$&";
function asciiPortrait() {
  const canvas = document.querySelector(".ab-ascii");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const art = document.createElement("canvas"); // the settled picture
  const actx = art.getContext("2d");
  const img = new Image();
  img.src = canvas.dataset.src;
  let cells = [], cw = 0, chH = 0, fs = 0, dpr = 1, w = 0, h = 0;
  let revealT0 = -1, settledAt = 0, pointer = null, lens = 0, running = false, visible = false, lastShimmer = 0;
  const rnd = () => NOISE[(Math.random() * NOISE.length) | 0];
  const font = () => `500 ${fs}px "JetBrains Mono", ui-monospace, monospace`;

  const layout = () => {
    if (!img.naturalWidth) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = art.width = Math.round(w * dpr);
    canvas.height = art.height = Math.round(h * dpr);
    fs = Math.max(5, Math.min(8.5, w / 86));
    cw = fs * 0.6;
    chH = fs * 1.05;
    const cols = Math.floor(w / cw), rows = Math.floor(h / chH);
    // sample the portrait into the grid: tone (0..1) and coverage
    const s = document.createElement("canvas");
    s.width = cols;
    s.height = rows;
    const g = s.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const L = new Float32Array(cols * rows), A = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) (A[i] = d[i * 4 + 3] / 255), (L[i] = (d[i * 4] / 255) * A[i]);
    const at = (c, r) => L[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
    const cov = (c, r) => A[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
    // the face centre: where the bright mass sits, nudged up
    let sx = 0, sy = 0, sw = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const v = at(c, r) ** 2;
        sx += c * v;
        sy += r * v;
        sw += v;
      }
    const centre = { x: (sx / sw) * cw, y: (sy / sw) * chH * 0.9 };
    const maxD = Math.hypot(Math.max(centre.x, w - centre.x), Math.max(centre.y, h - centre.y));
    cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (A[i] < 0.3) continue;
        const l = L[i];
        // Sobel: a strong gradient is a contour, drawn as a stroke along the edge (perpendicular to the gradient)
        const gx = at(c + 1, r - 1) + 2 * at(c + 1, r) + at(c + 1, r + 1) - at(c - 1, r - 1) - 2 * at(c - 1, r) - at(c - 1, r + 1);
        const gy = at(c - 1, r + 1) + 2 * at(c, r + 1) + at(c + 1, r + 1) - at(c - 1, r - 1) - 2 * at(c, r - 1) - at(c + 1, r - 1);
        const mag = Math.hypot(gx, gy);
        // every cell is a code character; the portrait lives in their brightness (a thin hex/binary texture),
        // and strong lines inside the face (eyes, brows, nose, mouth) are drawn a step brighter
        if (l < 0.05) continue;
        const inside = cov(c - 1, r) > 0.9 && cov(c + 1, r) > 0.9 && cov(c, r - 1) > 0.9 && cov(c, r + 1) > 0.9;
        const line = inside ? Math.min(1, Math.max(0, mag - 0.5)) : 0;
        const ch = GLYPHS[(Math.random() * GLYPHS.length) | 0];
        const tone = Math.min(1, Math.max(0, (l - 0.1) / 0.72)); // stretch: highlights reach full white
        const a = Math.min(1, 0.07 + Math.pow(tone, 0.95) * 0.93 + line * 0.2);
        const x = c * cw, y = r * chH;
        const dist = Math.hypot(x - centre.x, y - centre.y) / maxD;
        cells.push({ x, y, ch, a, delay: dist * 1.15 + Math.random() * 0.22, glyph: rnd(), next: 0, warm: 0 });
      }
    // cache the settled picture
    actx.setTransform(dpr, 0, 0, dpr, 0, 0);
    actx.clearRect(0, 0, w, h);
    actx.font = font();
    actx.textBaseline = "top";
    for (const e of cells) {
      actx.fillStyle = `rgba(237,237,237,${e.a.toFixed(3)})`;
      actx.fillText(e.ch, e.x, e.y);
    }
    frame(performance.now());
  };

  // one frame: the cached picture (once settled) plus the cells that are moving
  const frame = (now) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (revealT0 < 0 && !env.reduced) return;
    const t = env.reduced ? 99 : (now - revealT0) / 1000;
    const settled = env.reduced || now > settledAt;
    if (settled) ctx.drawImage(art, 0, 0);
    if (env.reduced) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = font();
    ctx.textBaseline = "top";
    // idle shimmer: a few random cells flicker
    if (settled && now - lastShimmer > 90) {
      lastShimmer = now;
      for (let k = 0; k < 6; k++) {
        const e = cells[(Math.random() * cells.length) | 0];
        if (e) e.warm = Math.max(e.warm, 0.5 + Math.random() * 0.3);
      }
    }
    lens += ((pointer ? 1 : 0) - lens) * 0.12;
    const R = cw * 13;
    for (const e of cells) {
      let ch = e.ch, a = e.a, ox = 0, oy = 0, active = false;
      if (!settled) {
        const p = (t - e.delay) / 0.5; // 0 → 1 over half a second per cell
        if (p < 0) continue;
        if (p < 1) {
          if (now > e.next) (e.glyph = rnd()), (e.next = now + 40 + Math.random() * 40);
          ch = p < 0.7 ? e.glyph : e.ch;
          a = p < 0.7 ? e.a * 0.35 + 0.15 : Math.min(1, e.a + (1 - p) * 1.6); // scramble, then a flash as it lands
        }
        active = true;
      }
      if (lens > 0.01 && pointer) {
        const dx = e.x - pointer.x, dy = e.y - pointer.y, dd = Math.hypot(dx, dy);
        if (dd < R) {
          const k = (1 - dd / R) * lens, push = k * k * cw * 2.2;
          ox = (dx / (dd || 1)) * push;
          oy = (dy / (dd || 1)) * push;
          a = Math.min(1, a + k * 0.55);
          if (k > 0.12 && k < 0.32 && Math.random() < 0.35) ch = rnd(); // the scrambling ring at the lens edge
          active = true;
        }
      }
      if (e.warm > 0.03) {
        if (Math.random() < 0.5) ch = rnd();
        a = Math.min(1, a + e.warm * 0.4);
        e.warm *= 0.86;
        active = true;
      } else e.warm = 0;
      if (!active) continue;
      if (settled) ctx.clearRect(e.x, e.y, cw, chH); // erase the cached glyph under a moving one
      ctx.fillStyle = `rgba(237,237,237,${a.toFixed(3)})`;
      ctx.fillText(ch, e.x + ox, e.y + oy);
    }
  };

  let lastFrame = 0;
  const loop = (now) => {
    if (!visible) return void (running = false);
    if (now - lastFrame >= 32) (lastFrame = now), frame(now); // ~30 fps is plenty for glyphs
    requestAnimationFrame(loop);
  };
  const kick = () => {
    if (!running && visible && !env.reduced) (running = true), requestAnimationFrame(loop);
  };

  img.onload = () => layout();
  if (img.complete && img.naturalWidth) layout();
  document.fonts?.ready.then(layout);
  new ResizeObserver(() => layout()).observe(canvas);
  new IntersectionObserver(([en]) => ((visible = en.isIntersecting), visible && kick())).observe(canvas);
  if (env.reduced) return;
  ScrollTrigger.create({
    trigger: canvas,
    start: "top 75%",
    onEnter: () => ((revealT0 = performance.now()), (settledAt = revealT0 + 1650), kick()),
    onLeaveBack: () => ((revealT0 = -1), frame(performance.now())),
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
