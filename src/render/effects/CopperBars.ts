/** Amiga-style copper bars: smooth horizontal colour bands rendered as vertical
 *  gradients. They drift slowly upward and breathe subtly with the music. Pure
 *  background coder-art - no text, so the single-direction rule is unaffected. */
export class CopperBars {
  private phase = 0;

  constructor(private colors: [number, number, number][]) {}

  update(dt: number): void {
    this.phase += dt * 0.15;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    energy = 0,
    alpha = 0.5,
  ): void {
    const bars = this.colors.length;
    const spacing = h / bars;
    const barH = spacing * (0.9 + energy * 0.5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha;
    for (let i = 0; i < bars; i++) {
      // Each bar centre rides a slow sine and the whole stack scrolls upward.
      const base = ((i + 0.5) * spacing - this.phase * h) % h;
      const cy = (base + h) % h;
      const wobble = Math.sin(this.phase * 2 + i * 0.9) * spacing * 0.25;
      const center = (cy + wobble + h) % h;
      const [r, g, b] = this.colors[i];
      const grad = ctx.createLinearGradient(0, center - barH / 2, 0, center + barH / 2);
      grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},0.9)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, center - barH / 2, w, barH);
    }
    ctx.restore();
  }
}
