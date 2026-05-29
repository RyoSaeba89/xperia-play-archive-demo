// Headless runtime smoke test: loads the built app in Edge, passes the boot
// gate, walks a few scenes and screenshots them, failing on any console error
// or page exception. Validates the parser, scene init, WebGL CRT pipeline and
// the audio worklet load path end to end.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const URL = process.env.SMOKE_URL || "http://localhost:4399/";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = join(root, "smoke-shots");
mkdirSync(shotDir, { recursive: true });

const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--autoplay-policy=no-user-gesture-required",
    "--window-size=1280,720",
  ],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });

  page.on("console", (m) => {
    const t = m.type();
    if (t === "error" || t === "warning") {
      errors.push(`[console.${t}] ${m.text()}`);
    }
  });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  page.on("requestfailed", (r) =>
    errors.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`),
  );

  await page.goto(URL, { waitUntil: "networkidle2", timeout: 30000 });

  // Pass the boot gate with a key the Input router ignores (so we don't also
  // advance the scene). Then let the boot scene play.
  await sleep(800);
  await page.keyboard.press("Enter");
  await sleep(3500);
  await page.screenshot({ path: join(shotDir, "1-boot.png") });

  // Walk forward through the reel.
  const labels = ["2-indexer", "3-database", "4-status", "5-credits", "6-final"];
  for (const label of labels) {
    await page.keyboard.press("Space");
    await sleep(2600);
    await page.screenshot({ path: join(shotDir, label + ".png") });
  }

  // Probe live runtime state.
  const state = await page.evaluate(() => ({
    fatal: document.getElementById("fatal")?.style.display || "none",
    bootHidden: document.getElementById("boot")?.classList.contains("hidden"),
    glLost: (() => {
      const c = document.getElementById("output");
      const gl = c?.getContext?.("webgl2");
      return gl ? gl.isContextLost() : "no-context";
    })(),
  }));
  console.log("[smoke] runtime state:", JSON.stringify(state));

  if (state.fatal !== "none") errors.push("FATAL overlay is visible");
  if (state.glLost === "no-context") errors.push("WebGL2 context missing");
} finally {
  await browser.close();
}

console.log(`[smoke] captured screenshots -> ${shotDir}`);
if (errors.length) {
  console.error(`[smoke] ${errors.length} issue(s):`);
  for (const e of [...new Set(errors)]) console.error("  - " + e);
  process.exit(1);
}
console.log("[smoke] OK - no console errors or page exceptions.");
