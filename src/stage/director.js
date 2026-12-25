// Scroll choreography of the hero: the identity chapter is pinned, and its progress drives the type, the silhouette's
// position, the ring, the camera and the circular wipe to the light side.
import { env, clamp, range, easeInOutCubic, view, onFrame, pageTop, ScrollTrigger, gsap, pick } from "../core.js";
import { setHudLight, setChapterOverride } from "../hud.js";
import { sound } from "../sound.js";
import { Stage } from "./stage.js";

// HEAD_X: head centre as a fraction of the picture width; HEAD_K: requested head width / plane width
const SIL_ASPECT = 2418 / 2402, HEAD_X = 0.558, HEAD_K = 0.456;
// a silhouette box from where its head should sit: horizontal centre (fraction of width), top, and width
function silBox(st, cx, top, w) {
  const asp = st.W / st.H;
  const a = w / HEAD_K, planeH = a / SIL_ASPECT;
  return { x: ((cx - 0.5) * asp - HEAD_X * a + 0.0496 * a) / asp + 0.5, top, h: planeH * 0.8335 };
}

// the hero copy
const FIRST = "CÉLIO", LAST = "PEDRO", NAME = `${FIRST} ${LAST}`;

function layout(st) {
  const W = st.W, H = st.H, type = st.type;
  const portrait = H > W * 1.05, asp = W / H;
  if (!portrait) {
    const name = type.fit(NAME, W * 0.72);
    const x = W * 0.134, base = H * 0.6;
    const ng = Math.min(type.fit("DESENVOLVEDOR", W * 0.8), type.fit("WEB E MOBILE", W * 0.74));
    const ad = type.fit("DESIGNER UI/UX", W * 0.85);
    return {
      portrait,
      silId: silBox(st, 0.4885, 0.1, 0.6),
      silNext: silBox(st, 0.8, 0.5, 0.32),
      silDisc: silBox(st, 0.5375, 0.065, 0.72),
      idItems: [
        { id: "im", text: "EU SOU", size: name * 0.2, x: x + name * 0.03, y: base - name * 0.83, mode: "fade", exit: "rise" },
        { id: "n1", text: NAME, size: name, x, y: base, mode: "scramble", exit: "rise", box: true, caption: `[ 02 / ${NAME} ]`, track: -0.012 },
      ],
      ngItems: [
        { id: "g1", text: "DESENVOLVEDOR", size: ng, x: W * 0.05, y: H * 0.45, mode: "rise", exit: "rise", track: -0.012 },
        { id: "g2", text: "WEB E MOBILE", size: ng, x: W * 0.16, y: H * 0.45 + ng * 0.78, mode: "rise", exit: "rise", period: true, track: -0.012 },
      ],
      adItems: [{ id: "a1", text: "DESIGNER UI/UX", size: ad, x: W * 0.075, y: H * 0.64, mode: "rise", track: -0.012 }],
    };
  }
  const n = Math.min(type.fit(FIRST, W * 0.8), type.fit(LAST, W * 0.84));
  const f = Math.min(type.fit("DESENVOLVEDOR", W * 0.82), type.fit("WEB E MOBILE", W * 0.82));
  const r = type.fit("DESIGNER", W * 0.84);
  const o = H * 0.43;
  return {
    portrait,
    silId: silBox(st, 0.6, 0.19, 0.66 * asp),
    silNext: silBox(st, 0.7, 0.62, 0.36 * asp),
    silDisc: silBox(st, 0.6, 0.28, 0.72 * asp),
    idItems: [
      { id: "im", text: "EU SOU", size: n * 0.22, x: W * 0.08 + n * 0.03, y: o - n * 0.86, mode: "fade", exit: "rise" },
      { id: "n1", text: FIRST, size: n, x: W * 0.08, y: o, mode: "scramble", exit: "rise", track: -0.012 },
      { id: "n2", text: LAST, size: n, x: W * 0.08, y: o + n * 0.84, mode: "scramble", exit: "rise", track: -0.012 },
    ],
    ngItems: [
      { id: "g1", text: "DESENVOLVEDOR", size: f, x: W * 0.07, y: H * 0.36, mode: "rise", exit: "rise", track: -0.012 },
      { id: "g2", text: "WEB E MOBILE", size: f, x: W * 0.07, y: H * 0.36 + f * 0.84, mode: "rise", exit: "rise", period: true, track: -0.012 },
    ],
    adItems: [
      { id: "a1", text: "DESIGNER", size: r, x: W * 0.5, y: H * 0.52, align: "center", mode: "rise", track: -0.012 },
      { id: "a2", text: "UI/UX", size: r, x: W * 0.5, y: H * 0.52 + r * 0.84, align: "center", mode: "rise", track: -0.012 },
    ],
  };
}

