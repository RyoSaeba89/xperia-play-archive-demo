/**
 * Window helpers with safe fallbacks.
 *
 * The packaged app runs inside a native WebView2 host (see scripts/Host.cs). The
 * host mirrors the HTML Fullscreen API onto the OS window (it listens for the
 * page entering/leaving fullscreen), so here we just use the standard browser
 * APIs - which also makes the dev server behave identically. No native client
 * library or RPC is involved.
 */

export function initNative(): void {
  // Nothing to initialise: the host handles focus + fullscreen natively, and the
  // browser APIs below cover the dev server. Kept as a no-op so callers don't
  // need to branch.
}

/** Best-effort: keep keyboard focus on the page content. */
export async function focusWindow(): Promise<void> {
  try {
    window.focus();
    (document.body as HTMLElement | null)?.focus?.();
  } catch {
    /* ignore */
  }
}

export async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    /* ignore */
  }
}
