// Small interface behaviours of the hero: focus brackets cycling over the sub-labels, letter-swap hovers,
// magnetic buttons with a directional fill, and the crosshair cursor that snaps to whatever it can act on.
import { env, gsap, onFrame, pick, scrollToY, pageTop, view, ScrollTrigger } from "./core.js";
import { sound } from "./sound.js";

const inView = (el, cb) => {
  const io = new IntersectionObserver((es) => cb(es.some((e) => e.isIntersecting)));
  io.observe(el);
  return () => io.disconnect();
};

export function trueFocus(el, { pause = 1.1 } = {}) {
  const items = Array.from(el.children).filter((c) => !c.classList.contains("tf-frame"));
  if (items.length < 2) return;
  el.classList.add("tf");
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  if (env.reduced) return void el.classList.add("tf-static");
  const frame = document.createElement("span");
  frame.className = "tf-frame";
  frame.setAttribute("aria-hidden", "true");
  for (const c of ["tl", "tr", "bl", "br"]) {
    const i = document.createElement("i");
    i.className = `tf-c tf-${c}`;
    frame.appendChild(i);
  }
  el.appendChild(frame);
  let at = -1, hovering = false, timer = 0;
  const focus = (i, instant = false) => {
    at = i;
    items.forEach((it, j) => it.classList.toggle("is-focus", j === i));
    const t = items[i];
    gsap.to(frame, { x: t.offsetLeft, y: t.offsetTop, width: t.offsetWidth, height: t.offsetHeight, duration: instant ? 0 : 0.5, ease: "power3.out", overwrite: true });
  };
  items.forEach((it, i) => {
    it.addEventListener("pointerenter", () => ((hovering = true), focus(i)));
    it.addEventListener("pointerleave", () => (hovering = false));
  });
  inView(el, (on) => {
    clearInterval(timer);
    if (!on) return;
    if (at < 0) focus(0, true);
    timer = setInterval(() => !hovering && !document.hidden && focus((at + 1) % items.length), (0.5 + pause) * 1000);
  });
  addEventListener("resize", () => at >= 0 && focus(at, true));
}

export function letterSwap(root = document) {
  if (env.reduced || !env.finePointer) return;
  root.querySelectorAll("[data-swap]:not([data-swap-done])").forEach((el) => {
    el.dataset.swapDone = "1";
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    (el.closest("a, button") || el).classList.add("swap-host");
    const wrap = document.createElement("span");
    wrap.className = "swap";
    wrap.setAttribute("aria-hidden", "true");
    Array.from(text).forEach((ch, i) => {
      const ls = document.createElement("span");
      ls.className = "ls";
      ls.style.setProperty("--i", String(i));
      const f = document.createElement("span");
      f.className = "ls-f";
      f.textContent = ch === " " ? " " : ch;
      const b = document.createElement("span");
      b.className = "ls-b";
      b.textContent = f.textContent;
      ls.append(f, b);
      wrap.appendChild(ls);
    });
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    el.textContent = "";
    el.append(sr, wrap);
  });
}

export function magnetic(root = document) {
  if (env.reduced || !env.finePointer) return;
  root.querySelectorAll("[data-magnetic]:not([data-magnetic-done])").forEach((el) => {
    el.dataset.magneticDone = "1";
    const pull = parseFloat(el.dataset.magnetic || "") || 0.3;
    const qx = gsap.quickTo(el, "x", { duration: 0.55, ease: "power3" });
    const qy = gsap.quickTo(el, "y", { duration: 0.55, ease: "power3" });
    let r = null;
    el.addEventListener("pointerenter", () => (gsap.set(el, { x: 0, y: 0 }), (r = el.getBoundingClientRect())));
    el.addEventListener("pointermove", (e) => r && (qx((e.clientX - (r.left + r.width / 2)) * pull), qy((e.clientY - (r.top + r.height / 2)) * pull)));
    el.addEventListener("pointerleave", () => ((r = null), gsap.to(el, { x: 0, y: 0, duration: 1, ease: "elastic.out(1, 0.4)", overwrite: true })));
  });
}

// buttons fill from the side the pointer came in from
export function buttonFill(root = document) {
  root.querySelectorAll(".btn:not([data-fill-done])").forEach((b) => {
    b.dataset.fillDone = "1";
    const side = (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--fo", e.clientX < r.left + r.width / 2 ? "0%" : "100%");
    };
    b.addEventListener("pointerenter", side);
    b.addEventListener("pointerleave", side);
  });
}

