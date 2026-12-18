import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

const id = "virtual:tracen-motions";
const directory = "src/art/motions";

// A single module describes the installed clips. Importing each PNG as a Vite
// URL module would require hundreds of requests before the dev game can start.
export function motionAssets(): Plugin {
  let root: string;
  let build: boolean;
  return {
    name: "tracen-motion-assets",
    configResolved(config) {
      root = resolve(config.root, directory);
      build = config.command === "build";
    },
    resolveId(source) {
      if (source === id) return "\0" + id;
    },
    // Vite treats addWatchFile entries as imports during development. Watch
    // directory changes through HMR instead of importing folders or PNGs.
    hotUpdate({ file, modules }) {
      if (!file.startsWith(root + "/") || !file.endsWith(".png")) return;
      const catalog = this.environment.moduleGraph.getModuleById("\0" + id);
      if (catalog) return [...modules, catalog];
    },
    load(source) {
      if (source !== "\0" + id) return;
      if (!existsSync(root)) return "export default {}";
      const catalog: Record<string, { dir: string; clips: string[] }> = {};
      for (const item of readdirSync(root, { withFileTypes: true })) {
        if (!item.isDirectory() || !/^[a-z0-9-]+$/.test(item.name)) continue;
        const folder = resolve(root, item.name);
        const files = readdirSync(folder)
          .filter((name) => /^[a-z0-9_-]+\.png$/.test(name))
          .sort();
        if (!files.length) continue;
        let dir = directory + "/" + item.name;
        if (build) {
          // Hash per look so an updated drawing only invalidates this outfit.
          const hash = createHash("sha256");
          const images = files.map((name) => {
            const path = resolve(folder, name);
            this.addWatchFile(path);
            const data = readFileSync(path);
            hash.update(name).update(data);
            return { name, data };
          });
          dir = "assets/motions/" + item.name + "-" + hash.digest("hex").slice(0, 12);
          for (const image of images)
            this.emitFile({ type: "asset", fileName: dir + "/" + image.name, source: image.data });
        }
        catalog[item.name] = { dir: "./" + dir + "/", clips: files.map((name) => name.slice(0, -4)) };
      }
      return "export default " + JSON.stringify(catalog);
    },
  };
}
