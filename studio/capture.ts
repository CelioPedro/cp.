// Records each project's live site from the moment it loads: the intro plays, then the page scrolls smoothly.
// The page runs on a virtual clock (reanimate's capture.ts): time only moves when a frame is taken, so every frame is
// exact at 30 fps, nothing is dropped and WebGL intros look as they do live. One run per site and viewport:
//   .reanimate/studio/<slug>/<desktop|phone>/0000.jpg …
// Run: bun studio/capture.ts [slug] [desktop|phone]   (REANIMATE: path to reanimate's scripts/, see studio/README.md)
import { mkdirSync, readdirSync, rmSync, renameSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";

const SKILL = process.env.REANIMATE || join(homedir(), ".claude", "skills", "reanimate", "scripts");
const FFMPEG = process.env.FFMPEG || join(SKILL, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");

// intro: how long the page plays before it scrolls; scroll: how long the scroll takes; depth: in viewport heights;
// phoneDepth: the depth on the phone, when its layout is much shorter or longer than the desktop one;
// tour: instead of one scroll, stops at chosen places: [arrives at (ms), depth, stays until (ms)]; phoneTour likewise;
// seconds: how long to record (default SECONDS)
// el: the element that scrolls, for pages that scroll a wrapper instead of the window (default: the window)
type Stop = [number, number, number];
type Site = { slug: string; url: string; intro: number; scroll: number; depth: number; phoneDepth?: number; el?: string; seconds?: number; tour?: Stop[]; phoneTour?: Stop[] };
export const SITES: Site[] = [
  { slug: "ambar", url: "https://celiopedro.github.io/shooter/", intro: 2600, scroll: 0, depth: 0, seconds: 23.4,
    // hero, before/after editor, services, process, recent work, stories, prices
    tour: [[4600, 1.06, 6200], [8300, 2.58, 9500], [11500, 3.98, 13000], [14900, 5.3, 16300], [18200, 6.75, 19400], [21600, 8.55, 23400]],
    phoneTour: [[4600, 1.02, 6200], [8300, 2.36, 9500], [11500, 3.3, 13000], [14900, 4.45, 16300], [18200, 5.2, 19400], [21600, 6.68, 23400]] },
  { slug: "tiutiu", url: "https://celiopedro.github.io/TiuTiu/", intro: 6600, scroll: 0, depth: 0, el: ".page", seconds: 26.4,
    // hero, the pinned text that fills in as it scrolls, products, the services path
    tour: [[8900, 1.5, 9100], [13300, 3.9, 13800], [15700, 4.88, 16800], [18700, 6, 20000], [23000, 8.6, 23300], [25600, 9.6, 26400]],
    phoneTour: [[8900, 0.84, 9100], [13300, 2.15, 13800], [15700, 2.98, 16800], [18700, 3.76, 19800], [23400, 8.95, 23700], [25600, 9.6, 26400]] },
  { slug: "pirate", url: "https://www.thepiratemax.com.br/", intro: 1800, scroll: 7200, depth: 2.6 },
  { slug: "hipocrates", url: "https://celiopedro.github.io/Hip-crates/", intro: 5000, scroll: 0, depth: 0, seconds: 22,
    // hero, headline beside the bust, specialities, medical lead, the team
    tour: [[6700, 0.6, 9800], [11600, 1.5, 13100], [15300, 3.2, 16900], [20200, 6.3, 22000]],
    phoneTour: [[6700, 0.4, 9800], [11600, 0.85, 13100], [15300, 1.1, 16900], [19000, 1.35, 22000]] },
  { slug: "stickmind", url: "https://celiopedro.github.io/FrontStickMind/", intro: 4600, scroll: 4400, depth: 2.4 },
  { slug: "globalreuse", url: "https://celiopedro.github.io/Global/globalreuse-proto/", intro: 4000, scroll: 0, depth: 0, seconds: 27,
    // hero, phrase and numbers, the four steps, services, then the 3D cycle: overview, truck, sorting, reuse
    tour: [[5600, 1, 7400], [8600, 2.2, 8600], [12200, 4.85, 12200], [13400, 4.97, 15000], [16300, 5.95, 17700], [19300, 7.4, 20900], [22300, 8.6, 23700], [25100, 9.8, 27000]],
    phoneTour: [[5600, 0.95, 7400], [8600, 1.6, 11400], [12800, 2.38, 15000], [16300, 3.2, 17700], [19300, 4.7, 20900], [22300, 5.9, 23700], [25100, 7.1, 27000]] },
];
const VIEWPORTS = { desktop: { size: "1440x900", scale: 1 }, phone: { size: "390x844", scale: 2 } };
export const SECONDS = 10, FPS = 30;
const OUT = join(import.meta.dir, "..", ".reanimate", "studio");

// runs inside the page on its own (virtual) clock: wait out the intro, then glide down with an ease in-out
const scroller = (intro: number, dur: number, depth: number, el?: string) => `(() => {
  const t0 = performance.now();
  const box = () => ${el ? `document.querySelector(${JSON.stringify(el)})` : "null"};
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const max = () => { const b = box(); return Math.min((b ? b.scrollHeight - b.clientHeight : document.documentElement.scrollHeight - innerHeight), innerHeight * ${depth}); };
  const step = () => {
    const t = performance.now() - t0;
    if (t > ${intro}) (box() || window).scrollTo(0, Math.round(ease(Math.min(1, (t - ${intro}) / ${dur})) * max()));
    if (t < ${intro + dur + 200}) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})()`;

// the same, but gliding from stop to stop
const tourer = (intro: number, tour: Stop[], el?: string) => `(() => {
  const t0 = performance.now(), tour = ${JSON.stringify(tour)};
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const step = () => {
    const t = performance.now() - t0;
    let from = 0, left = ${intro}, y = 0;
    for (const [at, depth, until] of tour) {
      if (t <= left) break;
      y = t >= at ? depth : from + (depth - from) * ease((t - left) / (at - left));
      from = depth; left = until;
    }
    if (t > ${intro}) (${el ? `document.querySelector(${JSON.stringify(el)})` : "null"} || window).scrollTo(0, Math.round(y * innerHeight));
    if (t <= ${tour[tour.length - 1][2]}) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})()`;

const [onlySlug, onlyDev] = process.argv.slice(2);
for (const site of SITES.filter((s) => !onlySlug || s.slug === onlySlug)) {
  for (const [dev, vp] of Object.entries(VIEWPORTS).filter(([d]) => !onlyDev || d === onlyDev)) {
    const dir = join(OUT, site.slug, dev), tmp = join(OUT, `_cap-${site.slug}-${dev}`);
    rmSync(tmp, { recursive: true, force: true });
    const tour = (dev === "phone" && site.phoneTour) || site.tour;
    const r = spawnSync(process.execPath, [join(SKILL, "capture.ts"), "--url", site.url, "--out", tmp, "--viewport", vp.size, "--scale", String(vp.scale),
      "--clock", "virtual", "--gpu", "hardware", "--trigger", "none", "--wait-before", "0", "--pre-roll", "0",
      "--pre-js", tour ? tourer(site.intro, tour, site.el) : scroller(site.intro, site.scroll, (dev === "phone" && site.phoneDepth) || site.depth, site.el), "--duration", String((site.seconds ?? SECONDS) * 1000), "--fps", String(FPS)], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`capture failed: ${site.slug} ${dev}`);
    // PNG frames → JPEG, numbered from 0
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const f = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", join(tmp, "frames", "%04d.png"), "-start_number", "0", "-q:v", "2", join(dir, "%04d.jpg")]);
    if (f.status !== 0) throw new Error(String(f.stderr));
    console.log(site.slug, dev, readdirSync(dir).length, "frames");
    rmSync(tmp, { recursive: true, force: true });
  }
}
