/** Fixed-reference frame clock. Supplies a clamped delta so a stall (tab in the
 *  background, GC pause) can never make the demo jump or run effects wildly. */
export class Clock {
  /** Seconds since start. */
  elapsed = 0;
  /** Seconds since previous frame, clamped to [0, 1/15]. */
  dt = 0;
  frame = 0;

  private last = performance.now() / 1000;
  private fpsAccum = 0;
  private fpsFrames = 0;
  fps = 60;

  tick(): number {
    const now = performance.now() / 1000;
    let dt = now - this.last;
    this.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > 1 / 15) dt = 1 / 15; // clamp big gaps
    this.dt = dt;
    this.elapsed += dt;
    this.frame++;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
    return dt;
  }
}
