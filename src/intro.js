// The opening intro, made in code (it replaces the reference's video film). 5.6 s in two acts:
//   1. HELLO (0–1.85 s): guides draw in, a text box pops with a blinking caret, fills, the frame flips to the light
//      side and H-E-L-L-O fills letter by letter, then glitches out.
//   2. The stage plays the hero's own story on its own (1.85–5.6 s): NEXT GEN DEVELOPER rises as the bust moves
//      aside, the light side opens from the head and UI/UX DESIGNER comes up.
// At 5.6 s the frame goes flat and a selection box opens onto the hero, where I'M CÉLIO PEDRO scrambles in.
import { env, gsap, lockScroll, FILM_END } from "./core.js";
import { setFilmTime, glideFrom } from "./hud.js";

const SEEN = "cp-intro-seen";
const HELLO_END = 1.85;
export const introWanted = () => document.documentElement.classList.contains("intro-pending");
const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN, "1");
  } catch {}
};

// cut an element into horizontal bands and jitter them for a few frames
function glitchBands(el, { bands = 7, amp = 0.08, frames = 4 } = {}) {
  const r = el.getBoundingClientRect();
  const host = el.parentElement;
  if (!r.width || !r.height || !host) return Promise.resolve();
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:5";
  const hr = host.getBoundingClientRect();
  const slices = [];
  for (let i = 0; i < bands; i++) {
    const c = el.cloneNode(true);
    c.removeAttribute("id");
    Object.assign(c.style, { position: "absolute", margin: "0", left: `${r.left - hr.left}px`, top: `${r.top - hr.top}px`, width: `${r.width}px`, height: `${r.height}px`, transform: "none", opacity: "1" });
    c.style.clipPath = `inset(${(i / bands) * 100}% 0 ${100 - ((i + 1) / bands) * 100}% 0)`;
    layer.appendChild(c);
    slices.push(c);
  }
  host.appendChild(layer);
  const vis = el.style.visibility;
  el.style.visibility = "hidden";
  return new Promise((done) => {
    let n = 0;
    const step = () => {
      slices.forEach((c) => {
        const dx = Math.random() < 0.6 ? (Math.random() - 0.5) * 2 * amp * r.width : 0;
        c.style.transform = `translateX(${dx}px)`;
        c.style.opacity = Math.random() < 0.12 ? "0" : "1";
      });
      if (++n < frames) setTimeout(step, 33);
      else layer.remove(), (el.style.visibility = vis), done();
    };
    step();
  });
}

// act 1
function hello(tl) {
  const root = document.documentElement;
  const intro = document.querySelector(".intro");
  const box = intro.querySelector(".intro-box"), caret = intro.querySelector(".intro-caret");
  const guides = intro.querySelectorAll(".intro-guides i"), word = intro.querySelector(".intro-hello");
  const letters = Array.from(intro.querySelectorAll(".hello-svg tspan")), dot = intro.querySelector(".hello-dot");
  const reset = () => {
    intro.classList.remove("is-light");
    box.classList.remove("is-fill");
    box.style.display = "";
    guides.forEach((g) => (g.style.display = ""));
    letters.forEach((l) => l.classList.remove("is-on", "is-half"));
    gsap.set([guides, word], { opacity: 0 });
    gsap.set(box, { opacity: 0, scale: 0.2 });
    gsap.set(caret, { opacity: 0 });
    gsap.set(dot, { scale: 0 });
  };
  reset();
  root.classList.add("intro-hello-on");
  tl.to(guides, { opacity: 1, duration: 0.01 }, 0.1)
    .fromTo(box, { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.34, ease: "expo.out" }, 0.08)
    .set(caret, { opacity: 1 }, 0.34)
    .set(caret, { opacity: 0 }, 0.46)
    .set(caret, { opacity: 1 }, 0.58)
    .add(() => box.classList.add("is-fill"), 0.75)
    .to(box, { scale: 1.08, duration: 0.17, ease: "expo.out" }, 0.75)
    .add(() => {
      intro.classList.add("is-light");
      box.style.display = "none";
      guides.forEach((g) => (g.style.display = "none"));
    }, 0.92)
    .set(word, { opacity: 1 }, 0.92)
    .add(() => letters[0].classList.add("is-half"), 0.92)
    .add(() => (letters[0].classList.replace("is-half", "is-on"), letters[1].classList.add("is-on")), 1)
    .add(() => letters[2].classList.add("is-on"), 1.06)
    .add(() => letters[3].classList.add("is-on"), 1.12)
    .add(() => letters[4].classList.add("is-on"), 1.2)
    .fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.3, ease: "expo.out" }, 1.25)
    .add(() => glitchBands(word, { bands: 8, amp: 0.1, frames: 4 }), 1.72)
    .add(() => root.classList.remove("intro-hello-on"), HELLO_END);
}

// act 2: the stage tells the hero story on its own, then hands back
function story(tl, director) {
  const drive = { p: 0 };
  const t0 = HELLO_END;
  // the name is left out here: the hero it hands back to opens on I'M CÉLIO PEDRO
  drive.p = 0.04;
  tl.add(() => {
    director.intro(true);
    director.drive(0.04);
    director.stage.glitch(0.2);
  }, t0)
    .to(drive, { p: 0.3, duration: 1.4, ease: "power2.inOut", onUpdate: () => director.drive(drive.p) }, t0 + 0.05)
    .to(drive, { p: 0.6, duration: 0.9, ease: "power2.inOut", onUpdate: () => director.drive(drive.p) }, t0 + 2.15)
    .add(() => director.stage.glitch(0.14, 0.8), FILM_END - 0.14);
}

