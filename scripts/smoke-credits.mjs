// Targeted capture: advance to the credits end-scroller and let it rise into
// frame, confirming the slow climax actually renders content.
import puppeteer from "puppeteer-core";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const URL = process.env.SMOKE_URL || "http://localhost:4399/";
const shotDir = join(dirname(fileURLToPath(import.meta.url)), "..", "smoke-shots");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--window-size=1280,720"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.goto(URL, { waitUntil: "networkidle2", timeout: 30000 });
await sleep(700);
await page.keyboard.press("Enter"); // boot gate
await sleep(500);
for (let i = 0; i < 4; i++) {
  await page.keyboard.press("Space"); // -> indexer -> database -> status -> credits
  await sleep(2200); // must exceed the transition time or the press is ignored
}
await sleep(13000); // let the end-scroller climb into frame
await page.screenshot({ path: join(shotDir, "5-credits-late.png") });
await browser.close();
console.log("[smoke-credits] captured 5-credits-late.png");
