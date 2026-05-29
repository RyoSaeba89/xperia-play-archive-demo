/** Shared visual identity: a phosphor palette and the canvas text helpers every
 *  scene draws through. Kept tiny and dependency-free - the retro feel comes
 *  from the colours, the glow and the CRT pass, not from bundled fonts. */

// Typed as plain strings (not `as const`) so colours are freely interchangeable
// wherever a colour string is expected.
export const Palette: Record<string, string> = {
  bg: "#02070a",
  phosphor: "#6ad7a8",
  phosphorBright: "#aeffd8",
  phosphorDim: "#2c6a4e",
  amber: "#ffc24a",
  amberDim: "#7a5410",
  cyan: "#67d8ff",
  magenta: "#ff4f9d",
  red: "#ff5b5b",
  scanShadow: "rgba(0,0,0,0.35)",
};

export const MONO = '"Consolas", "Lucida Console", "Courier New", monospace';
export const DISPLAY =
  '"Arial Black", "Impact", "Franklin Gothic Heavy", system-ui, sans-serif';

export interface DrawText {
  text: string;
  x: number;
  y: number;
  size: number;
  color?: string;
  glow?: number;
  glowColor?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  weight?: string;
  family?: string;
  alpha?: number;
  letterSpacing?: string;
}

/** Draws glowing phosphor text. Glow is implemented with shadowBlur so it is
 *  GPU-composited and cheap. */
export function text(ctx: CanvasRenderingContext2D, o: DrawText): void {
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.font = `${o.weight ?? "normal"} ${o.size}px ${o.family ?? MONO}`;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = o.baseline ?? "alphabetic";
  if (o.letterSpacing && "letterSpacing" in ctx) {
    (ctx as unknown as { letterSpacing: string }).letterSpacing = o.letterSpacing;
  }
  const color = o.color ?? Palette.phosphor;
  if (o.glow && o.glow > 0) {
    ctx.shadowColor = o.glowColor ?? color;
    ctx.shadowBlur = o.glow;
  }
  ctx.fillStyle = color;
  ctx.fillText(o.text, o.x, o.y);
  ctx.restore();
}

/** Shrinks the font until `str` fits within `maxWidth`, returns the chosen px. */
export function fitFontSize(
  ctx: CanvasRenderingContext2D,
  str: string,
  maxWidth: number,
  startSize: number,
  family: string,
  weight = "normal",
): number {
  let size = startSize;
  for (let i = 0; i < 40; i++) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(str).width <= maxWidth || size <= 6) break;
    size *= 0.94;
  }
  return size;
}

/** A horizontal scanline shading band, used to seat text on a console field. */
export function fillScanField(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base = "rgba(4,18,12,0.55)",
): void {
  ctx.save();
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
