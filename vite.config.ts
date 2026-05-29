import { defineConfig } from "vite";

// The app is always served from the web-root (Vite dev server, `vite preview`,
// and the Neutralino internal http server all mount at "/"), so we keep the
// default base. The chiptune3 audio worklet + its embedded libopenmpt WASM live
// in `public/vendor/chiptune/` and are loaded as raw static assets at runtime,
// which is why they must NOT be processed by the bundler.
export default defineConfig({
  base: "/",
  server: {
    port: 5173,
    host: "127.0.0.1",
  },
  build: {
    // Web build lands in web/; Neutralino packages it and emits the .exe to dist/.
    target: "es2022",
    outDir: "web",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4096,
  },
});