export function cursor() {
  if (!env.finePointer) return;
  const root = document.documentElement;
  const dot = document.querySelector(".cursor"), tag = dot.querySelector(".cursor-tag");
  const sel = document.querySelector(".cursor-sel"), dims = sel.querySelector(".cs-dims");
  const label = document.querySelector(".cursor-label"), labelText = label.querySelector("b");
  root.classList.add("has-cursor");
  dot.style.opacity = "0";
  label.style.opacity = "0";
  let x = innerWidth / 2, y = innerHeight / 2, lx = x, ly = y, seen = false, mode = "", target = null, onTile = false, lastTag = "", moved = true, lastMove = 0, labelW = -1, lastDims = "", down = false;
  const box = { x: 0, y: 0, w: 0, h: 0 };
  const labelFor = (el) =>
    el.dataset.cursor || (el.classList.contains("sound-toggle") ? (root.classList.contains("sound-on") ? "Desligar som" : "Ligar som") : el.getAttribute("target") === "_blank" ? "Abrir" : "Ir");
  const modeFor = (el) => {
    if (el.hasAttribute("data-cursor-none")) return "";
    if (el.dataset.cursor) return "label";
    const r = el.getBoundingClientRect();
    return r.width * r.height > innerWidth * innerHeight * 0.18 ? "" : "snap";
  };
  const update = (force = false) => {
    const hitEl = document.elementFromPoint(x, y);
    const el = hitEl?.closest?.("a, button, [data-cursor], summary, label");
    pick.domBusy = !!el;
    const tile = !el && !!pick.rect;
    if (el === target && tile === onTile && !force) return;
    const had = !!target || onTile;
    target = el;
    onTile = tile;
    const m = el ? modeFor(el) : tile ? "snap" : "";
    mode = m;
    dot.classList.toggle("is-snap", m === "snap");
    dot.classList.toggle("is-label", m === "label");
    label.classList.toggle("is-on", m === "label");
    sel.classList.toggle("is-on", m === "snap");
    if (m === "label" && el) (labelText.textContent = labelFor(el)), (labelW = -1);
    if (m === "snap" && !had) Object.assign(box, { x: x - 6, y: y - 6, w: 12, h: 12 });
    if ((el || tile) && !had && performance.now() - lastMove < 120) sound.ui("hover", x / innerWidth);
  };
  pick.onChange = () => seen && update(true);
  addEventListener("pointermove", (e) => {
    x = e.clientX;
    y = e.clientY;
    lastMove = performance.now();
    if (!seen) (lx = x), (ly = y), (seen = true), (dot.style.opacity = "1"), (label.style.opacity = "1");
    moved = true;
    update();
  }, { passive: true });
  let st = 0, lastScroll = 0;
  document.addEventListener("scroll", () => {
    if (!seen) return;
    const now = performance.now();
    if (now - lastScroll > 100) (lastScroll = now), update();
    clearTimeout(st);
    st = setTimeout(update, 90);
  }, { passive: true, capture: true });
  addEventListener("pointerleave", () => ((dot.style.opacity = "0"), (label.style.opacity = "0"), sel.classList.remove("is-on")));
  addEventListener("pointerenter", () => seen && ((dot.style.opacity = "1"), (label.style.opacity = "1"), mode === "snap" && sel.classList.add("is-on")));
  addEventListener("pointerdown", (e) => {
    dot.classList.add("is-down");
    sel.classList.add("is-down");
    down = true;
    if (e.target?.closest?.("a, button, [data-cursor]")) sound.ui("click", x / innerWidth);
  }, { passive: true });
  addEventListener("pointerup", () => (dot.classList.remove("is-down"), sel.classList.remove("is-down"), (down = false)), { passive: true });
  const recheck = () => [80, 600, 1400].forEach((ms) => setTimeout(() => seen && update(true), ms));
  addEventListener("click", recheck);
  let still = false;
  onFrame(() => {
    if (moved) (dot.style.transform = `translate3d(${x}px, ${y}px, 0)`), (moved = false);
    const k = env.reduced ? 1 : 0.24;
    lx += (x - lx) * k;
    ly += (y - ly) * k;
    if (labelW < 0) labelW = label.offsetWidth;
    const tx = lx + 18 + labelW > innerWidth - 8 ? lx - 18 - labelW : lx + 18;
    label.style.transform = `translate3d(${tx.toFixed(1)}px, ${(ly + 16).toFixed(1)}px, 0)`;
    const s = performance.now() - lastMove > 900;
    if (s !== still) (still = s), dot.classList.toggle("is-still", s);
    if (mode !== "snap") {
      const t = `X ${String(Math.round(x)).padStart(4, "0")}  Y ${String(Math.round(y)).padStart(4, "0")}`;
      if (t !== lastTag) (tag.textContent = t), (lastTag = t);
      return;
    }
    let r;
    if (onTile) {
      if (!pick.rect) return void update(true);
      r = { left: pick.rect.x, top: pick.rect.y, width: pick.rect.w, height: pick.rect.h };
    } else {
      if (!target || !target.isConnected) return void update(true);
      r = target.getBoundingClientRect();
    }
    const pad = (r.height < 40 ? 6 : 8) - (down ? 3 : 0);
    const minH = (target?.closest(".nav") ? 42 : 30) - (down ? 6 : 0);
    const bx = r.left - pad, bw = r.width + pad * 2;
    let by = r.top - pad, bh = r.height + pad * 2;
    if (bh < minH) (by -= (minH - bh) / 2), (bh = minH);
    const e = env.reduced ? 1 : 0.28;
    box.x += (bx - box.x) * e;
    box.y += (by - box.y) * e;
    box.w += (bw - box.w) * e;
    box.h += (bh - box.h) * e;
    sel.style.transform = `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`;
    sel.style.width = `${box.w.toFixed(1)}px`;
    sel.style.height = `${box.h.toFixed(1)}px`;
    const d = `${Math.round(r.width)} × ${Math.round(r.height)}`;
    if (d !== lastDims) (dims.textContent = d), (lastDims = d);
  });
}

