# BUILD — XPERIA PLAY ARCHIVE

How to build the demo from source into a native Windows executable with Tauri.

---

## 1. Prerequisites

The app is a web frontend (TypeScript + Canvas/WebGL2) wrapped by a tiny Rust
shell (Tauri v2) that hosts it in the system WebView2 control.

| Requirement | Notes |
|-------------|-------|
| **Node.js 18+** | builds the web bundle (Vite + TypeScript) |
| **Rust (stable)** | the Tauri shell; install with [rustup](https://rustup.rs) — `x86_64-pc-windows-msvc` host |
| **MSVC build tools** | the linker + Windows SDK. Install "Desktop development with C++" via the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) |
| **WebView2 Runtime** | preinstalled on Windows 10/11; the demo renders through it |

Quick toolchain check:

```powershell
node --version
cargo --version          # from rustup; needs %USERPROFILE%\.cargo\bin on PATH
where.exe link.exe       # MSVC linker (via Build Tools); cargo finds it automatically
```

> Rust installs entirely in user space (no admin). The MSVC Build Tools install
> does require elevation. `cargo`/`rustc` are added to a **new** shell's PATH, so
> open a fresh terminal after installing rustup.

---

## 2. Install dependencies

```bash
npm install
```

This pulls Vite, TypeScript, the Tauri CLI (`@tauri-apps/cli`), `chiptune3`
(libopenmpt audio worklet) and the dev tooling. Rust crates are fetched on the
first Tauri build.

---

## 3. Build

| Command | Output |
|---------|--------|
| `npm run build` | `tauri build` — NSIS installer **and** the portable exe |
| `npm run build:portable` | `tauri build --no-bundle` — just the standalone exe (fastest) |
| `npm run build:web` | the web bundle only, into `web/` (no Rust) |

Artifacts:

```
src-tauri/target/release/XperiaPlayArchive.exe          <- portable, single file (~5 MB)
src-tauri/target/release/bundle/nsis/*-setup.exe        <- installer (only with `npm run build`)
```

The portable exe is fully self-contained: the web bundle is embedded at compile
time and served to WebView2 over a private `http://tauri.localhost` origin (a
secure context, required by the AudioWorklet). It only needs the WebView2 runtime
present on the target machine.

> The first `tauri build` compiles ~430 Rust crates (a few minutes). Subsequent
> builds are incremental and fast.

### Pipeline

`tauri build` runs `beforeBuildCommand` = `npm run build:web` first, which:

1. `scripts/manifest.mjs` — indexes `public/assets/music/*.{mod,xm,it}` into a
   `manifest.json` the runtime fetches (browsers can't list directories).
2. `scripts/make-icon.mjs` — generates the app icon (`.png` + `.ico`) procedurally
   and stages it into `src-tauri/icons/`.
3. `tsc --noEmit` — type-checks.
4. `vite build` — bundles to `web/`.

Then Tauri compiles the Rust shell and embeds `web/`.

---

## 4. Develop

```bash
npm run tauri:dev   # native window, hot-reloads on web changes
npm run dev         # plain browser dev server at http://127.0.0.1:5173
npm run smoke       # headless runtime check (Edge) — see scripts/smoke.mjs
```

`npm run dev` is the fastest loop for visuals; `tauri:dev` is for verifying the
native window / fullscreen behaviour.

---

## 5. CI / cloud build

`.github/workflows/build-tauri.yml` builds on a `windows-latest` runner (which has
Rust + MSVC + WebView2). It triggers on `workflow_dispatch` and on `v*` tags, and
attaches the portable exe (and NSIS installer) to the run's artifacts / the GitHub
Release for the tag.

To cut a release:

```bash
git tag v1.0.0
git push origin v1.0.0      # -> workflow builds and publishes the release exe
```

---

## 6. Code signing & antivirus

The exe is **unsigned**, so:

- **SmartScreen** may show "Windows protected your PC" on first run on other
  machines → *More info → Run anyway*. Reputation accrues over downloads, or is
  bypassed entirely by signing.
- A few **heuristic/ML engines** may false-positive. A native Rust binary avoids
  the reflective-loading / self-extracting patterns that trigger most of them, but
  unsigned binaries are never fully immune.

Definitive fixes:

1. **Code-sign** with a trusted certificate:

   ```powershell
   signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 `
     /f your-cert.pfx /p <password> `
     src-tauri\target\release\XperiaPlayArchive.exe
   ```

   Tauri can also sign automatically — set `bundle.windows.certificateThumbprint`
   (and related fields) in `src-tauri/tauri.conf.json`.

2. **Report a false positive** (e.g. Microsoft `Trojan:Win32/Wacatac.*!ml`) at
   <https://www.microsoft.com/en-us/wdsi/filesubmission> — choose "Microsoft
   Defender", submit as a developer / false positive. Cloud verdicts usually clear
   within hours for all users.

---

## 7. Project layout

```
index.html                 web entry
src/                        TypeScript demo (parser, audio, render, scenes) — see ARCHITECTURE.md
public/                     static assets bundled by Vite
  resources/archive.txt       source text (auto-loaded, auto-parsed)
  assets/music/*.{mod,xm,it}  tracker modules (auto-discovered)
  vendor/chiptune/            libopenmpt AudioWorklet (served raw)
scripts/
  manifest.mjs                indexes the music folder
  make-icon.mjs               procedural app icon (.png + .ico)
  smoke*.mjs                  headless runtime verification
src-tauri/                  Tauri (Rust) shell
  Cargo.toml, build.rs, src/main.rs
  tauri.conf.json             window + bundle config; frontendDist -> ../web
  capabilities/default.json   (no IPC commands; core defaults only)
vite.config.ts, tsconfig.json
.github/workflows/build-tauri.yml
```
