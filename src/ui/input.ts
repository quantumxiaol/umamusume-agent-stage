import type { View } from "../art/view";
import type { Campus } from "../game/simulation";
import type { Hud } from "./hud";
import type { Sound } from "./sound";

export function bindControls(
  canvas: HTMLCanvasElement,
  g: Campus,
  view: View,
  hud: Hud,
  soundtrack: Sound,
  signal: AbortSignal,
) {
  const keys = new Set<string>();
  const loading = document.querySelector<HTMLElement>("#loading")!;
  const pick = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return view.locate(
      ((e.clientX - r.left) * view.width) / r.width,
      ((e.clientY - r.top) * view.height) / r.height,
    );
  };
  document.addEventListener("pointerdown", () => soundtrack.unlock(), { signal, capture: true });
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (g.page || g.coaching || g.observing || e.button !== 0) return;
      const { p, target } = pick(e);
      g.moveTo(p, target);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      view.hover = pick(e).target;
      canvas.style.cursor = view.hover ? "pointer" : "crosshair";
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!loading.hidden) return;
      if (hud.talk.active) {
        if (!e.isComposing && e.key === "Escape") {
          e.preventDefault();
          hud.talk.close();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (
        e.key !== "Escape" &&
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.matches("input, textarea, select"))
      )
        return;
      if (e.target instanceof HTMLButtonElement && ["Enter", " "].includes(e.key)) return;
      const key = e.key.toLowerCase();
      if ([" ", "arrowdown", "arrowup", "arrowleft", "arrowright"].includes(key)) e.preventDefault();
      if (e.repeat) return;
      soundtrack.unlock();
      if (!g.page) keys.add(key);
      hud.key(key);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()), { signal });
  window.addEventListener("blur", () => keys.clear(), { signal });
  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  return (dt: number) => {
    if (g.page || g.observing || g.coaching) keys.clear();
    g.tick(dt, held("d", "arrowright") - held("a", "arrowleft"),
      held("s", "arrowdown") - held("w", "arrowup"), keys.has("shift"));
  };
}
