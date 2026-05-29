/**
 * XPERIA PLAY ARCHIVE - demoscene preservation tribute.
 * Entry point: loads + parses the archive text, builds the scene reel, boots the
 * audio engine and runs the render loop (scene compositing -> CRT post-process).
 *
 * Pipeline:
 *   archive.txt --parse--> ArchiveModel --> Scenes
 *   Scenes --draw--> sceneCanvas (flat 1280x720) --> CRT (WebGL) --> #output
 *   tracker modules --> AudioEngine (worklet) --> speakers + analyser (reactivity)
 */
import { parseArchive, type ArchiveModel } from "./parser/ArchiveParser";
import { AudioEngine } from "./audio/AudioEngine";
import { CRT } from "./render/CRT";
import { Clock } from "./core/Clock";
import { Input } from "./core/Input";
import { initNative, focusWindow, toggleFullscreen } from "./core/Native";
import { Palette, text, MONO } from "./render/Theme";
import { SceneManager } from "./scenes/SceneManager";
import { Scene } from "./scenes/Scene";
import { BootScene } from "./scenes/BootScene";
import { IndexerScene } from "./scenes/IndexerScene";
import { DatabaseScene } from "./scenes/DatabaseScene";
import { StatusScene } from "./scenes/StatusScene";
import { CreditsScene } from "./scenes/CreditsScene";
import { FinalScene } from "./scenes/FinalScene";

// Fixed internal resolution. Scenes are authored against this flat buffer; the
// CRT pass stretches it to the window, which only enriches the tube look.
const VW = 1280;
const VH = 720;
const ARCHIVE_URL = "/resources/archive.txt";
const MAX_PIXEL_RATIO = 1.5;

function fatal(msg: string): void {
  const el = document.getElementById("fatal")!;
  el.style.display = "flex";
  el.textContent = "ARCHIVE FAULT\n\n" + msg;
  // eslint-disable-next-line no-console
  console.error(msg);
}

async function loadArchive(): Promise<ArchiveModel> {
  const res = await fetch(ARCHIVE_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not load ${ARCHIVE_URL} (${res.status})`);
  return parseArchive(await res.text());
}

function buildScenes(model: ArchiveModel): Scene[] {
  return [
    new BootScene(model.ascii),
    new IndexerScene(model),
    new DatabaseScene(model.games),
    new StatusScene(model),
    new CreditsScene(model),
    new FinalScene(model),
  ];
}

async function boot(): Promise<void> {
  const output = document.getElementById("output") as HTMLCanvasElement;
  const bootEl = document.getElementById("boot")!;

  // Flat scene buffer.
  const scene = document.createElement("canvas");
  scene.width = VW;
  scene.height = VH;
  const sceneCtx = scene.getContext("2d", { alpha: false })!;

  let crt: CRT;
  try {
    crt = new CRT(output, scene);
  } catch (e) {
    fatal((e as Error).message);
    return;
  }

  // Bring up the native bridge (focus + fullscreen) if running packaged.
  initNative();

  const model = await loadArchive();
  const manager = new SceneManager(buildScenes(model), VW, VH);
  const audio = new AudioEngine();
  const clock = new Clock();
  const input = new Input();

  // Now-playing readout (static, fades out - no motion, respects the scroll rule).
  let lastTrack = "";
  let trackHudTimer = 0;

  // --- input --------------------------------------------------------------
  input.on("next-scene", () => manager.advance());
  input.on("next-track", () => audio.skip());
  input.on("crt", () => crt.toggle());
  input.on("fullscreen", () => void toggleFullscreen());

  // --- resize -------------------------------------------------------------
  const resize = (): void => {
    const pr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    crt.resize(
      Math.max(2, Math.floor(window.innerWidth * pr)),
      Math.max(2, Math.floor(window.innerHeight * pr)),
    );
  };
  window.addEventListener("resize", resize);
  resize();

  // Kick off audio loading in the background (sound starts on user gesture).
  audio.init().catch((e) => console.warn("audio init failed:", e));

  // --- main loop ----------------------------------------------------------
  let started = false;
  const common = () => ({
    w: VW,
    h: VH,
    time: clock.elapsed,
    dt: clock.dt,
    audio,
  });

  const frame = (): void => {
    clock.tick();
    audio.update(clock.dt);

    manager.draw(sceneCtx, common());

    // now-playing HUD: persistent in the bottom-right corner, in bright phosphor
    // for visibility, brightening further briefly each time the track changes.
    const track = audio.trackTitle;
    if (track && track !== lastTrack) {
      lastTrack = track;
      trackHudTimer = 4.5;
    }
    if (track) {
      if (trackHudTimer > 0) trackHudTimer -= clock.dt;
      const highlight = Math.max(0, trackHudTimer / 4.5);
      const label = "♪ " + prettyTrack(track);
      const fs = 17;
      // Measure for a subtle backing strip so the text stays legible over both
      // the CRT corner vignette and any busy scene behind it.
      sceneCtx.save();
      sceneCtx.font = `${fs}px ${MONO}`;
      const tw = sceneCtx.measureText(label).width + label.length; // ~letterSpacing
      sceneCtx.restore();
      const right = VW - 14;
      const padX = 10;
      const left = right - tw - padX * 2;
      const cy = VH - 20;
      sceneCtx.save();
      sceneCtx.fillStyle = "rgba(2,10,7,0.5)";
      sceneCtx.fillRect(left, cy - fs, right - left, fs * 1.7);
      sceneCtx.restore();
      text(sceneCtx, {
        text: label,
        x: right - padX,
        y: cy,
        align: "right",
        size: fs,
        color: highlight > 0.3 ? Palette.phosphorBright : Palette.phosphor,
        glow: 10 + 8 * highlight,
        glowColor: Palette.phosphor,
        alpha: 0.9 + 0.1 * highlight,
        letterSpacing: "1px",
      });
    }

    crt.render(clock.elapsed, audio.energy, clock.dt);
    requestAnimationFrame(frame);
  };

  const start = (): void => {
    if (started) return;
    started = true;
    bootEl.classList.add("hidden");
    void focusWindow();
    audio.start().catch(() => {});
    clock.tick(); // reset dt so the first frame doesn't carry the load time
    requestAnimationFrame(frame);
  };

  // Pull focus immediately so the very first keystroke reaches the page.
  void focusWindow();

  // Boot gate: any key / click / touch inserts the cartridge.
  const gate = (): void => start();
  window.addEventListener("keydown", gate, { once: true });
  window.addEventListener("pointerdown", gate, { once: true });
}

function prettyTrack(name: string): string {
  return name.replace(/\.(mod|xm|it)$/i, "").replace(/[_]/g, " ").toUpperCase();
}

boot().catch((e) => fatal((e as Error).message ?? String(e)));
