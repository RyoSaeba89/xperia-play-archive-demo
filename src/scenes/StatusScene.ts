import { Scene, type FrameCtx } from "./Scene";
import { Palette, text, smoothstep, DISPLAY, MONO } from "../render/Theme";
import { CopperBars } from "../render/effects/CopperBars";
import type { ArchiveModel } from "../parser/ArchiveParser";

interface Stat {
  value: number;
  label: string;
  color: string;
  glow: string;
  prefix?: string;
}

/**
 * SCENE 4 - PROJECT STATUS (emotional midpoint).
 * The preservation figures rendered as giant typography that counts up, with
 * only the slightest music-driven breathing. Restrained on purpose: powerful,
 * not flashy.
 */
export class StatusScene extends Scene {
  readonly duration = 16;
  readonly name = "status";

  private stats: Stat[] = [];
  private copper: CopperBars;

  constructor(private model: ArchiveModel) {
    super();
    const s = model.status;
    if (s.verified !== undefined)
      this.stats.push({ value: s.verified, label: "VERIFIED", color: Palette.phosphorBright, glow: Palette.phosphor });
    if (s.total !== undefined)
      this.stats.push({ value: s.total, label: "PRESERVED", color: Palette.cyan, glow: Palette.cyan });
    if (s.untested !== undefined)
      this.stats.push({ value: s.untested, label: "UNKNOWN", color: Palette.amber, glow: Palette.amber, prefix: "+" });
    if (this.stats.length === 0)
      this.stats.push({ value: model.games.length, label: "TITLES", color: Palette.phosphorBright, glow: Palette.phosphor });

    this.copper = new CopperBars([
      [20, 90, 60],
      [12, 70, 80],
      [90, 70, 30],
    ]);
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h, audio } = f;
    const energy = audio.energy;

    ctx.fillStyle = Palette.bg;
    ctx.fillRect(0, 0, w, h);

    this.copper.update(f.dt);
    this.copper.draw(ctx, w, h, energy, 0.14);

    // Header
    const headIn = smoothstep(0, 1, this.age);
    text(ctx, {
      text: "PRESERVATION STATUS",
      x: w / 2,
      y: h * 0.13,
      size: Math.min(30, w * 0.022),
      color: Palette.phosphor,
      align: "center",
      letterSpacing: "10px",
      glow: 10,
      alpha: headIn,
    });

    const n = this.stats.length;
    const top = h * 0.23;
    const band = (h * 0.64) / n;
    const labelSize = Math.min(18, w * 0.013);

    for (let i = 0; i < n; i++) {
      const stat = this.stats[i];
      const localStart = 1 + i * 1.4;
      const p = smoothstep(localStart, localStart + 2.4, this.age);
      if (p <= 0) continue;
      const eased = 1 - Math.pow(1 - p, 3);
      const shown = Math.round(stat.value * eased);

      const cy = top + band * (i + 0.5);
      const breathe = 1 + audio.pulse * 0.01 + energy * 0.008;
      // Sized to fit within the row WITH its label, so adjacent rows never
      // collide even at full width (e.g. "1,166").
      const numSize = Math.min(band * 0.52, w * 0.135) * breathe;

      // Big number, sitting just above the row centre.
      text(ctx, {
        text: (stat.prefix ?? "") + shown.toLocaleString("en-US"),
        x: w * 0.5,
        y: cy - labelSize * 0.6,
        size: numSize,
        color: stat.color,
        align: "center",
        baseline: "middle",
        weight: "bold",
        family: DISPLAY,
        glow: 18 + energy * 22,
        glowColor: stat.glow,
        alpha: p,
      });
      // Label below the number.
      text(ctx, {
        text: stat.label,
        x: w * 0.5,
        y: cy + numSize * 0.42 + labelSize,
        size: labelSize,
        color: Palette.phosphorDim,
        align: "center",
        baseline: "middle",
        family: MONO,
        letterSpacing: "10px",
        alpha: p,
      });
    }

    // Footer: authorship + uplink, quiet.
    const footIn = smoothstep(this.duration * 0.45, this.duration * 0.6, this.age);
    const credits: string[] = [];
    if (this.model.status.authors) credits.push(this.model.status.authors);
    if (this.model.status.discordUrl) credits.push(this.model.status.discordUrl);
    if (credits.length) {
      text(ctx, {
        text: credits.join("   ::   "),
        x: w / 2,
        y: h * 0.93,
        size: Math.min(18, w * 0.013),
        color: Palette.phosphorDim,
        align: "center",
        letterSpacing: "3px",
        alpha: footIn,
      });
    }
  }
}
