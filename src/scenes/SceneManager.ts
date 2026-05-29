import { Scene, type FrameCtx } from "./Scene";

/**
 * Drives the scene reel. Scenes play in order and loop forever. Transitions are
 * a single upward push: the outgoing scene slides off the top while the next
 * rises from the bottom - so *all* motion, including between scenes, travels
 * bottom -> top, satisfying the demo's absolute single-direction rule. A glowing
 * scan-seam + brief glitch sells the tape splice. Final -> Boot both sit on
 * black, so the wrap is invisible: an endless loop with no hard cut.
 */
const TRANSITION = 1.1; // seconds

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class SceneManager {
  private index = 0;
  private transitioning = false;
  private transT = 0;
  private nextIndex = 0;

  private bufA: HTMLCanvasElement;
  private bufB: HTMLCanvasElement;
  private ctxA: CanvasRenderingContext2D;
  private ctxB: CanvasRenderingContext2D;

  constructor(
    private scenes: Scene[],
    private w: number,
    private h: number,
  ) {
    this.bufA = makeCanvas(w, h);
    this.bufB = makeCanvas(w, h);
    this.ctxA = this.bufA.getContext("2d")!;
    this.ctxB = this.bufB.getContext("2d")!;
    this.scenes[0]?.enter();
  }

  /** SPACE / auto-advance: begin a transition to the next scene. */
  advance(): void {
    if (this.transitioning) return;
    this.nextIndex = (this.index + 1) % this.scenes.length;
    const next = this.scenes[this.nextIndex];
    next.reset();
    next.enter();
    this.transitioning = true;
    this.transT = 0;
  }

  get currentName(): string {
    return this.scenes[this.index]?.name ?? "";
  }

  /** Renders the manager's current state onto the supplied main context. */
  draw(mainCtx: CanvasRenderingContext2D, common: Omit<FrameCtx, "ctx">): void {
    const cur = this.scenes[this.index];

    if (!this.transitioning) {
      cur.tick({ ...common, ctx: mainCtx });
      // Auto-advance when a timed scene completes.
      if (cur.done) this.advance();
      return;
    }

    // --- transition --------------------------------------------------------
    this.transT += common.dt / TRANSITION;
    const raw = Math.min(1, this.transT);
    const t = easeInOutCubic(raw);
    const next = this.scenes[this.nextIndex];

    // Render both scenes into their own buffers.
    this.ctxA.clearRect(0, 0, this.w, this.h);
    cur.tick({ ...common, ctx: this.ctxA });
    this.ctxB.clearRect(0, 0, this.w, this.h);
    next.tick({ ...common, ctx: this.ctxB });

    const offset = t * this.h;
    mainCtx.clearRect(0, 0, this.w, this.h);
    // Outgoing: slides up and off the top.
    mainCtx.drawImage(this.bufA, 0, -offset);
    // Incoming: rises from the bottom to fill.
    mainCtx.drawImage(this.bufB, 0, this.h - offset);

    // Glowing scan seam where the two meet.
    const seamY = this.h - offset;
    mainCtx.save();
    mainCtx.globalCompositeOperation = "lighter";
    const g = mainCtx.createLinearGradient(0, seamY - 14, 0, seamY + 14);
    g.addColorStop(0, "rgba(106,215,168,0)");
    g.addColorStop(0.5, "rgba(174,255,216,0.55)");
    g.addColorStop(1, "rgba(106,215,168,0)");
    mainCtx.fillStyle = g;
    mainCtx.fillRect(0, seamY - 14, this.w, 28);
    mainCtx.restore();

    if (raw >= 1) {
      cur.exit();
      this.index = this.nextIndex;
      this.transitioning = false;
    }
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
