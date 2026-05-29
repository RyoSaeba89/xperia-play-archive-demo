/** Occasional horizontal slice displacement - the classic "signal tearing"
 *  glitch. Copies bands of the canvas back onto itself shifted sideways. Use
 *  sparingly; intensity 0 is a no-op. */
export function sliceGlitch(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
): void {
  if (intensity <= 0) return;
  const canvas = ctx.canvas;
  const slices = Math.floor(2 + intensity * 8);
  ctx.save();
  for (let i = 0; i < slices; i++) {
    const sy = Math.random() * h;
    const sh = 2 + Math.random() * 18 * intensity;
    const dx = (Math.random() - 0.5) * 40 * intensity;
    ctx.drawImage(canvas, 0, sy, w, sh, dx, sy, w, sh);
  }
  ctx.restore();
}

/** Memory-corruption blocks: scattered inverted/colour-shifted rectangles. */
export function corruptionBlocks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  color: string,
): void {
  if (amount <= 0) return;
  const n = Math.floor(amount * 30);
  ctx.save();
  ctx.globalCompositeOperation = "difference";
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const bw = 8 + Math.random() * 70;
    const bh = 2 + Math.random() * 10;
    ctx.globalAlpha = 0.4 + Math.random() * 0.5;
    ctx.fillRect(Math.random() * w, Math.random() * h, bw, bh);
  }
  ctx.restore();
}
