/// <reference types="vite/client" />
import specs from "./motions.json";
import type { Facing } from "../game/world";

export type Motion = keyof typeof specs;
export const motions = Object.keys(specs) as Motion[];
export const specification = (name: Motion) => specs[name];

// Vite emits URLs only. Don't inline the tiny PNGs in the startup JS or add them
// to Phaser's mandatory preload queue. A missing optional file is normal.
const urls = import.meta.glob<string>("./motions/*/*.png", {
  import: "default",
  query: "?url&no-inline",
  eager: true,
});
export function clipURL(bundle: string, motion: Motion) {
  return urls["./motions/" + bundle + "/" + motion + ".png"];
}
export const animated = new Set(Object.keys(urls).map((path) => path.split("/")[2]!));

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