// the nav and the HUD readouts step aside while you scroll down and come back on the way up (or near the top edge);
// the scrims darken once the page passes the hero
let navHidden = false, navHiddenAt = 0, navHold = 0;
export function setNavHidden(on) {
  if (on === navHidden) return;
  navHidden = on;
  navHiddenAt = performance.now();
  document.documentElement.classList.toggle("nav-hidden", on);
}
export const navHiddenLong = () => navHidden && performance.now() - navHiddenAt > 350;
export function holdNav(ms = 1800) {
  navHold = performance.now() + ms;
  setNavHidden(false);
}
export function navAutoHide() {
  const root = document.documentElement;
  let nearTop = false, lastY = view.y, acc = 0, workTop = 0, pastTop = false, pastBottom = false;
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    nearTop = e.clientY < 110;
    if (nearTop) setNavHidden(false);
  }, { passive: true });
  const measure = () => {
    const w = document.getElementById("work");
    workTop = w ? pageTop(w) : 0;
  };
  ScrollTrigger.addEventListener("refresh", measure);
  measure();
  onFrame(() => {
    const y = view.y, d = y - lastY;
    lastY = y;
    const left = workTop - y;
    const pt = left < 96, pb = left < view.h - 80;
    if (pt !== pastTop) (pastTop = pt), root.classList.toggle("past-top", pt);
    if (pb !== pastBottom) (pastBottom = pb), root.classList.toggle("past-bottom", pb);
    if (performance.now() < navHold) return void (acc = 0);
    if (y < view.h * 0.6) setNavHidden(false);
    else if (env.touch) {
      if (d) acc = d > 0 === acc > 0 ? acc + d : d;
      if (acc > 24 && !nearTop) setNavHidden(true);
      else if (acc < -24) setNavHidden(false);
    } else if (d > 3 && !nearTop) setNavHidden(true);
    else if (d < -6) setNavHidden(false);
  });
}

// nav links and CTAs glide to their section (sections other than the hero are placeholders for now)
export function navLinks() {
  document.querySelectorAll("[data-go]").forEach((a) =>
    a.addEventListener("click", (e) => {
      const t = document.getElementById(a.dataset.go) || document.getElementById("work");
      if (!t) return;
      e.preventDefault();
      holdNav();
      scrollToY(pageTop(t));
    }),
  );
  document.querySelectorAll("[data-scrollto]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      scrollToY(parseFloat(a.dataset.scrollto || "0"));
    }),
  );
}
