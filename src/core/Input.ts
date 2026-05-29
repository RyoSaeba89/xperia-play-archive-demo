/** Minimal keyboard router. The demo is autoplay; these are the only bindings.
 *  SPACE advances scenes (debug), M skips track, F toggles fullscreen, C toggles
 *  the CRT post-processing. */
export type InputAction = "next-scene" | "next-track" | "fullscreen" | "crt";

type Handler = () => void;

export class Input {
  private handlers = new Map<InputAction, Handler[]>();

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => this.onKey(e));
  }

  on(action: InputAction, handler: Handler): void {
    const list = this.handlers.get(action) ?? [];
    list.push(handler);
    this.handlers.set(action, list);
  }

  private fire(action: InputAction): void {
    for (const h of this.handlers.get(action) ?? []) h();
  }

  private onKey(e: KeyboardEvent): void {
    switch (e.code) {
      case "Space":
        e.preventDefault();
        this.fire("next-scene");
        break;
      case "KeyM":
        this.fire("next-track");
        break;
      case "KeyF":
        this.fire("fullscreen");
        break;
      case "KeyC":
        this.fire("crt");
        break;
    }
  }
}
