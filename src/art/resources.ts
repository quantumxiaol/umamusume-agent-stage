import assets from "virtual:tracen-assets";
import { indoors, type Kind, type Zone } from "../game/world";
import { paper } from "./ground";
import { drawings } from "./scenery";
import type { Sheet, Sprite } from "./sprites";

export type Pictures = (kind: Kind) => HTMLCanvasElement;
export type Load = () => Promise<void>;

const sheets = Object.keys(assets.scenery) as Sheet[];
const sheetOf = new Map<Kind, Sheet>();
for (const id of sheets) {
  for (const key of Object.keys(assets.scenery[id].cells)) sheetOf.set(key as Sprite, id);
}

// Also account for the tree border drawn by View and the miniature buildings
// in the full campus guide. Most rooms share the same two or three sheets.
const overview: Sheet[] = [
  "trees", "stand", "hall", "stage", "dorms", "shops", "fountain", "arcade", "station", "park", "bridge",
];
export function sheetsFor(zone: Zone, guide = false) {
  const required = new Set<Sheet>(guide ? overview : []);
  if (!indoors(zone.id) && zone.id !== "riverbank") required.add("trees");
  for (const prop of zone.props) {
    const sheet = sheetOf.get(prop.kind);
    if (sheet) required.add(sheet);
  }
  return [...required];
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const fail = () => {
      clearTimeout(timeout);
      image.onload = image.onerror = null;
      image.removeAttribute("src");
      reject(new Error("Cannot load " + url));
    };
    const timeout = setTimeout(fail, 30_000);
    image.onload = () => {
      clearTimeout(timeout);
      resolve(image);
    };
    image.onerror = fail;
    image.src = url;
  });
}

export class Scenery {
  private art: Partial<Record<Kind, HTMLCanvasElement>> = drawings();
  private ready = new Set<Sheet>();
  private pending = new Map<Sheet, Promise<void>>();
  readonly picture: Pictures = (kind) => {
    const image = this.art[kind];
    if (!image) throw Error("Missing scenery: " + kind);
    return image;
  };
  missing(zone: Zone, guide = false): Load[] {
    return sheetsFor(zone, guide).filter((id) => !this.ready.has(id)).map((id) => () => this.load(id));
  }
  private load(id: Sheet) {
    if (this.ready.has(id)) return Promise.resolve();
    const prior = this.pending.get(id);
    if (prior) return prior;
    const { url, cells } = assets.scenery[id];
    const request = loadImage(url).then((image) => {
      for (const key of Object.keys(cells) as Sprite[]) {
        const [w, h, x = 0, y = 0, sw = image.naturalWidth, sh = image.naturalHeight] = cells[key]!;
        if (x + sw > image.naturalWidth || y + sh > image.naturalHeight)
          throw Error("Invalid scene sprite: " + key);
        const c = paper(w, h);
        c.imageSmoothingQuality = "high";
        c.drawImage(image, x, y, sw, sh, 0, 0, w, h);
        this.art[key] = c.canvas;
      }
      this.ready.add(id);
    }).finally(() => this.pending.delete(id));
    this.pending.set(id, request);
    return request;
  }
}

// Hold the simulation at a scene boundary until all required images are
// usable. Successful downloads survive both automatic and manual retries.
export async function prepare(jobs: Load[], report: (n: number, total: number) => void, retry: Load) {
  const pending = new Set(jobs);
  let automatic = true;
  while (pending.size) {
    const progress = () => report(jobs.length - pending.size, jobs.length);
    progress();
    await Promise.allSettled([...pending].map(async (job) => {
      await job();
      pending.delete(job);
      progress();
    }));
    if (!pending.size) return;
    if (!automatic) await retry();
    automatic = false;
  }
}
