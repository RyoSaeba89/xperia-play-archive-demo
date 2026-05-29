import { Scene, type FrameCtx } from "./Scene";
import { Palette, text, DISPLAY, MONO } from "../render/Theme";
import { CopperBars } from "../render/effects/CopperBars";
import { Starfield } from "../render/effects/Starfield";
import type { ArchiveModel } from "../parser/ArchiveParser";

interface Item {
  kind: "title" | "line" | "name" | "label" | "gap";
  text?: string;
  size: number;
  color?: string;
  glow?: number;
  glowColor?: string;
  family?: string;
  spacing?: string;
  height: number; // layout height of this item (incl. its own spacing)
}

/**
 * SCENE 5 - COMMUNITY / CREDITS (emotional climax).
 * The final preservation message and the people behind it, presented as a slow
 * upward end-scroller. Names are pulled out and enlarged. Digital archaeology:
 * memory, preservation, people keeping forgotten software alive.
 */
export class CreditsScene extends Scene {
  readonly duration = 34;
  readonly name = "credits";

  private items: Item[] = [];
  private totalHeight = 0;
  private laidOut = false;
  private copper: CopperBars;
  private stars: Starfield | null = null;

  constructor(private model: ArchiveModel) {
    super();
    this.copper = new CopperBars([
      [16, 80, 56],
      [80, 60, 24],
    ]);
  }

  override enter(): void {
    this.laidOut = false;
  }

  private layout(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    this.stars = new Starfield(90, w, h);
    const items: Item[] = [];
    const c = this.model.credits;
    const baseLine = Math.min(26, w * 0.02);
    const nameSize = Math.min(58, w * 0.046);
    const titleSize = Math.min(40, w * 0.032);

    const gap = (g: number): Item => ({ kind: "gap", size: 0, height: g });

    items.push(gap(h * 0.62));
    items.push({
      kind: "title",
      text: c.title.replace(/[:]/g, "").trim().toUpperCase() || "PRESERVATION",
      size: titleSize,
      color: Palette.amber,
      glow: 14,
      glowColor: Palette.amber,
      family: MONO,
      spacing: "6px",
      height: titleSize * 2.2,
    });

    // The message body, wrapped, slow and readable.
    ctx.font = `${baseLine}px ${MONO}`;
    for (const raw of c.body) {
      const line = raw.trim();
      if (line === "") {
        items.push(gap(baseLine * 0.9));
        continue;
      }
      // Skip the dense name line / final quote here - shown emphasised below.
      if (this.isNameLine(line) || /ready to play/i.test(line)) continue;
      for (const sub of wrap(ctx, line, w * 0.78)) {
        items.push({
          kind: "line",
          text: sub,
          size: baseLine,
          color: Palette.phosphor,
          glow: 5,
          glowColor: Palette.phosphor,
          family: MONO,
          height: baseLine * 1.5,
        });
      }
    }

    items.push(gap(h * 0.14));
    items.push({
      kind: "label",
      text: "IN MEMORY · EN MEMORIA",
      size: Math.min(20, w * 0.015),
      color: Palette.phosphorDim,
      family: MONO,
      spacing: "10px",
      height: Math.min(20, w * 0.015) * 3,
    });

    for (const rawName of c.names) {
      const name = rawName.toUpperCase();
      const rip = /\bRIP\b/.test(name);
      items.push({
        kind: "name",
        text: name,
        size: nameSize,
        color: rip ? Palette.amber : Palette.phosphorBright,
        glow: rip ? 26 : 18,
        glowColor: rip ? Palette.amber : Palette.cyan,
        family: DISPLAY,
        height: nameSize * 1.9,
      });
    }

    items.push(gap(h * 0.1));
    items.push({
      kind: "label",
      text: "NO DEJAMOS MORIR AL XPERIA PLAY",
      size: Math.min(22, w * 0.016),
      color: Palette.cyan,
      glow: 10,
      glowColor: Palette.cyan,
      family: MONO,
      spacing: "4px",
      height: Math.min(22, w * 0.016) * 3,
    });
    items.push(gap(h * 0.6));

    let acc = 0;
    for (const it of items) acc += it.height;
    this.items = items;
    this.totalHeight = acc;
    this.laidOut = true;
  }

  private isNameLine(line: string): boolean {
    return this.model.credits.names.some(
      (n) => line.includes(n) || line.toLowerCase().includes(n.toLowerCase().slice(0, 8)),
    ) && (line.match(/,/g)?.length ?? 0) >= 1;
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h, audio } = f;
    if (!this.laidOut) this.layout(ctx, w, h);

    ctx.fillStyle = Palette.bg;
    ctx.fillRect(0, 0, w, h);
    this.stars?.update(f.dt, 0.35);
    this.stars?.draw(ctx, "#155a3f", audio.energy);
    this.copper.update(f.dt);
    this.copper.draw(ctx, w, h, audio.energy, 0.1);

    // Scroll speed sized so the whole reel passes through within the scene.
    const travel = this.totalHeight + h;
    const speed = travel / (this.duration * 0.98);
    const scroll = speed * this.age;

    let y = h - scroll; // start below the bottom edge, move upward
    ctx.save();
    for (const it of this.items) {
      const itemTop = y;
      const cy = itemTop + it.height * 0.5;
      if (it.kind !== "gap" && cy > -it.height && cy < h + it.height) {
        // Gentle fade as items pass the very top/bottom margins.
        const edge = Math.min(
          1,
          Math.min(cy / (h * 0.18), (h - cy) / (h * 0.18)),
        );
        text(ctx, {
          text: it.text!,
          x: w / 2,
          y: cy,
          size: it.size,
          color: it.color,
          glow: it.glow,
          glowColor: it.glowColor,
          align: "center",
          baseline: "middle",
          weight: it.kind === "name" || it.kind === "title" ? "bold" : "normal",
          family: it.family,
          letterSpacing: it.spacing,
          alpha: Math.max(0, edge),
        });
      }
      y += it.height;
    }
    ctx.restore();
  }
}

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const test = (cur + " " + word).trim();
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
