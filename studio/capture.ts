// Records each project's live site as it scrolls, at a desktop and a phone viewport: a sequence of viewport frames
// (JPEG) that the mockup studio plays on the device screens. Output: .reanimate/studio/<slug>/<device>/0000.jpg …
// Run: bun studio/capture.ts [slug]   (needs Playwright; PW_MODULE can point at an install, see studio/README.md)
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const PW = process.env.PW_MODULE || "playwright";
const { chromium } = await import(PW);

export const SITES = [
  { slug: "pirate", url: "https://www.thepiratemax.com.br/" },
  { slug: "hipocrates", url: "https://celiopedro.github.io/Hip-crates/" },
  { slug: "stickmind", url: "https://celiopedro.github.io/FrontStickMind/" },
];
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const FRAMES = Number(process.env.FRAMES || 96); // frames on the way down; the loop plays them down and back up
const DEPTH = Number(process.env.DEPTH || 2.4); // how far to scroll, in viewport heights
const OUT = join(import.meta.dir, "..", ".reanimate", "studio");

const only = process.argv[2];
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const site of SITES.filter((s) => !only || s.slug === only)) {
  for (const [name, dev] of Object.entries(DEVICES)) {
    const dir = join(OUT, site.slug, name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ ...dev, reducedMotion: "no-preference", colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto(site.url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(3500); // intros, fonts, WebGL warm-up
    const max = await page.evaluate((d) => Math.min(document.documentElement.scrollHeight - innerHeight, innerHeight * d), DEPTH);
    for (let i = 0; i < FRAMES; i++) {
      const k = i / (FRAMES - 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // ease in-out over the whole move
      await page.mouse.wheel(0, 0);
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.round(e * max));
      await page.waitForTimeout(90);
      await page.screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 86 });
    }
    console.log(site.slug, name, "max", max, "frames", FRAMES);
    await ctx.close();
  }
}
await browser.close();
