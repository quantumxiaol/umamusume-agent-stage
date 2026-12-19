import type { Facing } from "../game/world";

// All campus bundles have the same 5 × 4 frame order. Verified against
// every atlas.json by the roster test; the browser only needs the PNGs.
const directions: Record<Facing, number> = { down: 0, left: 1, right: 2, up: 3 };
export function baseFrame(face: Facing, moving: boolean, phase: number) {
  const cell = (moving ? 12 : 0) + directions[face] * 2 + phase;
  return { x: (cell % 5) * 64, y: Math.floor(cell / 5) * 64 };
}

export function actorURL(key: string) {
  return "./characters/" + key + "/atlas.png";
}

export class ActorBank {
  private images = new Map<string, HTMLImageElement>();
  private failedUntil = new Map<string, number>();
  constructor(initial: string, image: HTMLImageElement) {
    this.images.set(initial, image);
  }
  get(key: string) {
    let image = this.images.get(key);
    if (!image) {
      if ((this.failedUntil.get(key) ?? 0) > Date.now()) return;
      image = new Image();
      this.images.set(key, image);
      image.onerror = () => {
        this.images.delete(key);
        this.failedUntil.set(key, Date.now() + 15000);
      };
      image.src = actorURL(key);
    }
    if (image.complete && image.naturalWidth === 320 && image.naturalHeight === 256) return image;
  }
}