export function playIntro(directorReady, { replay = false } = {}) {
  const root = document.documentElement;
  const film = document.querySelector(".intro-film");
  const ui = film.querySelector(".intro-film-ui");
  const skipBtn = film.querySelector(".intro-film-skip");
  if (!replay && !introWanted()) {
    root.classList.add("intro-done");
    root.classList.remove("hud-film");
    setFilmTime(null);
    return Promise.resolve({ skipped: true });
  }
  root.classList.add("intro-pending", "intro-run");
  root.classList.remove("intro-done", "hud-film");
  lockScroll(true);
  setFilmTime(0);
  return new Promise(async (resolve) => {
    const clock = { t: 0 };
    const tl = gsap.timeline({ paused: true });
    tl.to(clock, { t: FILM_END, duration: FILM_END, ease: "none", onUpdate: () => setFilmTime(clock.t) }, 0);
    hello(tl);
    let director = null;
    let stopped = false, skipped = false;

    const stopInputs = () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onPointer);
      removeEventListener("wheel", skip);
      removeEventListener("touchstart", skip);
      skipBtn.removeEventListener("click", skip);
    };
    function finish() {
      if (stopped) return;
      stopped = true;
      stopInputs();
      tl.pause();
      const t = Math.min(clock.t, FILM_END);
      markSeen();
      root.classList.remove("intro-hello-on");
      film.style.background = "#0a0a0a";
      // the hero comes back to its resting state behind the flat frame
      director?.intro(false);
      director?.resetHero();
      root.classList.add("intro-done");
      root.classList.remove("intro-run");
      lockScroll(false);
      const handBack = () => (setFilmTime(null), glideFrom(t));
      if (env.reduced) {
        film.style.background = "";
        root.classList.remove("intro-pending");
        handBack();
        return resolve({ skipped });
      }
      gsap.to(ui, { autoAlpha: 0, duration: 0.18, ease: "power1.out", overwrite: true });
      const at = reveal(film, skipped, () => {
        root.classList.remove("intro-pending");
        gsap.set(ui, { clearProps: "opacity,visibility" });
        film.style.background = "";
      });
      gsap.delayedCall(at, () => resolve({ skipped }));
      gsap.delayedCall(at + (skipped ? 0.45 : 0.7), handBack);
    }
    const skip = () => ((skipped = true), finish());
    const onKey = (e) => e.key !== "Tab" && skip();
    const onPointer = (e) => !e.target.closest?.(".intro-film-ui") && skip();
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onPointer, { passive: true });
    addEventListener("wheel", skip, { passive: true });
    addEventListener("touchstart", skip, { passive: true });
    skipBtn.addEventListener("click", skip);
    tl.add(finish, FILM_END);

    // the HELLO waits for its typeface (at most 0.9 s); the stage has until the end of act 1 to be ready
    await Promise.race([document.fonts.load("900 100px Satoshi"), new Promise((r) => setTimeout(r, 900))]);
    if (stopped) return;
    directorReady.then((d) => {
      director = d;
      if (!d) return;
      if (tl.time() > HELLO_END) tl.seek(HELLO_END, false);
      story(tl, d);
    });
    if (!env.reduced) tl.play();
    else finish();
    // no stage (no WebGL): the intro ends after its first act
    directorReady.then((d) => !d && tl.add(finish, HELLO_END + 0.2));
  });
}

// the selection box: a quick pop to a small frame, then it opens to the whole screen while the intro layer keeps
// everything outside the box (an even-odd clip path)
function reveal(film, fast, done) {
  const W = innerWidth, H = innerHeight, m = Math.min(W, H);
  const box = document.createElement("div");
  box.className = "intro-reveal";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<i class="hd tl"></i><i class="hd tr"></i><i class="hd bl"></i><i class="hd br"></i><span class="intro-reveal-dims mono"><b>0</b> &times; <b>0</b></span>';
  document.body.appendChild(box);
  const nums = box.querySelectorAll("b"), dims = box.querySelector(".intro-reveal-dims");
  let clipOk = false;
  try {
    clipOk = CSS.supports("clip-path", "path(evenodd, 'M0 0H1V1H0Z')");
  } catch {}
  const s = { w: 0, h: 0 };
  const draw = () => {
    const x = (W - s.w) / 2, y = (H - s.h) / 2, f = (n) => n.toFixed(1);
    box.style.transform = `translate3d(${f(x)}px, ${f(y)}px, 0)`;
    box.style.width = `${f(s.w)}px`;
    box.style.height = `${f(s.h)}px`;
    nums[0].textContent = String(Math.round(s.w));
    nums[1].textContent = String(Math.round(s.h));
    if (clipOk) film.style.clipPath = `path(evenodd, 'M0 0H${W}V${H}H0Z M${f(x)} ${f(y)}H${f(x + s.w)}V${f(y + s.h)}H${f(x)}Z')`;
  };
  const small = Math.max(26, Math.min(64, m * 0.07));
  const k = fast ? 0.6 : 1, open = 0.4 * k;
  const tl = gsap.timeline({
    onComplete: () => {
      box.remove();
      film.style.clipPath = "";
      gsap.set(film, { clearProps: "opacity" });
      done();
    },
  });
  tl.to(s, { w: (small * W) / m, h: (small * H) / m, duration: 0.24 * k, ease: "back.out(2.4)", onUpdate: draw })
    .to(s, { w: W + 4, h: H + 4, duration: 1.05 * k, ease: "expo.inOut", onUpdate: draw }, open)
    .to(dims, { autoAlpha: 0, duration: 0.2, ease: "power1.out" }, open + 0.4 * k)
    .to(box, { opacity: 0, duration: 0.3, ease: "power1.out" }, open + 0.85 * k);
  if (!clipOk) tl.to(film, { opacity: 0, duration: 0.9 * k, ease: "power2.inOut" }, open);
  draw();
  return open;
}
