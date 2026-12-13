/* quick iris/aperture probe: macro view at three aperture settings */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const OUT = "shots";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.connectOverCDP(process.env.CDP_URL || "http://127.0.0.1:9444");
const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:5173/?review=1", { waitUntil: "networkidle" });
await page.waitForSelector("body.loaded");
await page.evaluate(() => document.querySelector("#instrument").scrollIntoView());
await page.waitForTimeout(1200);
for (const [name, a] of [
  ["p-closed", 0],
  ["p-mid", 0.5],
  ["p-open", 1],
]) {
  await page.evaluate((ap) => {
    const w = window.__oblique;
    w.store.set({ aperture: ap, preset: "macro", manual: true });
  }, a);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x: 0, y: 60, width: 700, height: 700 } });
}
console.log("probe done");
process.exit(0);
