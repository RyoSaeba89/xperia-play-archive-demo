import { Scene, type FrameCtx } from "./Scene";
import { Palette, text, fitFontSize, smoothstep, DISPLAY } from "../render/Theme";
import { Starfield } from "../render/effects/Starfield";

interface Column {
  x: number;
  width: number;
  speed: number; // px/sec
  startIndex: number;
  fontSize: number;
  alpha: number;
  color: string;
}

interface Highlight {
  title: string;
  status: string;
  start: number;
}

// Iconic titles we *try* to spotlight. Purely a preference list - only those
// actually present in the parsed data are ever used, and we fall back to random
// real entries, so the scene stays fully data-driven.
const ICONIC = [
  "Half-Life",
  "GTA III",
  "Jet Set Radio",
  "Doom",
  "Quake",
  "Crash Bandicoot",
  "Metal Slug",
  "Tekken",
  "Final Fantasy 6",
  "Secret of Mana",
  "MediEvil",
  "Syphon Filter",
  "Tetris",
  "Sonic CD",
  "Rayman",
  "Worms",
  "Minecraft - Pocket Edition",
  "Grandia",
  "Twisted Metal",
  "WipEout",
  "Wild Arms",
  "Cave Story",
];
const STATUSES = ["PLAYABLE", "VERIFIED", "READY", "RESTORED", "ARCHIVED", "PRESERVED"];
const HIGHLIGHT_EVERY = 5.2;
const HIGHLIGHT_HOLD = 2.9;

/**
 * SCENE 3 - COLLECTION DATABASE (the emotional core).
 * The huge games list flows upward across several parallax columns at different
 * speeds, looping endlessly so the archive feels gigantic. Periodically an
 * iconic title is pulled from the stream and spotlighted (FOUND / STATUS) before
 * dissolving back into the flow.
 */
export class DatabaseScene extends Scene {
  readonly duration = 56;
  readonly name = "database";

  private columns: Column[] = [];
  private stars: Starfield | null = null;
  private highlight: Highlight | null = null;
  private lastHighlightAt = -HIGHLIGHT_EVERY;
  private highlightPool: string[];
  private laidOut = false;

  constructor(private games: string[]) {
    super();
    if (this.games.length === 0) this.games = ["NO ENTRIES"];
    // Build the spotlight pool: iconic titles present in the data first.
    const present = ICONIC.map((want) =>
      this.games.find((g) => g.toLowerCase().includes(want.toLowerCase())),
    ).filter((g): g is string => !!g);
    this.highlightPool = present.length ? present : this.games.slice();
  }

  override enter(): void {
    this.laidOut = false;
    this.highlight = null;
    this.lastHighlightAt = -HIGHLIGHT_EVERY;
  }

  private layout(w: number, h: number): void {
    this.stars = new Starfield(120, w, h);
    const colCount = w < 900 ? 3 : w < 1400 ? 4 : 5;
    const gap = w * 0.015;
    const colW = (w - gap * (colCount + 1)) / colCount;
    this.columns = [];
    for (let i = 0; i < colCount; i++) {
      this.columns.push({
        x: gap + i * (colW + gap),
        width: colW,
        speed: 36 + (i % 3) * 22 + (i === Math.floor(colCount / 2) ? 18 : 0),
        startIndex: Math.floor((this.games.length / colCount) * i),
        fontSize: Math.max(13, Math.min(20, w / 78)),
        alpha: i % 2 === 0 ? 0.92 : 0.6,
        color: i % 2 === 0 ? Palette.phosphor : Palette.phosphorDim,
      });
    }
    this.laidOut = true;
  }

