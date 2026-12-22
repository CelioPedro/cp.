// Renders each project's mockup from the studio page: a still (WebP, large and small) and a seamless loop
// (MP4 H.264, large and small), into public/work/. Needs the dev server running (npm run dev) and Playwright + ffmpeg.
// Run: bun studio/render.ts [slug]
import { mkdirSync, rmSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const PW = process.env.PW_MODULE || "playwright";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const { chromium } = await import(PW);

const BASE = process.env.STUDIO_URL || "http://localhost:5173/studio/";
const SLUGS = ["ambar", "tiutiu", "pirate", "hipocrates", "stickmind", "globalreuse"];
const FPS = 30, WRAP = 19; // WRAP: frames the studio takes to dissolve from the last recorded frame back to the first
// second of the loop used for each still: a moment where the intro has finished and the page looks its best
const STILL_S: Record<string, number> = { ambar: 1.28, tiutiu: 6.24, pirate: 1.28, hipocrates: 4.27, stickmind: 9.39, globalreuse: 20.03 };
// the page downloads a whole loop before playing it, so each one has a size budget: quality steps down until it fits
const BUDGET = { large: 3_100_000, small: 1_300_000 };
const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "public", "work");

const ff = (args: string[]) => {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
};

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const slug of SLUGS.filter((s) => !process.argv[2] || s === process.argv[2])) {
  const TMP = join(ROOT, ".reanimate", "studio", `_render-${slug}`); // one per project: several can render at once
  const frames = readdirSync(join(ROOT, ".reanimate", "studio", slug, "desktop")).length;
  const shot = async (w: number, h: number, ts: number[], dir: string, first = 0, step = 1) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(`${BASE}?slug=${slug}&w=${w}&h=${h}&frames=${frames}`);
    await page.waitForFunction(() => (window as any).studio, null, { timeout: 180000 }); // the device models load first
    await page.evaluate(() => (window as any).studio.ready);
    for (let i = first; i < ts.length; i += step) {
      await page.evaluate((t) => (window as any).studio.render(t), ts[i]);
      await page.locator("canvas").screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.png`) });
    }
    await page.close();
  };
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(join(TMP, "still"), { recursive: true });
  mkdirSync(join(TMP, "loop"), { recursive: true });

  // still: 1800 × 1333 (the card's 1.35:1), plus a 960 copy
  await shot(1800, 1334, [(STILL_S[slug] * FPS) / (frames + WRAP)], join(TMP, "still"));
  ff(["-i", join(TMP, "still", "0000.png"), "-c:v", "libwebp", "-quality", "86", join(OUT, `${slug}.webp`)]);
  ff(["-i", join(TMP, "still", "0000.png"), "-vf", "scale=960:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "84", join(OUT, `${slug}-sm.webp`)]);

  // loop: 1440 × 1066 at 30 fps, the recording once plus the dissolve; the phase never reaches 1, so the last
  // frame leads straight into the first
  const n = frames + WRAP;
  const ts = Array.from({ length: n }, (_, i) => i / n), TABS = 3; // the tabs share the frames between them
  await Promise.all(Array.from({ length: TABS }, (_, k) => shot(1440, 1066, ts, join(TMP, "loop"), k, TABS)));
  const enc = (scale: string, crf: number, budget: number, out: string) => {
    ff(["-framerate", String(FPS), "-i", join(TMP, "loop", "%04d.png"), "-vf", scale, "-c:v", "libx264", "-preset", "slow", "-crf", String(crf),
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
    if (statSync(out).size > budget && crf < 31) enc(scale, crf + 1, budget, out);
    else console.log(out.split(/[\\/]/).pop(), (statSync(out).size / 1e6).toFixed(2), "MB, crf", crf);
  };
  enc("scale=1440:1066", 24, BUDGET.large, join(OUT, `${slug}-loop.mp4`));
  enc("scale=960:710:flags=lanczos", 25, BUDGET.small, join(OUT, `${slug}-loop-sm.mp4`));
  console.log(slug, "done; data-start for the card video:", STILL_S[slug], "s");
}
await browser.close();
