// Renders each project's mockup from the studio page: a still (WebP, large and small) and a seamless loop
// (MP4 H.264, large and small), into public/work/. Needs the dev server running (npm run dev) and Playwright + ffmpeg.
// Run: bun studio/render.ts [slug]
import { mkdirSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const PW = process.env.PW_MODULE || "playwright";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const { chromium } = await import(PW);

const BASE = process.env.STUDIO_URL || "http://localhost:5173/studio/";
const SLUGS = ["pirate", "hipocrates", "stickmind"];
// first usable captured frame per project (Stick Mind types its headline in after load)
const FROM: Record<string, number> = { stickmind: 22 };
const SECONDS = 8, FPS = 30;
const STILL_T = Number(process.env.STILL_T || 0); // loop phase used for the still (0 = top of the page)
const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "public", "work");
const TMP = join(ROOT, ".reanimate", "studio", "_render");

const ff = (args: string[]) => {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
};

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const slug of SLUGS.filter((s) => !process.argv[2] || s === process.argv[2])) {
  const frames = readdirSync(join(ROOT, ".reanimate", "studio", slug, "desktop")).length;
  const shot = async (w: number, h: number, ts: number[], dir: string) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(`${BASE}?slug=${slug}&w=${w}&h=${h}&frames=${frames}&from=${FROM[slug] || 0}`);
    await page.evaluate(() => (window as any).studio.ready);
    for (let i = 0; i < ts.length; i++) {
      await page.evaluate((t) => (window as any).studio.render(t), ts[i]);
      await page.locator("canvas").screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.png`) });
    }
    await page.close();
  };
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(join(TMP, "still"), { recursive: true });
  mkdirSync(join(TMP, "loop"), { recursive: true });

  // still: 1800 × 1333 (the card's 1.35:1), plus a 960 copy
  await shot(1800, 1334, [STILL_T], join(TMP, "still"));
  ff(["-i", join(TMP, "still", "0000.png"), "-c:v", "libwebp", "-quality", "86", join(OUT, `${slug}.webp`)]);
  ff(["-i", join(TMP, "still", "0000.png"), "-vf", "scale=960:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "84", join(OUT, `${slug}-sm.webp`)]);

  // loop: 1440 × 1066 at 30 fps; the phase never reaches 1, so the last frame leads straight into the first
  const n = SECONDS * FPS;
  await shot(1440, 1066, Array.from({ length: n }, (_, i) => i / n), join(TMP, "loop"));
  const enc = (scale: string, crf: number, out: string) =>
    ff(["-framerate", String(FPS), "-i", join(TMP, "loop", "%04d.png"), "-vf", scale, "-c:v", "libx264", "-preset", "slow", "-crf", String(crf),
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
  enc("scale=1440:1066", 24, join(OUT, `${slug}-loop.mp4`));
  enc("scale=960:710:flags=lanczos", 25, join(OUT, `${slug}-loop-sm.mp4`));
  console.log(slug, "done");
}
await browser.close();
