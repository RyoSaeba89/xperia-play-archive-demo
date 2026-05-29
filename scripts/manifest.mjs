// Auto-discovers the bundled tracker modules in public/assets/music and writes
// a manifest.json the runtime can fetch (browsers cannot list directories).
// Runs automatically before `dev` and `build` so dropping new .mod/.xm/.it
// files into the folder is enough to include them - no hardcoded paths.
import { readdirSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const musicDir = join(root, "..", "public", "assets", "music");

const SUPPORTED = /\.(mod|xm|it)$/i;

let files = [];
try {
  files = readdirSync(musicDir)
    .filter((f) => SUPPORTED.test(f))
    .filter((f) => {
      try {
        return statSync(join(musicDir, f)).isFile();
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.localeCompare(b));
} catch (e) {
  console.warn(`[manifest] could not read ${musicDir}:`, e.message);
}

const outPath = join(musicDir, "manifest.json");
writeFileSync(outPath, JSON.stringify(files, null, 0));
console.log(`[manifest] indexed ${files.length} tracker module(s) -> ${outPath}`);
