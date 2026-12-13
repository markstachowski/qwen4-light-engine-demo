/* Review/screenshot harness — drives the running dev server with headless Chrome. */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const OUT = "shots";
mkdirSync(OUT, { recursive: true });

/* Chrome on this host blocks DevTools remote debugging; Edge headless with
   software WebGL is used instead (see handoff notes). */
const CDP = process.env.CDP_URL || "http://127.0.0.1:9444";
const browser = await chromium.connectOverCDP(CDP);

const errors = [];
async function newPage(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, ...opts });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[console] ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  return { ctx, page };
}

async function settle(page, ms = 1600) {
  await page.waitForSelector("body.loaded", { timeout: 20000 });
  await page.waitForTimeout(ms);
}

const url = "http://localhost:5173/?review=1";

/* ---------- desktop ---------- */
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await page.goto(url, { waitUntil: "networkidle" });
  await settle(page, 2200);
  await page.screenshot({ path: `${OUT}/01-desktop-hero.png` });

  // anatomy
  await page.evaluate(() => document.querySelector("#anatomy").scrollIntoView());
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/02-anatomy.png` });

  // exploded
  await page.click("#explode-toggle");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/03-anatomy-exploded.png` });

  // reassemble before inspection shots
  await page.click("#explode-toggle");
  await page.waitForTimeout(1500);

  // instrument chapter (assembled)
  await page.evaluate(() => document.querySelector("#instrument").scrollIntoView());
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/04-instrument-chalk.png` });

  // macro preset + graphite + aperture max
  await page.click('[data-preset="macro"]');
  await page.waitForTimeout(1200);
  await page.click('[data-finish="graphite"]');
  await page.fill('#aperture', '100');
  await page.dispatchEvent('#aperture', 'input');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/05-instrument-macro-graphite-open.png` });

  // aperture min + profile + oxide
  await page.fill('#aperture', '0');
  await page.dispatchEvent('#aperture', 'input');
  await page.click('[data-preset="profile"]');
  await page.click('[data-finish="oxide"]');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/06-instrument-profile-oxide-closed.png` });

  // closed-iris macro detail
  await page.click('[data-finish="chalk"]');
  await page.click('[data-preset="macro"]');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/16-macro-iris-closed.png` });
  await page.fill('#aperture', '50');
  await page.dispatchEvent('#aperture', 'input');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/17-macro-iris-mid.png` });

  // explode while exploded-finish, then reassemble
  await page.click('[data-finish="chalk"]');
  await page.click("#explode-toggle-2");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/07-instrument-exploded.png` });
  await page.click("#explode-toggle-2");
  await page.waitForTimeout(400);
  await page.click("#explode-toggle-2"); // reverse midway
  await page.waitForTimeout(300);
  await page.click("#explode-toggle-2");
  await page.waitForTimeout(1500);
  const expState = await page.evaluate(() => ({
    exploded: window.__oblique.store.get().exploded,
    p: window.__oblique.explodeP,
    pressed: document.querySelector("#explode-toggle-2").getAttribute("aria-pressed"),
  }));
  console.log("explode toggle-state:", JSON.stringify(expState));

  // keyboard operation of the configuration
  await page.focus("#aperture");
  const apBefore = await page.evaluate(() => window.__oblique.store.get().aperture);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const apAfter = await page.evaluate(() => window.__oblique.store.get().aperture);
  console.log("keyboard aperture:", apBefore, "->", apAfter);
  await page.keyboard.press("Tab");
  const focusAfter = await page.evaluate(() => (document.activeElement && document.activeElement.id) || document.activeElement.tagName);
  console.log("focus after aperture slider:", focusAfter);

  // reset
  await page.click("#reset");
  await page.waitForTimeout(1500);
  const afterReset = await page.evaluate(() => {
    const s = window.__oblique.store.get();
    return { finish: s.finish, aperture: s.aperture, exploded: s.exploded, paused: s.motionPaused, preset: s.preset, p: window.__oblique.explodeP };
  });
  console.log("after reset:", JSON.stringify(afterReset));
  await page.screenshot({ path: `${OUT}/08-after-reset.png` });

  // edition + dialog
  await page.evaluate(() => document.querySelector("#edition").scrollIntoView());
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/09-edition.png` });
  await page.click("#view-edition");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/10-dialog.png` });
  await page.click("#copy-json");
  await page.waitForTimeout(400);
  const status = await page.textContent("#dialog-status");
  console.log("copy status:", status);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const dialogOpen = await page.evaluate(() => document.querySelector("#edition-dialog").open);
  console.log("dialog open after Escape:", dialogOpen);

  // keyboard focus visibility sample
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.screenshot({ path: `${OUT}/11-focus.png` });
  await ctx.close();
}

/* ---------- mobile ---------- */
{
  const { ctx, page } = await newPage({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await settle(page, 2200);
  await page.screenshot({ path: `${OUT}/12-mobile-hero.png` });
  await page.evaluate(() => document.querySelector("#instrument").scrollIntoView());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/13-mobile-instrument.png` });
  await page.evaluate(() => document.querySelector("#anatomy").scrollIntoView());
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/14-mobile-anatomy.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log("mobile horizontal overflow px:", overflow);
  await ctx.close();
}

/* ---------- fallback + reduced motion ---------- */
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await page.goto("http://localhost:5173/?review=1&nogl=1", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const fbVisible = await page.evaluate(() => !document.querySelector("#fallback").hidden);
  console.log("fallback visible with nogl=1:", fbVisible);
  await page.evaluate(() => document.querySelector("#fallback").scrollIntoView());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/18-fallback.png` });
  await ctx.close();
}
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("http://localhost:5173/?review=1", { waitUntil: "networkidle" });
  await settle(page, 1800);
  const st = await page.evaluate(() => {
    const s = window.__oblique.store.get();
    return { paused: s.motionPaused, reduced: s.reducedMotion };
  });
  console.log("reduced-motion state:", JSON.stringify(st));
  await page.screenshot({ path: `${OUT}/19-reduced-hero.png` });
  await ctx.close();
}

/* ---------- tablet ---------- */
{
  const { ctx, page } = await newPage({ width: 768, height: 1024 });
  await page.goto(url, { waitUntil: "networkidle" });
  await settle(page, 2000);
  await page.screenshot({ path: `${OUT}/15-tablet-hero.png` });
  await ctx.close();
}

console.log(errors.length ? `CONSOLE/PAGE ERRORS (${errors.length}):\n` + errors.slice(0, 12).join("\n") : "no console or page errors");
process.exit(0);
