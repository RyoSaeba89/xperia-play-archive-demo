// Generates public/icon.png procedurally (no native deps): a phosphor-green play
// triangle on a dark CRT field with scanlines and a glow. Used as the window /
// taskbar icon for the packaged executable.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const S = 256;
const root = dirname(fileURLToPath(import.meta.url));
// public/icon.png  -> bundled into web/ and served at runtime as /icon.png
// <root>/icon.png  -> resolved by `neu build` (icon path is root-relative there)
const outPublic = join(root, "..", "public", "icon.png");
const outRoot = join(root, "..", "icon.png");

function edge(ax, ay, bx, by, px, py) {
  return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
}

// Play triangle vertices.
const Ax = S * 0.36, Ay = S * 0.27;
const Bx = S * 0.36, By = S * 0.73;
const Cx = S * 0.74, Cy = S * 0.5;

const data = Buffer.alloc(S * S * 4);
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    // base CRT-dark with subtle vertical green
    let r = 2, g = 9 + (y / S) * 10, b = 12;

    // radial vignette glow
    const dx = (x - S / 2) / (S / 2);
    const dy = (y - S / 2) / (S / 2);
    const d = Math.sqrt(dx * dx + dy * dy);
    const glow = Math.max(0, 1 - d) * 30;
    g += glow * 0.5;

    // play triangle (right-pointing)
    const d1 = edge(Ax, Ay, Bx, By, x, y);
    const d2 = edge(Bx, By, Cx, Cy, x, y);
    const d3 = edge(Cx, Cy, Ax, Ay, x, y);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    const inside = !(hasNeg && hasPos);
    if (inside) {
      r = 120;
      g = 255;
      b = 190;
    }

    // scanlines
    if (y % 3 === 0) {
      r *= 0.7;
      g *= 0.7;
      b *= 0.7;
    }

    // rounded border ring
    if (d > 0.93 && d < 0.99) {
      g = Math.min(255, g + 80);
    }

    data[i] = Math.min(255, r);
    data[i + 1] = Math.min(255, g);
    data[i + 2] = Math.min(255, b);
    data[i + 3] = d > 1.02 ? 0 : 255; // trim extreme corners
  }
}

// --- minimal PNG (RGBA, 8-bit) encoder ------------------------------------
function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  // 10,11,12 = compression/filter/interlace = 0

  // raw image with per-row filter byte 0
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, body) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, body])) >>> 0, 0);
  return Buffer.concat([len, typeBuf, body, crc]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const png = encodePng(S, S, data);
writeFileSync(outPublic, png);
writeFileSync(outRoot, png);

// Also emit a .ico (single 256x256 PNG-compressed entry, valid on Vista+) for
// the packaged executable's file icon.
const outIco = join(root, "..", "icon.ico");
const ico = encodeIco(png, S);
writeFileSync(outIco, ico);

// And stage icons for the Tauri build (CI / Rust-capable machines).
const tauriIcons = join(root, "..", "src-tauri", "icons");
mkdirSync(tauriIcons, { recursive: true });
writeFileSync(join(tauriIcons, "icon.png"), png);
writeFileSync(join(tauriIcons, "icon.ico"), ico);

console.log(`[icon] wrote ${outPublic}, ${outRoot}, ${outIco} and ${tauriIcons}`);

function encodeIco(pngBuf, size) {
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(1, 4); // image count
  // ICONDIRENTRY
  header.writeUInt8(size >= 256 ? 0 : size, 6); // width (0 => 256)
  header.writeUInt8(size >= 256 ? 0 : size, 7); // height
  header.writeUInt8(0, 8); // palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(pngBuf.length, 14); // size of image data
  header.writeUInt32LE(6 + 16, 18); // offset to image data
  return Buffer.concat([header, pngBuf]);
}