  protected draw(f: FrameCtx): void {
    const { ctx, w, h, audio } = f;
    if (!this.laidOut) this.layout(w, h);
    const energy = audio.energy;

    ctx.fillStyle = Palette.bg;
    ctx.fillRect(0, 0, w, h);

    this.stars?.update(f.dt, 0.6 + energy * 0.6);
    this.stars?.draw(ctx, "#1f6e4d", energy);

    // Maybe trigger a new highlight.
    if (
      !this.highlight &&
      this.age - this.lastHighlightAt >= HIGHLIGHT_EVERY &&
      this.age < this.duration - HIGHLIGHT_HOLD
    ) {
      // Pick the spotlighted title at random: mostly any game from the full
      // collection, occasionally biased toward an iconic one for flavour.
      const useIconic = this.highlightPool.length > 0 && Math.random() < 0.4;
      const source = useIconic ? this.highlightPool : this.games;
      const title = source[Math.floor(Math.random() * source.length)];
      const status = STATUSES[Math.floor(Math.random() * STATUSES.length)];
      this.highlight = { title, status, start: this.age };
      this.lastHighlightAt = this.age;
    }
    const hlActive = this.highlight !== null;
    const colDim = hlActive ? 0.4 : 1;

    // --- parallax columns ---------------------------------------------------
    const N = this.games.length;
    for (const col of this.columns) {
      const lh = col.fontSize * 1.55;
      const scroll = col.speed * this.age;
      const firstRow = Math.floor(scroll / lh);
      const yShift = scroll - firstRow * lh;
      ctx.save();
      ctx.beginPath();
      ctx.rect(col.x, 0, col.width, h);
      ctx.clip();
      ctx.font = `${col.fontSize}px "Consolas", monospace`;
      ctx.textBaseline = "middle";
      const rows = Math.ceil(h / lh) + 2;
      for (let r = -1; r < rows; r++) {
        const y = h - (r * lh - yShift); // upward flow: bottom -> top
        const idx = (((col.startIndex + firstRow + r) % N) + N) % N;
        const name = this.games[idx];
        // brightness flickers occasionally for life
        const flick = Math.sin(this.age * 6 + idx) > 0.94 ? 1.4 : 1;
        ctx.globalAlpha = col.alpha * colDim * Math.min(1, 0.85 * flick);
        ctx.fillStyle = flick > 1 ? Palette.phosphorBright : col.color;
        ctx.shadowColor = col.color;
        ctx.shadowBlur = 4;
        ctx.fillText(truncate(name, Math.floor(col.width / (col.fontSize * 0.6))), col.x, y);
      }
      ctx.restore();
    }
    ctx.shadowBlur = 0;

    // --- header / counter ---------------------------------------------------
    const idxNow = Math.floor(this.age * 47) % N;
    ctx.save();
    ctx.fillStyle = "rgba(2,7,10,0.6)";
    ctx.fillRect(0, 0, w, h * 0.11);
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    ctx.restore();
    text(ctx, {
      text: "COLLECTION DATABASE",
      x: w * 0.04,
      y: h * 0.075,
      size: Math.min(28, w * 0.02),
      color: Palette.amber,
      glow: 10,
      glowColor: Palette.amber,
      letterSpacing: "3px",
    });
    text(ctx, {
      text: `${N} TITLES INDEXED`,
      x: w * 0.96,
      y: h * 0.075,
      size: Math.min(20, w * 0.014),
      color: Palette.cyan,
      align: "right",
      letterSpacing: "2px",
    });
    text(ctx, {
      text: `SCANNING ENTRY ${String(idxNow + 1).padStart(4, "0")} / ${N}  ::  ${truncate(this.games[idxNow], 42)}`,
      x: w * 0.04,
      y: h * 0.955,
      size: Math.min(18, w * 0.013),
      color: Palette.phosphorDim,
      letterSpacing: "1px",
    });

    // --- highlight overlay --------------------------------------------------
    if (this.highlight) {
      const t = this.age - this.highlight.start;
      if (t > HIGHLIGHT_HOLD) {
        this.highlight = null;
      } else {
        this.drawHighlight(ctx, w, h, t, energy);
      }
    }
  }

  private drawHighlight(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    energy: number,
  ): void {
    const hl = this.highlight!;
    const fadeIn = smoothstep(0, 0.35, t);
    const fadeOut = 1 - smoothstep(HIGHLIGHT_HOLD - 0.5, HIGHLIGHT_HOLD, t);
    const a = Math.min(fadeIn, fadeOut);
    const flash = Math.exp(-t * 6) * 0.6; // entry flash
    const cx = w / 2;
    const cy = h * 0.5;

    ctx.save();
    ctx.globalAlpha = a;
    // backing slab
    ctx.fillStyle = "rgba(2,9,7,0.7)";
    ctx.fillRect(0, cy - h * 0.17, w, h * 0.34);
    // top/bottom rules
    ctx.strokeStyle = Palette.phosphorDim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, cy - h * 0.17);
    ctx.lineTo(w * 0.9, cy - h * 0.17);
    ctx.moveTo(w * 0.1, cy + h * 0.17);
    ctx.lineTo(w * 0.9, cy + h * 0.17);
    ctx.stroke();

    text(ctx, {
      text: "FOUND:",
      x: cx,
      y: cy - h * 0.085,
      size: Math.min(24, w * 0.018),
      color: Palette.amber,
      align: "center",
      letterSpacing: "8px",
      glow: 8,
      glowColor: Palette.amber,
    });

    const titleSize = fitFontSize(ctx, hl.title.toUpperCase(), w * 0.82, Math.min(86, w * 0.07), DISPLAY, "bold");
    text(ctx, {
      text: hl.title.toUpperCase(),
      x: cx,
      y: cy + titleSize * 0.1,
      size: titleSize,
      color: Palette.phosphorBright,
      align: "center",
      baseline: "middle",
      weight: "bold",
      family: DISPLAY,
      glow: 24 + flash * 40 + energy * 16,
      glowColor: Palette.phosphor,
    });

    text(ctx, {
      text: `STATUS:  ${hl.status}`,
      x: cx,
      y: cy + h * 0.115,
      size: Math.min(26, w * 0.02),
      color: Palette.cyan,
      align: "center",
      letterSpacing: "6px",
      glow: 12,
      glowColor: Palette.cyan,
    });
    ctx.restore();
  }
}

function truncate(s: string, max: number): string {
  if (max <= 1) return s;
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
