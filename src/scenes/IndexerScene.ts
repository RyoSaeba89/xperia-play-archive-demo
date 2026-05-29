import { Scene, type FrameCtx } from "./Scene";
import { Palette, text } from "../render/Theme";
import type { ArchiveModel } from "../parser/ArchiveParser";

interface LogLine {
  text: string;
  color: string;
  dim?: boolean;
}

/**
 * SCENE 2 - ARCHIVE INDEXER.
 * The installation instructions are reframed as an abandoned underground archive
 * being reconstructed: a terminal that mounts each package folder, "scans" it,
 * and prints the real instruction text chunked between synthesized FOUND/OK
 * lines. The log accumulates and scrolls bottom -> top with a typewriter on the
 * newest line and a blinking cursor.
 */
export class IndexerScene extends Scene {
  readonly duration = 26;
  readonly name = "indexer";

  private script: LogLine[] = [];
  private emitRate = 3;

  constructor(private model: ArchiveModel) {
    super();
    this.script = this.buildScript();
  }

  override enter(): void {
    // Pace the emission so the whole log lands with ~15% of the scene to spare.
    this.emitRate = Math.max(2, this.script.length / (this.duration * 0.82));
  }

  private buildScript(): LogLine[] {
    const ins = this.model.instructions;
    const out: LogLine[] = [];
    const push = (t: string, color = Palette.phosphor, dim = false) =>
      out.push({ text: t, color, dim });

    push("XPERIA-PLAY :: ARCHIVE INDEXER", Palette.amber);
    push("RECONSTRUCTING PACKAGE STRUCTURE...", Palette.phosphorDim, true);
    push("", Palette.phosphor);

    const tokens = ins.tokens.length ? ins.tokens : ["ARCHIVE"];
    for (const token of tokens) {
      push(`> MOUNT   ${token}`, Palette.cyan);
      push(
        `  SCAN    0x${hex(token, 8)} ... [OK]`,
        Palette.phosphorDim,
        true,
      );
      push(
        `  FOUND   ${token}   (${count(token)} entries)`,
        Palette.phosphorBright,
      );
    }
    push("", Palette.phosphor);

    // Real instruction content, chunked under each group header.
    for (const g of ins.groups) {
      push(`:: ${g.title.toUpperCase()}`, Palette.amber);
      for (const step of g.steps) {
        // Wrap long steps so nothing is dumped as one giant line.
        for (const w of wrap(step, 78)) push(`   ${w}`, Palette.phosphor, true);
      }
      push("", Palette.phosphor);
    }

    if (this.model.status.discordUrl) {
      push(`UPLINK   ${this.model.status.discordUrl}`, Palette.cyan);
    }
    push("INDEX COMPLETE.", Palette.phosphorBright);
    return out;
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h } = f;
    ctx.fillStyle = Palette.bg;
    ctx.fillRect(0, 0, w, h);

    // Faint vertical column glow - the look of an old terminal phosphor.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(16,60,42,0.25)");
    grad.addColorStop(1, "rgba(4,16,12,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Header chrome.
    text(ctx, {
      text: "/// PACKAGE INDEX",
      x: w * 0.04,
      y: h * 0.07,
      size: 16,
      color: Palette.phosphorDim,
      letterSpacing: "4px",
    });
    const pct = Math.min(100, Math.floor((this.age * this.emitRate / this.script.length) * 100));
    text(ctx, {
      text: `[${String(pct).padStart(3, " ")}%]`,
      x: w * 0.96,
      y: h * 0.07,
      size: 16,
      color: Palette.amber,
      align: "right",
    });

    const fontSize = Math.max(13, Math.min(18, w / 71));
    const lineH = fontSize * 1.32;

    const emitted = this.age * this.emitRate;
    const fullLines = Math.floor(emitted);
    const frac = emitted - fullLines;
    const lastIndex = Math.min(this.script.length - 1, fullLines);

    // Anchor the newest line near 82% height; older lines stack upward; the
    // fractional part scrolls the whole log up smoothly.
    const anchorY = h * 0.84;
    const ox = w * 0.06;

    ctx.save();
    ctx.font = `${fontSize}px "Consolas", monospace`;
    ctx.textBaseline = "alphabetic";

    for (let i = lastIndex; i >= 0; i--) {
      const rowsBack = lastIndex - i;
      const y = anchorY - (rowsBack + frac) * lineH;
      if (y < h * 0.1 - lineH) break;
      if (y > h + lineH) continue;

      const line = this.script[i];
      const isNewest = i === lastIndex && fullLines < this.script.length;
      let str = line.text;
      if (isNewest) {
        // Typewriter on the line currently being printed.
        const chars = Math.max(0, Math.floor(frac * (str.length + 2)));
        str = str.slice(0, chars);
      }

      // left gutter address
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = Palette.phosphorDim;
      ctx.fillText(addr(i), ox - fontSize * 4.2, y);

      // depth fade toward the top
      const fade = Math.max(0.12, 1 - rowsBack * 0.045);
      ctx.globalAlpha = (line.dim ? 0.7 : 1) * fade;
      ctx.shadowColor = line.color;
      ctx.shadowBlur = 6;
      ctx.fillStyle = line.color;
      ctx.fillText(str, ox, y);
      ctx.shadowBlur = 0;

      // blinking cursor at end of newest line
      if (isNewest && Math.floor(this.age * 2.5) % 2 === 0) {
        const cx = ox + ctx.measureText(str).width + 2;
        ctx.globalAlpha = fade;
        ctx.fillStyle = Palette.phosphorBright;
        ctx.fillRect(cx, y - fontSize * 0.8, fontSize * 0.55, fontSize * 0.9);
      }
    }
    ctx.restore();
  }
}

// --- helpers ---------------------------------------------------------------

function wrap(s: string, max: number): string[] {
  if (s.length <= max) return [s];
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    if ((cur + " " + word).trim().length > max) {
      if (cur) lines.push(cur);
      cur = word;
    } else {
      cur = (cur + " " + word).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function hex(seed: string, len: number): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).toUpperCase().padStart(len, "0").slice(0, len);
}

function count(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) & 0xffff;
  return 12 + (h % 240);
}

function addr(i: number): string {
  return "0x" + (0x4000 + i * 0x10).toString(16).toUpperCase().padStart(4, "0");
}
