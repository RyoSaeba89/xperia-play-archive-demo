# XPERIA PLAY ARCHIVE — Preservation Demo

A looping **demoscene production** that turns the Xperia Play archive `.txt` into
an animated, chiptune-scored audiovisual tribute. Amiga cracktro / ANSI BBS /
Fairlight energy — CRT phosphor, scanlines, glitch, copper bars, parallax — not a
website.

> *"A forgotten underground tribute demo made by scene coders to preserve Xperia
> Play history."*

Built with **TypeScript + Canvas/WebGL2 + Web Audio**, packaged as a native
Windows app with **Tauri** (Rust + system WebView2).

---

## Run it (Windows)

Grab `XperiaPlayArchive.exe` from the [latest release](../../releases/latest) and
double-click it. It's a single, self-contained native executable (~5 MB) — the
web bundle, 158 chiptunes and the archive text are embedded inside it. It renders
through the **WebView2** runtime that ships with Windows 10/11; nothing else to
install.

**Click** to go back in time (this also unlocks audio, which browsers gate behind
a user gesture). Then it plays and loops forever.

### Controls

| Key   | Action                       |
|-------|------------------------------|
| SPACE | Next scene (debug)           |
| M     | Next random track            |
| F     | Toggle fullscreen            |
| C     | Toggle CRT post-processing   |

Everything else is autoplay.

---

## The experience

Text always scrolls in **one direction only — bottom → top** (an absolute rule),
including the scene-to-scene transitions, which are a single upward push. The loop
is seamless: the final scene powers the tube *off*, the boot scene powers it *on*,
so the wrap is invisible.

1. **BOOT** — CRT power-on, static, the giant archive ASCII fragments in through
   memory-corruption glitches and a settling sine warp; the title stabilises.
2. **INDEXER** — the install instructions reframed as an underground archive being
   reconstructed: a terminal that mounts and "scans" each package folder.
3. **DATABASE** — the huge games list flowing upward in parallax columns, with a
   random title periodically spotlighted (`FOUND: … / STATUS: PLAYABLE`).
4. **STATUS** — the preservation figures as giant count-up typography
   (`1138 VERIFIED / 1166 PRESERVED / +95 UNKNOWN`).
5. **CREDITS** — the Spanish preservation message and the people behind it, as a
   slow, respectful end-scroller. The emotional climax.
6. **FINAL** — `ANDROID IS READY TO PLAY`, then a CRT power-off → loop.

### Audio

158 bundled `.mod` / `.xm` / `.it` tracker modules play through **libopenmpt** in
an AudioWorklet (chiptune3): random order, never the same track twice in a row,
soft fade between tracks, auto-continue, and a subtle analyser feed so visuals
breathe with the music. The current track is shown, bottom-right.

---

## Data is the source of truth

Nothing is hardcoded. The archive `.txt` is split on `=====` separators and each
block is classified (with structural fallbacks) into the scenes above. Drop in a
different archive file with the same conventions and it still works. Music is
auto-discovered: drop new modules into `public/assets/music/` and rebuild.

---

## Build it yourself

See **[docs/BUILD.md](docs/BUILD.md)** for the full setup. The short version, on
Windows with Node 18+ and the Rust + MSVC toolchain installed:

```bash
npm install
npm run build           # -> Tauri installer + src-tauri/target/release/XperiaPlayArchive.exe
npm run build:portable  # just the standalone .exe (no installer)
npm run tauri:dev       # hot-reload dev window
npm run dev             # plain web dev server (browser) at http://127.0.0.1:5173
```

A GitHub Actions workflow (`.github/workflows/build-tauri.yml`) builds the exe in
the cloud and attaches it to a release on every `v*` tag — no local toolchain
required.

Architecture and rendering details: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Antivirus note

The release exe is **unsigned**, so SmartScreen may warn on first run ("More info
→ Run anyway"), and a few aggressive engines may flag it heuristically. As a
native Rust binary it avoids the patterns that plague .NET self-extractors, but
the definitive fixes are to **code-sign** it or, for a Microsoft `Wacatac` false
positive, submit it at <https://www.microsoft.com/en-us/wdsi/filesubmission>.
See [docs/BUILD.md](docs/BUILD.md#code-signing--antivirus) for details.

---

## License & credits

The demo code is MIT (see below). The bundled tracker modules and the Xperia Play
archive content belong to their respective authors and the preservation community
— credited in the demo's final scenes. This is a non-commercial tribute.
