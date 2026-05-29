import type { AudioEngine } from "../audio/AudioEngine";

/** Everything a scene needs to render one frame. */
export interface FrameCtx {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  time: number; // global seconds
  dt: number;
  audio: AudioEngine;
}

/** Base scene. Subclasses set a `duration` (seconds) after which the manager
 *  advances, and implement `draw`. `age`/`progress` track local time. */
export abstract class Scene {
  age = 0;
  abstract readonly duration: number;
  readonly name: string = "scene";

  enter(): void {}
  exit(): void {}

  /** Advances local time then renders. */
  tick(f: FrameCtx): void {
    this.age += f.dt;
    this.draw(f);
  }

  protected abstract draw(f: FrameCtx): void;

  get progress(): number {
    return this.duration > 0 ? Math.min(1, this.age / this.duration) : 0;
  }

  get done(): boolean {
    return this.age >= this.duration;
  }

  reset(): void {
    this.age = 0;
  }
}
