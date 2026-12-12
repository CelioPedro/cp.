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
// el: the element that scrolls, for pages that scroll a wrapper instead of the window (default: the window)
export const SITES = [
  { slug: "ambar", url: "https://celiopedro.github.io/shooter/", intro: 1800, scroll: 6400, depth: 2.8 },
  { slug: "tiutiu", url: "https://celiopedro.github.io/TiuTiu/", intro: 5800, scroll: 4000, depth: 4.6, el: ".page" },
  { slug: "pirate", url: "https://www.thepiratemax.com.br/", intro: 1800, scroll: 7200, depth: 2.6 },
  { slug: "hipocrates", url: "https://celiopedro.github.io/Hip-crates/", intro: 4200, scroll: 4800, depth: 2.2 },
  { slug: "stickmind", url: "https://celiopedro.github.io/FrontStickMind/", intro: 4600, scroll: 4400, depth: 2.4 },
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

const [onlySlug, onlyDev] = process.argv.slice(2);
for (const site of SITES.filter((s) => !onlySlug || s.slug === onlySlug)) {
  for (const [dev, vp] of Object.entries(VIEWPORTS).filter(([d]) => !onlyDev || d === onlyDev)) {
    const dir = join(OUT, site.slug, dev), tmp = join(OUT, "_cap");
    rmSync(tmp, { recursive: true, force: true });
    const r = spawnSync(process.execPath, [join(SKILL, "capture.ts"), "--url", site.url, "--out", tmp, "--viewport", vp.size, "--scale", String(vp.scale),
      "--clock", "virtual", "--gpu", "hardware", "--trigger", "none", "--wait-before", "0", "--pre-roll", "0",
      "--pre-js", scroller(site.intro, site.scroll, site.depth, site.el), "--duration", String(SECONDS * 1000), "--fps", String(FPS)], { stdio: "inherit" });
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
