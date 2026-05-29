/** Upward-drifting starfield. Honours the global single-direction rule: every
 *  star moves bottom -> top, wrapping when it leaves the top edge. Three depth
 *  layers give pseudo-parallax. */
export class Starfield {
  private xs: Float32Array;
  private ys: Float32Array;
  private z: Float32Array; // 0..1 depth (also speed/brightness)

  constructor(
    private count: number,
    private w: number,
    private h: number,
  ) {
    this.xs = new Float32Array(count);
    this.ys = new Float32Array(count);
    this.z = new Float32Array(count);
    for (let i = 0; i < count; i++) this.respawn(i, Math.random() * h);
  }

  private respawn(i: number, y: number): void {
    this.xs[i] = Math.random() * this.w;
    this.ys[i] = y;
    this.z[i] = 0.2 + Math.random() * 0.8;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }

  update(dt: number, speed = 1): void {
    for (let i = 0; i < this.count; i++) {
      this.ys[i] -= (12 + this.z[i] * 70) * speed * dt;
      if (this.ys[i] < -2) this.respawn(i, this.h + 2);
    }
  }

  draw(ctx: CanvasRenderingContext2D, color = "#9affd0", energy = 0): void {
    ctx.save();
    for (let i = 0; i < this.count; i++) {
      const z = this.z[i];
      const a = (0.15 + z * 0.7) * (0.85 + energy * 0.3);
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = color;
      const s = z * 1.8 + 0.4;
      ctx.fillRect(this.xs[i], this.ys[i], s, s);
    }
    ctx.restore();
  }
}
