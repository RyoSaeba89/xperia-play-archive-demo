/**
 * AudioEngine
 * -----------
 * Plays the bundled tracker modules (.mod/.xm/.it) through libopenmpt running
 * in an AudioWorklet (chiptune3). Responsibilities:
 *
 *   - auto-discover tracks via the generated manifest
 *   - random playback with a guaranteed no-immediate-repeat order
 *   - soft cross-fade (fade-out / fade-in) between tracks
 *   - auto-continue when a track ends
 *   - expose a smoothed energy/bass/pulse signal for subtle visual reactivity
 *
 * chiptune3 is loaded as a raw static module from /vendor so the bundler never
 * touches the embedded WASM worklet.
 */

const CHIPTUNE_URL = "/vendor/chiptune/chiptune3.js";
const MANIFEST_URL = "/assets/music/manifest.json";
const MUSIC_BASE = "/assets/music/";

const MASTER_VOLUME = 0.85;
const FADE_OUT = 0.9; // seconds
const FADE_IN = 1.3; // seconds

// Minimal structural type for the dynamically imported player.
interface ChiptunePlayer {
  context: AudioContext;
  gain: GainNode;
  load(url: string): void;
  stop(): void;
  setRepeatCount(n: number): void;
  onInitialized(cb: () => void): void;
  onEnded(cb: () => void): void;
  onError(cb: (e: unknown) => void): void;
  onMetadata(cb: (meta: { title?: string }) => void): void;
}

export class AudioEngine {
  private player: ChiptunePlayer | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData = new Uint8Array(0);

  private playlist: string[] = [];
  private bag: number[] = []; // shuffled remaining indices
  private currentIndex = -1;
  private currentTitle = "";

  private ready = false;
  private started = false;
  private transitionTimer: number | null = null;

  // Smoothed reactive signals (0..1).
  energy = 0;
  bass = 0;
  pulse = 0;
  private bassAvg = 0;

  /** Loads the manifest and boots the worklet. Safe to call before the user
   *  gesture; actual sound only starts on {@link start}. */
  async init(): Promise<void> {
    // 1. discover tracks
    try {
      const res = await fetch(MANIFEST_URL, { cache: "no-store" });
      this.playlist = (await res.json()) as string[];
    } catch {
      this.playlist = [];
    }

    // 2. boot chiptune3 (raw module, not bundled)
    const path = CHIPTUNE_URL;
    const mod: any = await import(/* @vite-ignore */ path);
    this.player = new mod.ChiptuneJsPlayer({
      repeatCount: 0, // play once -> onEnded fires -> we advance
      stereoSeparation: 100,
      interpolationFilter: 0,
    }) as ChiptunePlayer;

    const player = this.player;

    // 3. analyser tap on the master gain for reactivity
    const ctx = player.context;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.7;
    player.gain.connect(analyser);
    this.analyser = analyser;
    this.freqData = new Uint8Array(analyser.frequencyBinCount);

    // 4. start silent; we ramp in on first play
    player.gain.gain.value = 0;

    player.onMetadata((meta) => {
      if (meta && typeof meta.title === "string" && meta.title.trim()) {
        this.currentTitle = meta.title.trim();
      }
    });
    player.onEnded(() => this.advance(false));
    player.onError(() => {
      // Bad/unsupported module - skip to the next one shortly.
      window.setTimeout(() => this.advance(false), 200);
    });

    await new Promise<void>((resolve) => {
      player.onInitialized(() => {
        this.ready = true;
        resolve();
      });
      // If it was already initialized before we attached (unlikely), don't hang.
      window.setTimeout(() => resolve(), 4000);
    });
  }

  /** Resumes the AudioContext (requires a user gesture) and starts playback. */
  async start(): Promise<void> {
    if (this.started || !this.player) return;
    this.started = true;
    try {
      await this.player.context.resume();
    } catch {
      /* ignore */
    }
    this.advance(false);
  }

  /** User-requested skip (M key): fade the current track out, then advance. */
  skip(): void {
    if (!this.started) return;
    this.rampGain(0, FADE_OUT);
    this.clearTransition();
    this.transitionTimer = window.setTimeout(
      () => this.advance(true),
      FADE_OUT * 1000,
    );
  }

  get trackTitle(): string {
    return this.currentTitle || this.currentName || "";
  }

  get currentName(): string {
    return this.currentIndex >= 0 ? this.playlist[this.currentIndex] ?? "" : "";
  }

  get trackCount(): number {
    return this.playlist.length;
  }

  /** Pulls per-frame analyser data and smooths the reactive signals. */
  update(dt: number): void {
    if (!this.analyser) return;
    this.analyser.getByteFrequencyData(this.freqData as Uint8Array<ArrayBuffer>);
    const bins = this.freqData.length;
    if (bins === 0) return;

    let sum = 0;
    let bassSum = 0;
    const bassBins = Math.max(1, Math.floor(bins / 12));
    for (let i = 0; i < bins; i++) {
      const v = this.freqData[i] / 255;
      sum += v;
      if (i < bassBins) bassSum += v;
    }
    const rawEnergy = sum / bins;
    const rawBass = bassSum / bassBins;

    // Exponential smoothing, framerate independent.
    const k = 1 - Math.pow(0.001, dt);
    this.energy += (rawEnergy - this.energy) * k;
    this.bass += (rawBass - this.bass) * k;

    // Simple beat pulse: bass spikes above its slow average.
    this.bassAvg += (rawBass - this.bassAvg) * (1 - Math.pow(0.05, dt));
    if (rawBass > this.bassAvg * 1.35 + 0.04) {
      this.pulse = Math.min(1, this.pulse + 0.6);
    }
    this.pulse *= Math.pow(0.02, dt); // decay
  }

  // --- internals -----------------------------------------------------------

  private clearTransition(): void {
    if (this.transitionTimer !== null) {
      window.clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
  }

  /** Advance to the next track. `fade` only controls whether we already faded
   *  out (manual skip) vs. starting fresh after a natural end. */
  private advance(_fade: boolean): void {
    if (!this.ready || !this.player || this.playlist.length === 0) return;
    this.clearTransition();
    const next = this.pickNext();
    this.currentIndex = next;
    this.currentTitle = "";
    const url = MUSIC_BASE + encodeURIComponent(this.playlist[next]);

    // Start silent and ramp in for a soft entrance regardless of how we got here.
    this.player.gain.gain.cancelScheduledValues(this.player.context.currentTime);
    this.player.gain.gain.value = 0;
    this.player.setRepeatCount(0);
    this.player.load(url);
    this.rampGain(MASTER_VOLUME, FADE_IN);
  }

  /** Anti-repeat shuffle bag: never returns the same track twice in a row. */
  private pickNext(): number {
    if (this.playlist.length === 1) return 0;
    if (this.bag.length === 0) {
      this.bag = this.playlist.map((_, i) => i);
      // Fisher-Yates
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      // Guarantee the first pick of the new bag isn't the track we just played.
      if (this.bag[this.bag.length - 1] === this.currentIndex && this.bag.length > 1) {
        const last = this.bag.length - 1;
        [this.bag[last], this.bag[0]] = [this.bag[0], this.bag[last]];
      }
    }
    return this.bag.pop()!;
  }

  private rampGain(target: number, dur: number): void {
    if (!this.player) return;
    const g = this.player.gain.gain;
    const now = this.player.context.currentTime;
    const from = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(from, now);
    g.linearRampToValueAtTime(target, now + dur);
  }
}
