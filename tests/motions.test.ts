import { afterEach, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "vite";
import { motionAssets } from "../server/motion-assets";
import { MotionBank, animated, clipFrame, clipURL, motions, specification } from "../src/art/animation";
import { bundles } from "../src/game/life";

const key = "silence-suzuka-uniform";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("indexes every installed sheet, including both full outfits for the 136 students", () => {
  const root = "src/art/motions/";
  const full = new Set<string>();
  const installed = new Set(readdirSync(root));
  for (const bundle of bundles) {
    const files = installed.has(bundle)
      ? readdirSync(root + bundle).filter((name) => name.endsWith(".png"))
      : [];
    expect(animated.has(bundle)).toBe(files.length > 0);
    if (files.length === motions.length) full.add(bundle);
    for (const name of motions) {
      const url = clipURL(bundle, name);
      if (!files.includes(name + ".png")) {
        expect(url).toBeUndefined();
        continue;
      }
      expect(url).toBe("./src/art/motions/" + bundle + "/" + name + ".png");
      const bytes = readFileSync("src/art/motions/" + bundle + "/" + name + ".png");
      const spec = specification(name);
      expect(bytes.readUInt32BE(16)).toBe(spec.directions.length * 64);
      expect(bytes.readUInt32BE(20)).toBe(spec.frame_count * 64);
    }
  }
  const pairs = [...full].filter(
    (key) => key.endsWith("-uniform") && full.has(key.replace(/-uniform$/, "-race-outfit")),
  );
  expect(pairs.length).toBeGreaterThanOrEqual(136);
  for (const key of animated) expect(bundles).toContain(key);
});

it("serves a single development index without importing any PNG or outfit folder", async () => {
  const server = await createServer({
    configFile: false,
    plugins: [motionAssets()],
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  try {
    const result = await server.transformRequest("virtual:tracen-motions");
    expect(result?.code).toContain("./src/art/motions/rice-shower-race-outfit/");
    expect(result?.code).not.toContain("import ");
    expect(result?.code).not.toContain("data:image");
  } finally {
    await server.close();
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
  const time = vi.spyOn(Date, "now").mockReturnValue(1000);
  const requests: FakeImage[] = [];
  class FakeImage {
    src = "";
    naturalWidth = 64;
    naturalHeight = 128;
    onload = () => {};
    onerror = () => {};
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
  requests[2]!.onerror();
  time.mockReturnValue(15_999);
  for (let i = 0; i < 50; i++) {
    bank.frame(key, "run", "left", i);
    bank.frame(key, "eat", "down", i);
  }
  expect(requests).toHaveLength(3);
  time.mockReturnValue(16_000);
  for (let i = 0; i < 50; i++) bank.frame(key, "eat", "down", i);
  expect(requests).toHaveLength(4);
  requests[3]!.onload();
  expect(bank.frame(key, "eat", "down", 0)?.image).toBe(requests[3]);
  bank.frame(key, "run", "left", 0);
  expect(requests).toHaveLength(5);
  Object.assign(requests[4]!, { naturalWidth: 256, naturalHeight: 256 }).onload();
  expect(bank.frame(key, "run", "left", 0)?.image).toBe(requests[4]);
  expect(bank.frame(key, "sit", "down", 0)?.image).toBe(first);
});
