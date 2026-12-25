// 04 — Selected work: the header reveals as it scrolls in, then the project cards stack. Each card holds the screen
// while the next rises over it: the held card drifts up, its frame tips back and a shade falls over it. A card reveals
// its mockup, title and details as it arrives; hovering the mockup tilts it toward the pointer under a selection frame.
import { env, gsap, onFrame, view, pageTop, scrollToY, ScrollTrigger } from "./core.js";
import { SplitText } from "gsap/SplitText";
import { holdNav } from "./ui.js";

gsap.registerPlugin(SplitText);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function header(section) {
  const title = section.querySelector(".sec-title[data-split]");
  const eyebrow = section.querySelector(".eyebrow");
  const intro = section.querySelector(".work-intro");
  const index = section.querySelectorAll(".work-index li");
  if (env.reduced) return;
  const split = SplitText.create(title, { type: "lines,chars", linesClass: "split-line", charsClass: "split-ch" });
  const hide = () => {
    gsap.set(split.chars, { yPercent: 140 });
    gsap.set([eyebrow, intro, ...index], { opacity: 0, y: 18 });
  };
  const show = () =>
    gsap
      .timeline()
      .to(split.chars, { yPercent: 0, duration: 1.05, ease: "expo.out", stagger: 0.028 }, 0)
      .to(eyebrow, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out" }, 0)
      .to(intro, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out" }, 0.25)
      .to(index, { opacity: 1, y: 0, duration: 0.8, ease: "expo.out", stagger: 0.06 }, 0.35);
  hide();
  let tl = null;
  ScrollTrigger.create({
    trigger: title,
    start: "top 88%",
    onEnter: () => (tl?.kill(), (tl = show())),
    onLeaveBack: () => (tl?.kill(), hide()),
  });
}

export function initWork() {
  const section = document.getElementById("work");
  const stack = section?.querySelector(".wk-stack");
  if (!stack) return;
  header(section);
  const fine = env.finePointer && !env.reduced;
  const cards = Array.from(stack.querySelectorAll(".wk-item")).map((el) => {
    const q = (s) => el.querySelector(s);
    const title = q(".wk-title");
    const split = SplitText.create(title, { type: "words,chars", wordsClass: "wk-word", charsClass: "wk-ch" });
    const shade = document.createElement("i");
    shade.className = "wk-shade";
    shade.setAttribute("aria-hidden", "true");
    q(".wk-card-in").appendChild(shade);
    return {
      el, title, shade, split,
      inner: q(".wk-card-in"), frame: q(".wk-frame"), info: q(".wk-info"), media: q(".wk-media"), par: q(".wk-par"),
      dims: Array.from(el.querySelectorAll(".wk-dims b")),
      loop: q(".wk-loop"),
      chars: env.reduced ? [] : split.chars,
      rest: Array.from(el.querySelectorAll(".wk-n, .wk-spec, .wk-desc, .wk-ctas, .wk-tag")),
      shown: false, hover: false, tl: null, lastF: -1,
    };
  });
  const n = cards.length;

  // long titles shrink to fit their column
  const fit = (c) => {
    c.title.style.fontSize = "";
    const cs = getComputedStyle(c.info);
    const room = c.info.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let widest = 0;
    c.title.querySelectorAll(".wk-word").forEach((w) => (widest = Math.max(widest, w.offsetWidth)));
    if (widest > room && room > 0) c.title.style.fontSize = `${(parseFloat(getComputedStyle(c.title).fontSize) * (room / widest) * 0.98).toFixed(1)}px`;
  };
  const fitAll = () => cards.forEach(fit);
  fitAll();
  document.fonts?.ready.then(fitAll);
  addEventListener("resize", fitAll);

  const hide = (c) => {
    c.tl?.kill();
    c.tl = null;
    if (env.reduced) return;
    gsap.set(c.chars, { yPercent: 115 });
    gsap.set(c.rest, { opacity: 0, y: 18 });
    gsap.set(c.media, { clipPath: "inset(8% 6% 8% 6%)" });
  };
  const show = (c) => {
    if (env.reduced) return;
    c.tl?.kill();
    c.tl = gsap
      .timeline()
      .to(c.media, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.2, ease: "expo.out", clearProps: "clipPath" }, 0)
      .to(c.chars, { yPercent: 0, duration: 1.05, ease: "expo.out", stagger: 0.028 }, 0.08)
      .to(c.rest, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out", stagger: 0.07 }, 0.25);
  };
  cards.forEach(hide);

  // the mockup loop: loaded the first time its card arrives, playing only while the card is in view and uncovered
  const small = matchMedia("(max-width: 900px)").matches || navigator.connection?.saveData;
  const playLoop = (c, on) => {
    const v = c.loop;
    if (!v || env.reduced) return;
    c.playing = on;
    if (on) {
      if (!c.asked) {
        c.asked = true;
        const url = (small && v.dataset.srcSm) || v.dataset.src;
        // start on the frame the still shows, so the fade from still to video has no jump
        v.addEventListener("loadedmetadata", () => (v.currentTime = parseFloat(v.dataset.start) || 0), { once: true });
        v.addEventListener("playing", () => v.classList.add("is-on"), { once: true });
        // Cloudflare Pages ignores Range requests, which leaves a streamed video unable to seek: play it from memory
        fetch(url)
          .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
          .then((b) => URL.createObjectURL(b))
          .catch(() => url)
          .then((src) => {
            v.src = src;
            if (c.playing) v.play().catch(() => {});
          });
      } else if (v.src && v.paused) v.play().catch(() => {});
    } else if (!v.paused) v.pause();
  };

  // where each card's hold starts on the page
  let tops = [], h = innerHeight;
  const measure = () => {
    const top = pageTop(stack);
    h = cards[0] ? cards[0].el.offsetHeight : innerHeight;
    // each card holds the screen alone for `gap` before the next one starts rising over it
    const gap = cards[1] ? parseFloat(getComputedStyle(cards[1].el).marginTop) || 0 : 0;
    tops = cards.map((_, i) => top + i * (h + gap));
    tops.push(top + (n - 1) * (h + gap) + h + h * 0.35);
    lastY = -1;
  };
  let lastY = -1;
  ScrollTrigger.addEventListener("refresh", measure);
  measure();

  const cover = (c, f) => {
    c.lastF = f;
    c.inner.style.transform = f > 0 ? `translate3d(0, ${(-f * h * 0.5).toFixed(1)}px, 0)` : "";
    gsap.set(c.frame, { rotation: -4.5 * f, yPercent: -12 * f, force3D: true });
    c.shade.style.opacity = (f * 0.38).toFixed(3);
  };

  onFrame(() => {
    const y = view.y;
    if (y === lastY) return;
    lastY = y;
    for (let i = 0; i < n; i++) {
      const c = cards[i], at = tops[i], next = tops[i + 1];
      const enter = clamp01((y - (at - h)) / h);
      const covered = i < n - 1 ? clamp01((y - (next - h)) / h) : 0;
      const active = y > at - h && y < next;
      playLoop(c, active && covered < 0.9);
      if (!active && !c.hover) {
        if (c.shown && y < at - h * 0.6) (c.shown = false), hide(c);
        if (c.lastF !== 0 && y <= at - h && !env.reduced) cover(c, 0);
        continue;
      }
      if (!c.shown && enter > 0.1) (c.shown = true), show(c);
      if (c.shown && enter < 0.02) (c.shown = false), hide(c);
      if (env.reduced) continue;
      const f = Math.round(covered * 1000) / 1000;
      if (f !== c.lastF) cover(c, f);
      c.par.style.transform = `translate3d(0, ${((1 - enter) * 5 - covered * 3.4).toFixed(2)}%, 0)`;
    }
  });

  // hover: the mockup tilts toward the pointer under a selection frame that reads its size
  const readDims = (c) => {
    const r = c.frame.getBoundingClientRect();
    if (c.dims[0]) c.dims[0].textContent = String(Math.round(r.width));
    if (c.dims[1]) c.dims[1].textContent = String(Math.round(r.height));
  };
  cards.forEach((c) => {
    readDims(c);
    if (!fine) return;
    const ry = gsap.quickTo(c.frame, "rotationY", { duration: 0.8, ease: "power3" });
    const rx = gsap.quickTo(c.frame, "rotationX", { duration: 0.8, ease: "power3" });
    gsap.set(c.frame, { transformPerspective: 1400 });
    const setHover = (on) => {
      if (on === c.hover) return;
      c.hover = on;
      c.el.classList.toggle("is-hover", on);
      if (on) readDims(c);
    };
    c.el.querySelector(".wk-card").addEventListener("pointermove", (e) => {
      const r = c.frame.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      const inside = Math.abs(px) <= 0.5 && Math.abs(py) <= 0.5;
      setHover(inside || !!e.target?.closest?.(".wk-cta"));
      ry(inside ? px * 6 : 0);
      rx(inside ? -py * 5 : 0);
    });
    c.el.querySelector(".wk-card").addEventListener("pointerleave", () => (setHover(false), ry(0), rx(0)));
  });

  // the index jumps straight to a project's card
  section.querySelectorAll("[data-jump]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      holdNav();
      scrollToY(tops[parseInt(a.dataset.jump, 10)] ?? 0);
    }),
  );
}
