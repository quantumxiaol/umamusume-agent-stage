import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MotionBank, animated, clipFrame, clipURL, motions, specification } from "../src/art/animation";
import { bundles } from "../src/game/life";

const key = "silence-suzuka-uniform";
afterEach(() => {
  vi.unstubAllGlobals();
});

it("packages both outfits of the pilot cast and shares the sprite grid with ChibiWeaver", () => {
  for (const slug of ["special-week", "silence-suzuka", "tokai-teio"])
    for (const outfit of ["uniform", "race-outfit"]) {
      const bundle = slug + "-" + outfit;
      expect(animated.has(bundle)).toBe(true);
      for (const name of motions) expect(clipURL(bundle, name)).toBeTruthy();
    }
  for (const bundle of animated) {
    expect(bundles).toContain(bundle);
    for (const name of motions) {
      if (!clipURL(bundle, name)) continue;
      const bytes = readFileSync("src/art/motions/" + bundle + "/" + name + ".png");
      const spec = specification(name);
      expect(bytes.readUInt32BE(16)).toBe(spec.directions.length * 64);
      expect(bytes.readUInt32BE(20)).toBe(spec.frame_count * 64);
    }
  }
});

it("plays run in four directions, wraps on time and never mirrors one-sided art", () => {
  expect(clipFrame("run", "left", 0.11)).toEqual({ cutX: 64, cutY: 64 });
  expect(clipFrame("run", "right", 0.32)).toEqual({ cutX: 128, cutY: 192 });
  expect(clipFrame("run", "up", 0.4)).toEqual({ cutX: 192, cutY: 0 });
  expect(clipFrame("read", "up", 0)).toBeUndefined();
  expect(clipFrame("sleep", "down", 1.6)).toEqual({ cutX: 0, cutY: 64 });
});

it("keeps the base frame on missing, pending, invalid or failed downloads and caches valid clips", () => {
  const requests: FakeImage[] = [];
  class FakeImage {
    src = "";
    naturalWidth = 64;
    naturalHeight = 128;
    onload = () => {};
    constructor() {
      requests.push(this);
    }
  }
  vi.stubGlobal("Image", FakeImage);
  const bank = new MotionBank();
  expect(bank.frame("unknown-uniform", "run", "down", 0)).toBeUndefined();
  expect(bank.frame(key, "sit", "left", 0)).toBeUndefined();
  expect(requests).toHaveLength(0);
  for (let i = 0; i < 10; i++) expect(bank.frame(key, "sit", "down", i)).toBeUndefined();
  expect(requests).toHaveLength(1);
  const first = requests[0]!;
  expect(first.src).toBe(clipURL(key, "sit"));
  first.onload();
  expect(bank.frame(key, "sit", "down", 1)).toEqual({ image: first, cutX: 0, cutY: 64 });
  expect(bank.frame(key, "run", "left", 0)).toBeUndefined();
  requests[1]!.onload();
  expect(bank.frame(key, "run", "left", 2)).toBeUndefined();
  for (let i = 0; i < 10; i++) expect(bank.frame(key, "eat", "down", i)).toBeUndefined();
  expect(requests).toHaveLength(3);
});
