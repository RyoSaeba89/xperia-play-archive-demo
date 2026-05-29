import { Scene, type FrameCtx } from "./Scene";
import { Palette, text, smoothstep, clamp } from "../render/Theme";
import { corruptionBlocks } from "../render/effects/Glitch";

/**
 * SCENE 1 - BOOT INTRO.
 * Black screen -> CRT power-on -> static -> the giant archive ASCII fragments in
 * through memory-corruption glitches and a settling sine warp -> the title
 * stabilises with a phosphor glow. Mysterious, underground, historic.
 */
export class BootScene extends Scene {
  readonly duration = 15;
  readonly name = "boot";

  private lines: string[];
  private revealOrder: number[]; // line index -> reveal threshold 0..1
  private fontSize = 8;
  private charW = 5;
  private lineH = 9;
  private artW = 0;
  private artH = 0;

  constructor(private ascii: { lines: string[]; width: number }) {
    super();
    this.lines = ascii.lines.length ? ascii.lines : ["XPERIA PLAY ARCHIVE"];
    // Random per-line reveal threshold for the fragmented decode.
    this.revealOrder = this.lines.map(() => Math.random());
  }

  override enter(): void {
    this.layoutDirty = true;
  }

  private layoutDirty = true;

  private layout(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const cols = Math.max(1, this.ascii.width);
    const rows = this.lines.length;
    // Fit the art within 94% of the frame on both axes (monospace).
    ctx.font = "10px " + '"Consolas", monospace';
    const baseCharW = ctx.measureText("M").width / 10; // px per font-px
    const sizeByWidth = (w * 0.96) / (cols * baseCharW);
    const sizeByHeight = (h * 0.92) / (rows * 1.02);
    this.fontSize = Math.max(4, Math.min(sizeByWidth, sizeByHeight));
    this.charW = this.fontSize * baseCharW;
    this.lineH = this.fontSize * 1.02;
    this.artW = cols * this.charW;
    this.artH = rows * this.lineH;
    this.layoutDirty = false;
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h } = f;
    const a = this.age;

    ctx.fillStyle = Palette.bg;
    ctx.fillRect(0, 0, w, h);

    // Phase 0: CRT power-on - a bright line that opens vertically.
    if (a < 1.3) {
      this.drawPowerOn(ctx, w, h, a / 1.3);
      this.drawStatic(ctx, w, h, 0.5 + 0.5 * Math.random());
      return;
    }

    if (this.layoutDirty) this.layout(ctx, w, h);

    // Reveal grows from ~1.3s to ~6.5s.
    const reveal = smoothstep(1.3, 6.5, a);
    // Sine warp settles over the same window.
    const warp = (1 - smoothstep(1.3, 8, a)) * 9;
    const ox = (w - this.artW) / 2;
    const oy = (h - this.artH) / 2;

    ctx.save();
    ctx.font = `${this.fontSize}px "Consolas", monospace`;
    ctx.textBaseline = "top";
    ctx.shadowColor = Palette.phosphor;
    ctx.shadowBlur = clamp(this.fontSize * 0.6, 2, 8);

    for (let i = 0; i < this.lines.length; i++) {
      const threshold = this.revealOrder[i];
      const decoded = reveal > threshold;
      const justDecoded = reveal > threshold && reveal < threshold + 0.08;
      const rowWarp = Math.sin(a * 5 + i * 0.4) * warp;
      const y = oy + i * this.lineH;
      const x = ox + rowWarp;

      let line = this.lines[i];
      let color = Palette.phosphor;

      if (!decoded) {
        // Pre-decode: scrambled garbage, dimmer, occasionally coloured.
        line = scramble(line, a + i);
        color = Math.random() < 0.1 ? Palette.cyan : Palette.phosphorDim;
        ctx.globalAlpha = 0.25 + Math.random() * 0.3;
      } else if (justDecoded) {
        color = Palette.phosphorBright;
        ctx.globalAlpha = 1;
        if (Math.random() < 0.3) line = scramble(line, a * 2 + i);
      } else {
        ctx.globalAlpha = 0.82 + Math.sin(a * 3 + i) * 0.06;
      }

      ctx.fillStyle = color;
      ctx.fillText(line, x, y);
    }
    ctx.restore();

    // Memory-corruption blocks fade out as the decode completes.
    corruptionBlocks(ctx, w, h, (1 - reveal) * 0.9, Palette.phosphor);

    // Residual static while decoding.
    if (reveal < 1) this.drawStatic(ctx, w, h, (1 - reveal) * 0.35);

    // Title overlay fades in once mostly decoded.
    const titleIn = smoothstep(6, 8.5, a);
    if (titleIn > 0) {
      const pulse = 0.85 + Math.sin(a * 2.2) * 0.15;
      const cx = w / 2;
      const ty = h * 0.5;
      ctx.save();
      ctx.globalAlpha = titleIn;
      // Backing slab for legibility over the art.
      ctx.fillStyle = "rgba(2,7,10,0.55)";
      ctx.fillRect(0, ty - h * 0.11, w, h * 0.2);
      text(ctx, {
        text: "XPERIA PLAY ARCHIVE",
        x: cx,
        y: ty - this.fontSize,
        size: Math.min(54, w * 0.04),
        color: Palette.phosphorBright,
        glow: 22 * pulse,
        glowColor: Palette.phosphor,
        align: "center",
        baseline: "alphabetic",
        weight: "bold",
        letterSpacing: "6px",
      });
      text(ctx, {
        text: "PRESERVATION PROJECT",
        x: cx,
        y: ty + h * 0.06,
        size: Math.min(26, w * 0.02),
        color: Palette.amber,
        glow: 12,
        glowColor: Palette.amber,
        align: "center",
        baseline: "alphabetic",
        letterSpacing: "10px",
      });
      ctx.restore();
    }
  }

  private drawPowerOn(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
  ): void {
    const open = smoothstep(0, 0.6, t);
    const bandH = Math.max(2, open * h);
    const cy = h / 2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(0, cy - bandH / 2, 0, cy + bandH / 2);
    g.addColorStop(0, "rgba(106,215,168,0)");
    g.addColorStop(0.5, `rgba(174,255,216,${0.9 * (1 - t * 0.3)})`);
    g.addColorStop(1, "rgba(106,215,168,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - bandH / 2, w, bandH);
    // central hot line
    ctx.fillStyle = `rgba(255,255,255,${(1 - open) * 0.9})`;
    ctx.fillRect(0, cy - 1, w, 2);
    ctx.restore();
  }

  private drawStatic(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    amount: number,
  ): void {
    if (amount <= 0) return;
    ctx.save();
    ctx.globalAlpha = amount * 0.5;
    const n = Math.floor(amount * 160);
    for (let i = 0; i < n; i++) {
      const g = 80 + Math.floor(Math.random() * 175);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1.5);
    }
    ctx.restore();
  }
}

const GLYPHS = "!<>-_\\/[]{}=+*^?#01ABCDEF%@&";
function scramble(src: string, seed: number): string {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === " ") {
      out += " ";
      continue;
    }
    // Deterministic-ish per (seed,i) so it flickers rather than boils per char.
    const r = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    out += GLYPHS[Math.floor((r - Math.floor(r)) * GLYPHS.length)];
  }
  return out;
}
