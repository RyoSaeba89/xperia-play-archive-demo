import { Scene, type FrameCtx } from "./Scene";
import { Palette, text, fitFontSize, smoothstep, DISPLAY } from "../render/Theme";

/**
 * SCENE 6 - FINAL MESSAGE.
 * "ANDROID IS READY TO PLAY" rises into a phosphor glow, holds, then the tube
 * powers down - collapsing to a single scan-line and a fading dot. Because it
 * ends on black and the boot scene begins on a power-ON line, the loop back to
 * the start is invisible: infinite, with no hard cut or loading screen.
 */
export class FinalScene extends Scene {
  readonly duration = 12;
  readonly name = "final";

  private quote: string;

  constructor(model: { credits: { finalQuote: string } }) {
    super();
    this.quote = (model.credits.finalQuote || "ANDROID IS READY TO PLAY")
      .toUpperCase()
      .replace(/[".]+$/g, "")
      .trim();
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h, audio } = f;
    const a = this.age;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    const powerOffStart = this.duration - 0.7;

    if (a >= powerOffStart) {
      this.drawPowerOff(ctx, w, h, (a - powerOffStart) / 0.7);
      return;
    }

    const fadeIn = smoothstep(0.3, 3, a);
    const fadeOut = 1 - smoothstep(this.duration - 2.2, powerOffStart, a);
    const alpha = Math.min(fadeIn, fadeOut);

    // CRT brightness flicker - rare dropouts plus a slow breathe.
    const dropout = Math.random() < 0.015 ? 0.55 : 1;
    const breathe = 0.9 + Math.sin(a * 1.6) * 0.08 + audio.energy * 0.06;

    const cx = w / 2;
    const cy = h / 2;
    const size = fitFontSize(ctx, this.quote, w * 0.86, Math.min(96, w * 0.085), DISPLAY, "bold");

    // soft phosphor halo behind the text
    ctx.save();
    ctx.globalAlpha = alpha * 0.5 * breathe;
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.45);
    grad.addColorStop(0, "rgba(106,215,168,0.5)");
    grad.addColorStop(1, "rgba(106,215,168,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    text(ctx, {
      text: this.quote,
      x: cx,
      y: cy,
      size,
      color: Palette.phosphorBright,
      align: "center",
      baseline: "middle",
      weight: "bold",
      family: DISPLAY,
      glow: (26 + audio.energy * 26) * breathe,
      glowColor: Palette.phosphor,
      alpha: alpha * dropout,
      letterSpacing: "2px",
    });

    // thin underline rule that draws itself in
    const ruleW = w * 0.5 * smoothstep(1.5, 4, a);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = Palette.phosphorDim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - ruleW / 2, cy + size * 0.7);
    ctx.lineTo(cx + ruleW / 2, cy + size * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  private drawPowerOff(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
  ): void {
    // Vertical collapse to a hot line, then the line fades to a dot.
    const cy = h / 2;
    const collapse = smoothstep(0, 0.55, t); // 0->1 vertical squash
    const bandH = Math.max(1, (1 - collapse) * h * 0.5);
    const lineFade = 1 - smoothstep(0.55, 1, t);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (bandH > 1.5) {
      const g = ctx.createLinearGradient(0, cy - bandH, 0, cy + bandH);
      g.addColorStop(0, "rgba(174,255,216,0)");
      g.addColorStop(0.5, `rgba(174,255,216,${0.85})`);
      g.addColorStop(1, "rgba(174,255,216,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, cy - bandH, w, bandH * 2);
    }
    // hot scan line
    ctx.fillStyle = `rgba(255,255,255,${lineFade})`;
    const lineW = (1 - smoothstep(0.55, 1, t)) * w;
    ctx.fillRect((w - lineW) / 2, cy - 1, lineW, 2);
    // final dot
    if (t > 0.7) {
      const dot = (1 - smoothstep(0.7, 1, t)) * 6;
      ctx.beginPath();
      ctx.arc(w / 2, cy, Math.max(0, dot), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${1 - smoothstep(0.7, 1, t)})`;
      ctx.fill();
    }
    ctx.restore();
  }
}