// resting spin of the tool ring in rad/s (reference: 0.42, about 15 s a turn; ours turns about a third slower)
const RING_SPEED = 0.28;
const stageState = (sil) => ({ sil, silA: 1, ringA: 1, ringR: 0.47, ringSpeed: RING_SPEED, floorA: 0, gridA: 0.045, dolly: 0, pitch: 0, yaw: 0, fade: 1, tile: 0.82 });
const lerpBox = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, top: a.top + (b.top - a.top) * k, h: a.h + (b.h - a.h) * k });
const ids = (list) => list.map((i) => i.id);

export async function createDirector() {
  const canvas = document.getElementById("stage");
  // the reference turns the stage off on software renderers; ?gl forces it on
  const probe = document.createElement("canvas").getContext("webgl2");
  if (!probe) throw new Error("WebGL2 unavailable");
  const dbg = probe.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(dbg ? probe.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : probe.getParameter(probe.RENDERER));
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  if (!/[?&]gl\b/.test(location.search) && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) throw new Error(`software renderer (${renderer})`);

  const st = new Stage(canvas, stageState({ x: 0.156, top: 0.073, h: 0.927 }));
  await st.init();
  let L = layout(st);
  st.to(stageState(L.silId), true);
  const root = document.documentElement;
  const markShort = () => root.classList.toggle("hero-short", L.portrait && st.W <= 760 && st.H <= 640);
  markShort();
  const type = st.type;

  // the HTML hero line is redrawn in the type layer so it inverts over the silhouette like the big type
  const lineEl = document.querySelector("#identity .hero-intro");
  const heroLines = () => {
    if (!lineEl || !lineEl.offsetWidth) return [];
    let left = 0, top = 0, el = lineEl;
    while (el && !el.classList.contains("pin")) (left += el.offsetLeft), (top += el.offsetTop), (el = el.offsetParent);
    const cs = getComputedStyle(lineEl);
    const fs = parseFloat(cs.fontSize) || 20, lh = parseFloat(cs.lineHeight) || fs * 1.16;
    const lines = lineEl.innerHTML.split(/<br\s*\/?>/i).map((h) => {
      const d = document.createElement("div");
      d.innerHTML = h;
      return (d.textContent || "").trim();
    }).filter(Boolean);
    const center = cs.textAlign === "center";
    return lines.map((text, i) => ({
      id: `hl${i}`, text, family: "display", weight: 500, size: fs,
      x: center ? left + lineEl.offsetWidth / 2 : left, y: top + lh * i + lh / 2 + fs * 0.35,
      mode: "fade", exit: "rise", track: -0.018, ...(center ? { align: "center" } : {}),
    }));
  };
  let lineItems = [];
  const relayout = () => {
    lineItems = heroLines();
    type.layout([...L.idItems, ...L.ngItems, ...L.adItems, ...lineItems]);
  };
  relayout();
  root.classList.add("hero-line-gl");

  const identity = document.getElementById("identity");
  const work = document.getElementById("work");
  const disc = identity.querySelector(".discipline");
  const heroUi = identity.querySelector(".hero-ui");
  const tags = Array.from(disc.querySelectorAll(".discipline-tags li"));
  let workTop = 0, workEnd = 0;
  let entered = false, p = 0, enterK = 0;
  // while the intro plays it drives the progress itself; the scroll's progress waits in scrollP
  let introMode = false, scrollP = 0;
  const enter = { k: 0 };
  let chapter = "", heroLight = false, wipeK = 0, pastHero = false, ringUp = true, ticked = 0, discOn = false;

  const updateLight = () => {
    const on = wipeK > 0.55 && view.y < workTop - view.h * 0.5;
    if (on !== heroLight) (heroLight = on), setHudLight(on, true);
  };

  function apply() {
    const W = st.W, rm = env.reduced;
    const idOut = rm ? (p > 0.25 ? 1 : 0) : range(p, 0.04, 0.15);
    const ngIn = rm ? (p > 0.25 && p < 0.5 ? 1 : 0) : range(p, 0.155, 0.28);
    const ngOut = rm ? (p >= 0.5 ? 1 : 0) : range(p, 0.37, 0.45);
    const adIn = rm ? (p >= 0.5 ? 1 : 0) : range(p, 0.47, 0.59);
    for (const id of ids(L.idItems)) type.set(id, { p: entered ? enterK : 0, out: idOut });
    const lineOut = rm ? (p > 0.1 ? 1 : 0) : range(p, 0.01, 0.07);
    for (const id of ids(lineItems)) type.set(id, { p: entered && !introMode ? Math.max(0, enterK * 1.4 - 0.4) : 0, out: lineOut });
    for (const id of ids(L.ngItems)) type.set(id, { p: ngIn, out: ngOut });
    for (const id of ids(L.adItems)) type.set(id, { p: adIn, out: 0 });

    const toNext = rm ? (p > 0.25 ? 1 : 0) : easeInOutCubic(range(p, 0.04, 0.32));
    const toDisc = rm ? (p >= 0.5 ? 1 : 0) : easeInOutCubic(range(p, 0.35, 0.55));
    const ringLift = rm ? 1 - toNext : 1 - easeInOutCubic(range(p, 0.14, 0.32));
    const ringA = rm ? 1 - toDisc : 1 - range(p, 0.33, 0.41);
    const mid = toNext * (1 - toDisc);
    const sil = lerpBox(lerpBox(L.silId, L.silNext, toNext), L.silDisc, toDisc);
    st.to({
      sil, silA: 1, ringA,
      ringY: (L.portrait ? (W >= 600 ? 0.33 : 0.25) : 0.14) * ringLift,
      ringR: 0.47 + 0.04 * toNext,
      ringSpeed: RING_SPEED + 0.35 * mid,
      tile: 0.82 + 0.18 * toNext,
      pitch: rm ? 0 : 0.16 * mid,
      dolly: rm ? 0 : 0.42 * mid,
      yaw: rm ? 0 : -0.1 * mid,
      floorA: rm ? 0 : Math.min(1, mid * 1.6),
      gridA: 0.045 * (1 - mid * 0.6),
      fade: 1,
    }, true);

    // the light side opens as a circle from the head, then the whole frame flips
    const wipe = rm ? (p >= 0.5 ? 1 : 0) : range(p, 0.35, 0.53);
    if (wipe <= 0) st.setWipe(0, 0, 0), st.setInvert(0);
    else if (wipe >= 1) st.setWipe(0, 0, 0), st.setInvert(1);
    else {
      const c = st.silPoint(0.36, 0.27, sil);
      const far = Math.hypot(Math.max(c.x, W - c.x), Math.max(c.y, st.HR - c.y));
      st.setInvert(0);
      st.setWipe(c.x, c.y, Math.pow(wipe, 1.7) * far * 1.02);
    }
    wipeK = wipe;
    updateLight();

    const ch = p >= (rm ? 0.5 : 0.47) ? "03" : "";
    if (ch !== chapter) (chapter = ch), setChapterOverride(ch ? { num: "03", name: "DISCIPLINA" } : null);
    const dp = rm ? (p >= 0.5 ? 1 : 0) : range(p, 0.57, 1.063);
    heroUi.style.setProperty("--hp", p.toFixed(4));
    disc.style.setProperty("--dp", dp.toFixed(4));
    const on = dp > 0;
    if (on !== discOn) (discOn = on), disc.classList.toggle("is-on", on);
    const up = ringA > 0.5;
    if (up !== ringUp) (ringUp = up), entered && sound.run(6, { rise: up, gap: up ? 0.055 : 0.045 });
    const lit = tags.filter((_, i) => dp * 9 - i * 1.125 - 2.4 > 0).length;
    if (lit > ticked) for (let i = ticked; i < lit; i++) setTimeout(() => sound.ui("tick", 0.85, Math.pow(2, (i * 3) / 12), true), (i - ticked) * 70);
    ticked = lit;
    const past = p > 0.2;
    if (past !== pastHero) (pastHero = past), identity.classList.toggle("is-past-hero", past);
  }

  // scroll progress → choreography progress, with three short holds where a beat rests (0.3, 0.6, 0.97)
  const pin = identity.querySelector(".pin");
  const runLength = () => Math.max(1, identity.offsetHeight - 2 * (env.touch ? pin.offsetHeight : innerHeight));
  const holds = [0.3, 0.6, 0.97], hold = 0.18, total = 1 + holds.length * hold, head = (0.3 * 135) / 230;
  const remap = (t) => {
    if (t < head) return (t / head) * 0.3;
    const u = 0.3 + ((t - head) / (1 - head)) * (total - 0.3);
    let used = 0;
    for (const h of holds) {
      const at = h + used;
      if (u < at) return u - used;
      if (u < at + hold) return h;
      used += hold;
    }
    return Math.min(1, u - used);
  };
  ScrollTrigger.create({
    trigger: identity, start: "top top", end: () => `+=${runLength()}`, invalidateOnRefresh: true,
    onUpdate: (s) => ((scrollP = remap(s.progress)), !introMode && ((p = scrollP), apply())),
    onRefresh: (s) => ((scrollP = remap(s.progress)), !introMode && ((p = scrollP), apply())),
  });
  const measureWork = () => ((workTop = pageTop(work)), (workEnd = workTop + work.offsetHeight));
  ScrollTrigger.addEventListener("refresh", measureWork);
  measureWork();

  // where the page is relative to the stage: the hero scene, covered by the work section, or the ambient corridor below
  let where = null;
  const zone = () => {
    const y = view.y;
    return y < workTop - 1 ? "scene" : y + view.h <= workEnd + 1 ? "covered" : "ambient";
  };
  let closed = false;
  const updateClosed = () => {
    const c = where === "scene" && wipeK >= 1;
    if (c !== closed) (closed = c), root.classList.toggle("hero-closed", c);
  };
  const updateZone = () => {
    const z = zone();
    if (z === where) return;
    const was = where;
    where = z;
    if (z === "scene") {
      st.setActive(true);
      if (st.mode !== "scene") st.setMode("scene", 0, was ? 0 : 0.6);
      apply();
    } else if (z === "covered") {
      st.setActive(false);
      setHudLight(false, true);
      heroLight = false;
      setChapterOverride(null);
      chapter = "";
    } else {
      st.setInvert(0);
      st.setWipe(0, 0, 0);
      setHudLight(false, true);
      heroLight = false;
      setChapterOverride(null);
      chapter = "";
      if (st.mode !== "ambient") st.setMode("ambient", 1, 0.9);
      st.setActive(true);
    }
  };
  const holdsSet = new Set();
  let held = false, paused = false;
  onFrame((time, dtMs) => {
    if (held) return;
    updateZone();
    if (where === "scene") updateLight();
    updateClosed();
    st.frame(Math.min(dtMs, 50) / 1000, dtMs / 1000);
  });

  // brushing the name with the pointer glitches it
  if (env.finePointer && !env.reduced) {
    let inside = false, last = 0;
    addEventListener("pointermove", (e) => {
      if (where !== "scene" || p > 0.04 || !entered) return void (inside = false);
      let hit = false;
      for (const id of ids(L.idItems).filter((i) => i !== "im")) {
        const b = type.bounds(id);
        if (b && e.clientX >= b.x0 && e.clientX <= b.x1 && e.clientY >= b.top && e.clientY <= b.base) {
          hit = true;
          break;
        }
      }
      if (hit && !inside && performance.now() - last > 900) st.glitch(0.16, 0.7), sound.ui("glitch", e.clientX / innerWidth), (last = performance.now());
      inside = hit;
    }, { passive: true });
  }

  st.setActive(true);
  if (st.ready) root.classList.add("stage-ready");
  let key = st.viewportKey(), rt = 0;
  const onResize = () => {
    if (env.touch) {
      const k = st.viewportKey();
      if (k === key) return;
      key = k;
    }
    st.resize();
    L = layout(st);
    markShort();
    relayout();
    measureWork();
    apply();
  };
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(onResize, 160);
  });

  return {
    stage: st,
    pause(on) {
      paused = on;
      if (on) st.setActive(false);
      else (where = null), updateZone(), st.invalidate(3);
    },
    hold(name, on) {
      on ? holdsSet.add(name) : holdsSet.delete(name);
      const h = holdsSet.size > 0;
      if (h === held) return;
      held = h;
      if (h) return void st.setActive(false);
      if (paused) return;
      st.mouse.sx = st.mouse.x;
      st.mouse.sy = st.mouse.y;
      if (zone() !== where) return void updateZone();
      st.setActive(where !== "covered");
      if (where === "scene") apply();
      st.invalidate(3);
    },
    // the name scrambles in with a glitch as the stage first appears
    intro(on) {
      introMode = on;
      if (!on) p = scrollP;
      apply();
    },
    drive(v) {
      p = v;
      apply();
    },
    // back to the resting hero, the name not yet in (the next enterHero scrambles it in again)
    resetHero() {
      gsap.killTweensOf(enter);
      entered = false;
      enterK = 0;
      p = scrollP;
      apply();
    },
    enterHero(instant = false) {
      if (entered) return;
      entered = true;
      if (instant || env.reduced) return void ((enterK = 1), apply());
      st.glitch(0.2);
      gsap.fromTo(enter, { k: 0 }, { k: 1, duration: 1.1, delay: 0.15, ease: "power2.out", onUpdate: () => ((enterK = enter.k), apply()) });
    },
  };
}

export { pick };
