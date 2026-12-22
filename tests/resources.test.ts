import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import assets from "virtual:tracen-assets";
import { packAtlas, sheets } from "../server/campus-assets";
import { prepare, sheetsFor } from "../src/art/resources";
import { cuts, type Sprite } from "../src/art/sprites";
import { places, world } from "../src/game/world";

it("loads the current scene from a new or restored session, deferring the campus overview", () => {
  expect(sheetsFor(world.goddess_plaza).sort()).toEqual(["arcade", "fountain", "hall", "props", "stage", "trees"]);
  const bedroom = sheetsFor(world.ritto_101);
  expect(bedroom).toContain("residence");
  expect(bedroom).not.toContain("trees");
  expect(bedroom).not.toContain("hall");
  expect(sheetsFor(world.ritto_101, true)).toEqual(expect.arrayContaining([...bedroom, "hall", "shops", "bridge"]));
  for (const place of places) {
    const selected = sheetsFor(world[place]);
    for (const { kind } of world[place].props) {
      if (Object.hasOwn(cuts, kind) && !selected.includes(cuts[kind as Sprite][0]))
        throw Error("Missing " + kind + " in " + place);
    }
  }
});

it("keeps the original pixel footprint and alpha channel of every production tile", async () => {
  const seen: string[] = [];
  for (const sheet of sheets) {
    const source = assets.scenery[sheet];
    const { cells, bytes } = await packAtlas(sheet, readFileSync(join("content", source.url)));
    const { width, height, hasAlpha } = await sharp(bytes).metadata();
    expect(hasAlpha, sheet).toBe(true);
    let edge = 0;
    for (const key of Object.keys(source.cells) as Sprite[]) {
      const [w, h] = source.cells[key]!;
      const left = cells[key]![2]!;
      expect(left % 2).toBe(0);
      if (edge) expect(left - edge).toBeGreaterThanOrEqual(2);
      expect(cells[key], key).toEqual([w, h, left, 0, w, h]);
      expect(h).toBeLessThanOrEqual(height);
      edge = left + w;
      seen.push(key);
    }
    expect(edge).toBe(width);
  }
  expect(seen.sort()).toEqual(Object.keys(cuts).sort());
}, 20000);

it("retries only failed assets, asking before proceeding past the automatic retry", async () => {
  const once = vi.fn(async () => {});
  const flaky = vi.fn(async () => {}).mockRejectedValueOnce(Error("offline"));
  const missing = vi.fn(async () => {}).mockRejectedValueOnce(Error("offline")).mockRejectedValueOnce(Error("offline"));
  const retry = vi.fn(async () => {
    expect(missing).toHaveBeenCalledTimes(2);
    expect(flaky).toHaveBeenCalledTimes(2);
  });
  const progress = vi.fn();
  await prepare([once, flaky, missing], progress, retry);
  expect(once).toHaveBeenCalledTimes(1);
  expect(flaky).toHaveBeenCalledTimes(2);
  expect(missing).toHaveBeenCalledTimes(3);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(progress).toHaveBeenLastCalledWith(3, 3);
});
