import assets from "virtual:tracen-assets";
import type { Facing } from "../game/world";

// All campus bundles have the same 5 × 4 frame order. Verified against
// every atlas.json by the roster test; the browser only needs the PNGs.
const directions: Record<Facing, number> = { down: 0, left: 1, right: 2, up: 3 };
export function baseFrame(face: Facing, moving: boolean, phase: number) {
  const cell = (moving ? 12 : 0) + directions[face] * 2 + phase;
  return { x: (cell % 5) * 64, y: Math.floor(cell / 5) * 64 };
}

export function actorURL(key: string) {
  return assets.actors[key] ?? "./characters/" + key + "/atlas.png";
}

// Loaded sheet, in-flight request (null), or the earliest retry time.
// Only retry on demand so off-screen characters never start background timers.
export class SpriteSheets {
  private entries = new Map<string, HTMLImageElement | null | number>();
  seed(url: string, image: HTMLImageElement) {
    this.entries.set(url, image);
  }
  get(url: string, width: number, height: number) {
    const entry = this.entries.get(url);
    if (entry === null || (typeof entry === "number" && entry > Date.now())) return;
    if (typeof entry === "object") return entry;
    this.entries.set(url, null);
    const image = new Image();
    const failed = () => {
      this.entries.set(url, Date.now() + 15_000);
    };
    image.onerror = failed;
    image.onload = () => {
      if (image.naturalWidth === width && image.naturalHeight === height) this.entries.set(url, image);
      else failed();
    };
    image.src = url;
  }
}

export class ActorBank {
  private sheets = new SpriteSheets();
  constructor(initial: string, image: HTMLImageElement) {
    if (image.naturalWidth === 320 && image.naturalHeight === 256) this.sheets.seed(actorURL(initial), image);
  }
  get(key: string) {
    return this.sheets.get(actorURL(key), 320, 256);
  }
}
