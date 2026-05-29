# ARCHITECTURE — XPERIA PLAY ARCHIVE

A demoscene production: a looping, chiptune-scored audiovisual rendering of the
Xperia Play archive text. The runtime is a clean TypeScript app drawing to a
Canvas, post-processed by a WebGL2 CRT shader, with tracker-module audio via an
AudioWorklet. Tauri wraps it as a native Windows app.

```
archive.txt ──parse──▶ ArchiveModel ──▶ Scenes
Scenes ──draw──▶ sceneCanvas (flat 1280×720) ──▶ CRT (WebGL2) ──▶ #output
tracker modules ──▶ AudioEngine (libopenmpt worklet) ──▶ speakers + analyser ──▶ reactivity
                         the whole web app is hosted by Tauri in system WebView2
```

---

## Runtime data flow

1. **`main.ts`** boots: loads `/resources/archive.txt`, parses it, builds the
   six scenes, wires input + audio, and starts the render loop.
2. **`ArchiveParser`** splits the text on `=====` separators and classifies each
   block into a structured `ArchiveModel` (ascii art, instructions, status,
   games, credits).
3. Each frame the **`SceneManager`** advances/ticks the current scene, drawing
   onto a flat **1280×720 `sceneCanvas`**.
4. **`CRT`** uploads that canvas as a texture and renders it through a single
   fragment shader to the visible `#output` WebGL canvas (scaled to the window).
5. **`AudioEngine`** plays tracker modules in a worklet and exposes a smoothed
   energy/bass/pulse signal that scenes read for subtle reactivity.

---

## Modules (`src/`)

### `parser/ArchiveParser.ts`
Pure function `parseArchive(text) → ArchiveModel`. Splits on runs of `=`,
classifies blocks by keyword **with structural fallbacks** (e.g. the art block is
otherwise the one with the widest lines; the games block the one with the most
short lines). Extracts instruction groups + folder "tokens", status numbers
(verified / total / untested), the games list, and the credits (message body,
names, final quote). Nothing is hardcoded, so a future archive file with the same
conventions still produces sensible scenes.

### `audio/AudioEngine.ts`
Loads the auto-generated `manifest.json`, then dynamically imports `chiptune3`
(libopenmpt in an AudioWorklet) from `/vendor/chiptune/` (served raw so the
bundler never touches the embedded WASM). Provides:

- **random, no-immediate-repeat** playback (a shuffle bag);
- **soft fades** between tracks and **auto-continue** on track end;
- an **AnalyserNode** tap on the master gain → smoothed `energy`, `bass`, `pulse`
  for music-reactive visuals (kept subtle).

### `render/`
- **`CRT.ts`** — WebGL2 post-process. One fullscreen pass: barrel curvature,
  scanlines + aperture-grille mask, chromatic aberration, cheap bloom, a gentle
  vignette, brightness flicker, a slow rolling VHS band, and fine noise. A blended
  `uAmount` lets the **C** key dissolve the effect on/off. Cheap enough for 60 FPS.
- **`Theme.ts`** — the phosphor palette and canvas text helpers (glow via
  `shadowBlur`, fit-to-width sizing).
- **`effects/`** — `Starfield` (upward parallax), `CopperBars` (Amiga-style
  gradient bands), `Glitch` (slice tearing + memory-corruption blocks).

### `scenes/`
- **`Scene.ts`** — base class: local `age`, `duration`, `tick()` → `draw()`.
- **`SceneManager.ts`** — plays scenes in order and loops forever. Transitions are
  a **single upward push** (outgoing slides off the top, next rises from the
  bottom) rendered via two reused offscreen buffers + a glowing scan seam, so
  *all* motion travels bottom → top. Final → Boot both sit on black, making the
  wrap invisible.
- **`BootScene`** (ASCII reveal), **`IndexerScene`** (terminal scan of the
  instructions), **`DatabaseScene`** (parallax game columns + random spotlight),
  **`StatusScene`** (count-up typography), **`CreditsScene`** (end-scroller),
  **`FinalScene`** ("ANDROID IS READY TO PLAY" + CRT power-off).

### `core/`
- **`Clock.ts`** — framerate-independent, clamped delta (a stall can't make the
  demo jump).
- **`Input.ts`** — keyboard router (SPACE / M / F / C).
- **`Native.ts`** — thin window helpers (focus, fullscreen) using standard browser
  APIs; the Tauri shell mirrors HTML fullscreen onto the OS window. No IPC.

### `main.ts`
Wires it together: parser → scenes → `SceneManager`, `AudioEngine`, `CRT`, the
boot/click gate (required for the audio autoplay gesture), the resize handler, the
now-playing HUD (bottom-right), and the `requestAnimationFrame` loop.

---

## Rendering & performance

- Scenes draw to **one flat 1280×720 canvas**; the CRT pass stretches it to the
  window, which only enriches the tube look.
- Target **60 FPS**: clamped delta, batched fills, a **single** shader pass with a
  handful of texture taps, reused offscreen buffers (only during transitions),
  and modest particle counts.
- The **single-direction text rule** is absolute: every scrolling element, and the
  inter-scene transitions, move bottom → top. Static titles are allowed; nothing
  ever reverses or bounces.

---

## Native shell (`src-tauri/`)

A minimal **Tauri v2** app:

- `tauri.conf.json` — one 1280×720 window; `build.frontendDist = "../web"` embeds
  the prebuilt web bundle into the binary; `build.beforeBuildCommand` runs
  `npm run build:web`; `security.csp = null` (the bundled app needs workers + WASM
  + the audio worklet).
- `src/main.rs` — default Tauri builder, no custom commands. The frontend is a
  pure web app; it uses **no Tauri IPC**, so `capabilities/default.json` grants
  only `core:default`.
- Output: a single native Rust exe that serves the embedded assets to WebView2
  over `http://tauri.localhost` (a secure context).

Because it's a native binary that drops/launches nothing and loads no code
reflectively, it avoids the antivirus heuristics that plague self-extracting
launchers. See [BUILD.md](BUILD.md#code-signing--antivirus).

---

## Build tooling (`scripts/`)

- **`manifest.mjs`** — scans `public/assets/music/` → `manifest.json` (auto music
  discovery; runs before every build).
- **`make-icon.mjs`** — procedurally renders the phosphor play-triangle icon and
  encodes both PNG and ICO (no native deps), staged for Tauri.
- **`smoke.mjs` / `smoke-credits.mjs`** — headless runtime verification: drive the
  web build in Edge via `puppeteer-core`, screenshot each scene, fail on any
  console error.
