import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { cuts, type Assets, type Atlas, type Sheet, type Sprite } from "../src/art/sprites";

const id = "virtual:tracen-assets";
const kinds = Object.keys(cuts) as Sprite[];
export const sheets = [...new Set(kinds.map((kind) => cuts[kind][0]))];

// Keep the original atlases editable. Split the two multi-map sheets by
// destination so the plaza stage never pulls in the shops and dormitories.
const originals: Partial<Record<Sheet, string>> = {
  stage: "town", shops: "town", dorms: "town",
  station: "fuchu", park: "fuchu", bridge: "fuchu",
};
const pathFor = (sheet: Sheet) => "scenery/" + (originals[sheet] ?? sheet) + ".webp";

function sourceAtlas(sheet: Sheet): Atlas {
  const atlas: Atlas = { url: "./" + pathFor(sheet), cells: {} };
  for (const kind of kinds) {
    const [key, ...rect] = cuts[kind];
    if (key === sheet) atlas.cells[kind] = rect;
  }
  return atlas;
}

// Pack one row per group. The player downloads only pixels the game
// uses, and changing one shop doesn't invalidate the trees or the academy.
export async function packAtlas(sheet: Sheet, input: Buffer) {
  const { default: sharp } = await import("sharp");
  const cells: Atlas["cells"] = {};
  let width = 0, height = 0;
  const tiles = [];
  const source = sourceAtlas(sheet);
  for (const kind of kinds) {
    const cell = source.cells[kind];
    if (!cell) continue;
    // Separate adjacent sprites and align the next one to a 2x2 chroma block.
    if (width) width += 2 + (width % 2);
    const [w, h, ...rect] = cell;
    const crop = sharp(input);
    if (rect.length) crop.extract({ left: rect[0], top: rect[1], width: rect[2], height: rect[3] });
    const tile = await crop.resize(w, h, { fit: "fill" }).ensureAlpha().raw().toBuffer();
    tiles.push({ input: tile, raw: { width: w, height: h, channels: 4 as const }, left: width, top: 0 });
    cells[kind] = [w, h, width, 0, w, h];
    width += w;
    height = Math.max(height, h);
  }
  // Keep small pixel decorations lossless. Large facades and tree canopies
  // keep full-resolution alpha, with high quality colour compression.
  const large = ["trees", "lobby", "hall", "stand"].includes(sheet) || !!originals[sheet];
  const bytes = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
    .composite(tiles)
    .webp(large ? { quality: 95, alphaQuality: 100, smartSubsample: true } : { lossless: true })
    .toBuffer();
  return { cells, bytes };
}

export function campusAssets(): Plugin {
  let root: string;
  let build: boolean;
  return {
    name: "tracen-campus-assets",
    configResolved(config) {
      root = resolve(config.root, "content");
      build = config.command === "build";
    },
    resolveId(source) {
      if (source === id) return "\0" + id;
    },
    async load(source) {
      if (source !== "\0" + id) return;
      const assets: Assets = {
        scenery: {} as Assets["scenery"], actors: {},
        icons: "./scenery/icons.webp", bento: "./scenery/fuchu.webp",
      };
      if (!build) {
        for (const sheet of sheets) assets.scenery[sheet] = sourceAtlas(sheet);
      } else {
        const { default: sharp } = await import("sharp");
        const read = (path: string) => {
          const file = resolve(root, path);
          this.addWatchFile(file);
          return readFileSync(file);
        };
        const emit = (name: string, format: string, bytes: Buffer) => {
          const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
          const fileName = "assets/" + name + "-" + hash + "." + format;
          this.emitFile({ type: "asset", fileName, source: bytes });
          return "./" + fileName;
        };
        for (const entry of readdirSync(resolve(root, "characters"), { withFileTypes: true })) {
          if (!entry.isDirectory() || !/^[a-z0-9-]+$/.test(entry.name)) continue;
          const data = read("characters/" + entry.name + "/atlas.png");
          assets.actors[entry.name] = emit("actors/" + entry.name, "png", data);
        }
        const packed = await Promise.all(sheets.map(async (sheet) => {
          const { cells, bytes } = await packAtlas(sheet, read(pathFor(sheet)));
          return { sheet, cells, url: emit("scenery/" + sheet, "webp", bytes) };
        }));
        // Preserve source order in the JS manifest regardless of encoder timing.
        for (const { sheet, cells, url } of packed) assets.scenery[sheet] = { cells, url };
        // The belt uses a 4x3 icon sheet, and the bento uses the original
        // background percentages. Neither needs the full-sized illustration.
        const ui = async (key: "icons" | "fuchu", width: number) => {
          const data = await sharp(read("scenery/" + key + ".webp")).resize(width).webp({ lossless: true }).toBuffer();
          return emit("ui/" + key, "webp", data);
        };
        assets.icons = await ui("icons", 320);
        assets.bento = await ui("fuchu", 288);
      }
      return "export default " + JSON.stringify(assets);
    },
  };
}
