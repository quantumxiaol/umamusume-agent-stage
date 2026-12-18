import catalog from "virtual:tracen-motions";
import specs from "./motions.json";
import type { Facing } from "../game/world";

export type Motion = keyof typeof specs;
export const motions = Object.keys(specs) as Motion[];
export const specification = (name: Motion) => specs[name];

// A missing optional clip must fall back to the base atlas without a network request.
export function clipURL(bundle: string, motion: Motion) {
  const look = catalog[bundle];
  return look?.clips.includes(motion) ? look.dir + motion + ".png" : undefined;
}
export const animated = new Set(Object.keys(catalog));

export function clipFrame(motion: Motion, face: Facing, seconds: number) {
  const spec = specs[motion];
  const col = spec.directions.indexOf(face);
  if (col < 0) return;
  const row = Math.floor(seconds * spec.fps) % spec.frame_count;
  return { cutX: col * 64, cutY: row * 64 };
}

export class MotionBank {
  // null records an in-flight or invalid sheet. Never retry every draw tick.
  private images = new Map<string, HTMLImageElement | null>();
  frame(bundle: string, motion: Motion, face: Facing, seconds: number) {
    const url = clipURL(bundle, motion);
    if (!url) return;
    const cell = clipFrame(motion, face, seconds);
    if (!cell) return;
    const loaded = this.images.get(url);
    if (loaded) return { image: loaded, ...cell };
    if (loaded === null) return;
    this.images.set(url, null);
    const img = new Image();
    const spec = specs[motion];
    img.onload = () => {
      if (img.naturalWidth === 64 * spec.directions.length && img.naturalHeight === 64 * spec.frame_count)
        this.images.set(url, img);
    };
    img.src = url;
  }
}
