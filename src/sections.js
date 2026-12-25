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
  const hide = () => (gsap.set(split.chars, { yPercent: 140 }), gsap.set(extra, { opacity: 0, y: 18 }));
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


// About portrait: an editorial photo in the same language as the work cards. It opens from an inset crop as it
// arrives, drifts a little with the scroll, and on hover tilts toward the pointer under a frame that reads its size.
function aboutPortrait() {
  const frame = document.querySelector(".ab-frame");
  const media = frame?.querySelector(".ab-media"), photo = frame?.querySelector(".ab-photo");
  if (!frame || !media || !photo) return;
  const dims = frame.querySelectorAll(".ab-dims b");
  const readDims = () => {
    const r = frame.getBoundingClientRect();
    if (dims[0]) dims[0].textContent = String(Math.round(r.width));
    if (dims[1]) dims[1].textContent = String(Math.round(r.height));
  };
  readDims();
  addEventListener("resize", readDims);
  if (env.reduced) return;
  const hide = () => (gsap.set(media, { clipPath: "inset(12% 10% 12% 10%)" }), gsap.set(photo, { scale: 1.18 }));
  hide();
  let tl = null;
  ScrollTrigger.create({
    trigger: frame,
    start: "top 80%",
    onEnter: () => {
      tl?.kill();
      tl = gsap
        .timeline()
        .to(media, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "expo.out" }, 0)
        .to(photo, { scale: 1.06, duration: 1.8, ease: "expo.out" }, 0);
    },
    onLeaveBack: () => (tl?.kill(), hide()),
  });
  // a slow drift inside the frame while the section scrolls
  gsap.fromTo(photo, { yPercent: -3 }, { yPercent: 3, ease: "none", scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true } });
  if (!env.finePointer) return;
  gsap.set(frame, { transformPerspective: 1200 });
  const ry = gsap.quickTo(frame, "rotationY", { duration: 0.8, ease: "power3" });
  const rx = gsap.quickTo(frame, "rotationX", { duration: 0.8, ease: "power3" });
  frame.addEventListener("pointerenter", () => (frame.classList.add("is-hover"), readDims()));
  frame.addEventListener("pointermove", (e) => {
    const r = frame.getBoundingClientRect();
    ry(((e.clientX - r.left) / r.width - 0.5) * 7);
    rx(-((e.clientY - r.top) / r.height - 0.5) * 6);
  });
  frame.addEventListener("pointerleave", () => (frame.classList.remove("is-hover"), ry(0), rx(0)));
}

export function initSections() {
  document.querySelectorAll("#services .sec-head, #about .sec-head, #contact .ct-in").forEach(titleReveal);
  manifesto();
  reveals();
  marquee();
  aboutPortrait();
  footer();
}
