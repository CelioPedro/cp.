// The hero's big type is drawn into a 2D canvas, uploaded as a texture and composited in the stage's final pass
// (white on the dark side, ink inside the silhouette). Each line animates per glyph: scramble, rise, fade, drop, type.
export const ACCENT = "#a3a3a3";

const hash = (n) => {
  const t = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return t - Math.floor(t);
};

export class TypeLayer {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.items = new Map();
    this.dirty = true;
    this.partial = false;
    this.rows = null;
    this.band = null;
    this.full = true;
    this.dpr = 1;
    this.caretPhase = true;
  }
  resize(w, h, dpr) {
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.items.forEach((it) => (it._k = undefined));
    this.dirty = this.full = true;
  }
  layout(list) {
    const next = new Map();
    for (const src of list) {
      const prev = this.items.get(src.id);
      const it = Object.assign({ p: 0, out: 0 }, src);
      if (prev) {
        for (const k of Object.keys(prev)) if (k.startsWith("_")) it[k] = prev[k];
        it.p = src.p ?? prev.p;
        it.out = src.out ?? prev.out;
      }
      it._k = undefined;
      next.set(it.id, it);
    }
    this.items = next;
    this.dirty = this.full = true;
  }
  get(id) {
    return this.items.get(id);
  }
  set(id, patch) {
    const it = this.items.get(id);
    if (!it) return;
    for (const k in patch)
      if (it[k] !== patch[k]) {
        this.mark(it);
        Object.assign(it, patch);
        this.dirty = true;
        this.mark(it);
        return;
      }
  }
  tickCaret(on) {
    if (on === this.caretPhase) return;
    this.caretPhase = on;
    for (const it of this.items.values()) if (it.caret && it.p > 0) (this.dirty = true), this.mark(it);
  }
  reach(it) {
    const base = it.y + (it.dy ?? 0), s = it.size;
    const top = base - s * (it.mode === "drop" ? 1.95 : 1.1) - 2;
    let bottom = base + s * 0.35 + 4;
    if (it.box) bottom = Math.max(bottom, base + s * 0.07 + Math.max(16, s * 0.13) + 6);
    return [top, bottom];
  }
  mark(it) {
    if (!this.partial || !(it.p > 1e-4 && it.out < 0.9999)) return;
    const [a, b] = this.reach(it);
    this.band = this.band ? [Math.min(this.band[0], a), Math.max(this.band[1], b)] : [a, b];
  }
  font(it) {
    return it.family === "mono"
      ? `${it.weight ?? 500} ${it.size}px "JetBrains Mono", ui-monospace, monospace`
      : `${it.weight ?? 900} ${it.size}px Satoshi, "Helvetica Neue", Arial, sans-serif`;
  }
  measure(it) {
    const key = `${it.text}|${it.size}|${it.weight}|${it.family}|${it.track}`;
    if (it._k === key) return;
    const c = this.ctx;
    c.font = this.font(it);
    const track = (it.track ?? 0) * it.size;
    const gx = [];
    for (let i = 0; i < it.text.length; i++) gx.push(c.measureText(it.text.slice(0, i)).width + i * track);
    it._gx = gx;
    it._w = c.measureText(it.text).width + Math.max(0, it.text.length - 1) * track;
    const m = c.measureText("H");
    it._cap = m.actualBoundingBoxAscent || it.size * 0.7;
    const seed = it.id.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0);
    it._s1 = it.text.split("").map((_, i) => hash(seed + i * 3.1));
    it._s2 = it.text.split("").map((_, i) => hash(seed * 1.7 + i * 5.3));
    // the tallest glyph (accents such as É rise above the cap height)
    it._asc = Math.max(it._cap, c.measureText(it.text).actualBoundingBoxAscent || 0);
    it._k = key;
  }
  fit(text, width, o = {}) {
    const probe = { id: "_fit", text, size: 100, x: 0, y: 0, p: 1, out: 0, weight: o.weight, track: o.track, family: o.family };
    this.measure(probe);
    return (width / (probe._w || 1)) * 100;
  }
  bounds(id) {
    const it = this.items.get(id);
    if (!it) return null;
    this.measure(it);
    const w = it._w;
    const x0 = it.align === "center" ? it.x - w / 2 : it.align === "right" ? it.x - w : it.x;
    return { x0, x1: x0 + w, top: it.y - it._cap, base: it.y, w, cap: it._cap };
  }
  draw() {
    if (!this.dirty) return false;
    this.dirty = false;
    const c = this.ctx;
    const band = this.partial && !this.full ? this.band : null;
    if (this.partial && !this.full && !band) return false;
    this.band = null;
    this.full = false;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (band) {
      const d = this.dpr, W = this.canvas.width;
      const y0 = Math.max(0, Math.floor(band[0] * d));
      const y1 = Math.min(this.canvas.height, Math.ceil(band[1] * d));
      if (y1 <= y0) return false;
      c.save();
      c.clearRect(0, y0, W, y1 - y0);
      c.beginPath();
      c.rect(0, y0, W, y1 - y0);
      c.clip();
      c.setTransform(d, 0, 0, d, 0, 0);
      c.textBaseline = "alphabetic";
      for (const it of this.items.values()) {
        const [a, b] = this.reach(it);
        if (b >= band[0] && a <= band[1]) this.drawItem(it);
      }
      c.restore();
      this.rows = [y0, y1];
      return true;
    }
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.textBaseline = "alphabetic";
    for (const it of this.items.values()) this.drawItem(it);
    this.rows = null;
    return true;
  }
  drawItem(it) {
    if (!(it.p > 1e-4 && it.out < 0.9999)) return;
    this.measure(it);
    const c = this.ctx, text = it.text, n = text.length, gx = it._gx, w = it._w;
    const x = (it.align === "center" ? it.x - w / 2 : it.align === "right" ? it.x - w : it.x) + (it.dx ?? 0);
    const y = it.y + (it.dy ?? 0);
    const mode = it.mode ?? "scramble";
    const dim = it.dim ?? 1;
    c.font = this.font(it);
    c.fillStyle = it.accent ? ACCENT : "#ffffff";
    const passes = it.smear ? 5 : 1;
    for (let pass = 0; pass < passes; pass++) {
      const off = it.smear ? (pass / (passes - 1) - 0.5) * it.smear : 0;
      c.globalAlpha = dim * (it.smear ? (pass === Math.floor(passes / 2) ? 0.55 : 0.22) : 1);
      if (mode === "fade") c.globalAlpha *= it.p * (1 - it.out);
      for (let i = 0; i < n; i++) {
        const ch = text[i];
        if (ch === " ") continue;
        let dy = 0, visible = true, clip = false;
        if (mode === "scramble") visible = it.p >= 0.999 || it.p > it._s1[i] * 0.82;
        else if (mode === "drop") {
          const st = 0.5 / Math.max(1, n);
          const k = Math.min(1, Math.max(0, it.p * (1 + st * n) - st * i));
          const e = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k);
          visible = k > 0;
          dy = -(1 - e) * it.size * 0.95;
        } else if (mode === "rise") {
          const st = 0.35 / Math.max(1, n);
          const k = Math.min(1, Math.max(0, it.p * (1 + st * n) - st * i));
          dy = (1 - (k >= 1 ? 1 : 1 - Math.pow(2, -9 * k))) * it.size * 0.92;
          clip = true;
          visible = k > 0;
        } else if (mode === "type") visible = i < Math.round(it.p * n);
        if (it.out > 0) {
          if (it.exit === "rise") {
            const st = 0.35 / Math.max(1, n);
            const k = Math.min(1, Math.max(0, it.out * (1 + st * n) - st * i));
            dy -= k * k * k * it.size * 0.98;
            clip = true;
            if (k >= 1) visible = false;
          } else if (it.out > (1 - it._s2[i]) * 0.9) visible = false;
        }
        if (!visible) continue;
        if (clip) {
          c.save();
          c.beginPath();
          c.rect(x + gx[i] - it.size * 0.1 + off, y - it._cap - it.size * 0.25, it.size * 1.2, it._cap + it.size * 0.42);
          c.clip();
          c.fillText(ch, x + gx[i] + off, y + dy);
          c.restore();
        } else c.fillText(ch, x + gx[i] + off, y + dy);
      }
    }
    c.globalAlpha = dim;
    const settled = it.p >= 0.98 && it.out <= 0.01;
    if (it.period && settled) {
      const s = it.size * 0.15;
      c.fillStyle = ACCENT;
      c.fillRect(x + w + it.size * 0.05, y - s, s, s);
    }
    if (it.caret && this.caretPhase && it.out <= 0.01) {
      const at = mode === "type" ? Math.round(it.p * n) : n;
      const cx = x + (at >= n ? w + it.size * 0.06 : gx[at] ?? 0);
      c.fillStyle = ACCENT;
      c.fillRect(cx, y - it._cap * 1.02, Math.max(2, it.size * 0.06), it._cap * 1.12);
    }
    if (it.underline && it.underline > 0.001) {
      c.fillStyle = "#ffffff";
      c.fillRect(x - it.size * 0.03, y + it.size * 0.12, (w + it.size * 0.06) * Math.min(1, it.underline), Math.max(3, it.size * 0.034));
    }
    if (it.box && settled) {
      // the selection box with corner ticks and its caption, like a design tool's text frame
      const pad = it.size * 0.07, tick = Math.max(10, it.size * 0.08);
      const L = x - pad, R = x + w + pad, T = y - it._asc - pad, B = y + pad * 0.9;
      c.strokeStyle = "rgba(255,255,255,.85)";
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(L, T + tick); c.lineTo(L, T); c.lineTo(L + tick, T);
      c.moveTo(R - tick, T); c.lineTo(R, T); c.lineTo(R, T + tick);
      c.moveTo(L, B - tick); c.lineTo(L, B); c.lineTo(L + tick, B);
      c.moveTo(R - tick, B); c.lineTo(R, B); c.lineTo(R, B - tick);
      c.stroke();
      if (it.caption) {
        c.font = `500 ${Math.max(9, Math.min(12, it.size * 0.055))}px "JetBrains Mono", ui-monospace, monospace`;
        c.globalAlpha = 0.75;
        c.fillStyle = "#ffffff";
        c.fillText(it.caption, L, B + Math.max(16, it.size * 0.13));
      }
    }
    c.globalAlpha = 1;
  }
}
