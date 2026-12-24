import { expect, it } from "vitest";
import { Script } from "node:vm";
import { readFileSync, writeFileSync, mkdtempSync, statSync, unlinkSync, rmdirSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  flatten,
  prepare,
  timeline,
  root,
  localFile,
  STEP,
  assetRoot,
  choosePlan,
  outputPath,
} from "../skills/tracen-stage-film/scripts/plan.mjs";
import { chunks, cardRuns, playlist, chapterMetadata } from "../skills/tracen-stage-film/scripts/encode.mjs";

const cue = { id: "l1", type: "dialogue", speakerId: "buena_vista", subtitleZh: "你看。", subtitleJa: "見て。" };
const script = {
  projectId: "test",
  scenes: [
    {
      id: "deck",
      characters: [{ speakerId: "buena_vista" }, { speakerId: "Trainer" }],
      lines: [
        cue,
        { ...cue, id: "l2", speakerId: "Trainer" },
        { ...cue, id: "l3", type: "narration", speakerId: "Voice-over" },
      ],
    },
  ],
};
const plan = { projectId: "test", scenes: { deck: { set: "rail" } } };

it("merges scene defaults without overwriting line-specific choices and accepts flat scripts", () => {
  const lines = flatten(script);
  expect(lines[0].sceneId).toBe("deck");
  expect(flatten({ lines })).toEqual(lines);
  expect(
    flatten({ scenes: [{ ...script.scenes[0], lines: [{ ...cue, sceneId: "door", characters: [] }] }] })[0],
  ).toMatchObject({ sceneId: "door", characters: [] });
  expect(() => flatten({ lines: [cue, cue] })).toThrow(/重复/);
  expect(() => flatten({ lines: [{ ...cue, subtitleZh: " " }] })).toThrow(/双语/);
});

it("preserves scene, shot and per-line directions when cutting a short clip", () => {
  const p = {
    ...plan,
    shots: [{ startLineId: "l1", endLineId: "l2", distance: 37, close: true }],
    cues: { l2: { distance: 31 } },
  };
  const { rows } = prepare(script, p, root, { from: "l2", to: "l3" });
  expect(rows[0]).toMatchObject({
    label: "训练员 · 我",
    actors: ["buena-vista-uniform", "trainer"],
    speaker: "trainer",
    distance: 31,
    cue: { close: true },
    talking: 1,
  });
  expect(rows[1]).toMatchObject({ speaker: null, talking: -1, label: "" });
  expect(rows[1].cue.close).toBeUndefined();
});

it("rejects missing materials and mismatched plans instead of silently dropping a line", () => {
  expect(() => localFile(root, "../x.wav", "x")).toThrow();
  expect(() => prepare(script, { ...plan, projectId: "other" }, root)).toThrow(/projectId/);
  expect(() => prepare(script, { ...plan, cues: { oops: {} } }, root)).toThrow(/未知台词/);
  expect(() => prepare(script, plan, root, { from: "l2", to: "l1" })).toThrow(/片段/);
  expect(() => prepare(script, { ...plan, cast: { Trainer: "missing-actor" } }, root)).toThrow(/图集/);
});

it("uses cumulative samples, permits explicit silence and assigns every frame exactly once", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "stage-film-"));
  const out = resolve(dir, "audio.pcm");
  try {
    expect(() => timeline([{ id: "no-audio" }], out, 100)).toThrow(/缺少配音/);
    const rows = Array.from({ length: 97 }, (_, i) => ({
      id: String(i),
      scene: i < 45 ? "deck" : "bench",
      audio: "clip",
      cue: {},
      speaker: "student",
    }));
    rows.push({ id: "end", scene: "bench", silenceMs: 650, cue: {} });
    const n = 13273;
    const { lines, frames, samples } = timeline(rows, out, 100, () => Buffer.alloc(n * 2, 4));
    const expected = 97 * (n + 4800) + 31200;
    expect(samples).toBe(Math.ceil(expected / STEP) * STEP);
    expect(statSync(out).size).toBe(samples * 2);
    expect(lines.at(-1).end).toBe(expected);
    for (const [i, l] of lines.entries()) {
      expect(l.startFrame).toBe(lines[i - 1]?.endFrame ?? 0);
      expect(Math.abs(l.startFrame * STEP - l.start)).toBeLessThanOrEqual(STEP / 2);
    }
    const segments = chunks(lines, 5);
    expect(segments.reduce((n, s) => n + s.frames, 0)).toBe(frames);
    for (const { first, last, frames: count } of segments) {
      expect(lines[first].scene).toBe(lines[last].scene);
      const runs = cardRuns(lines, first, last, { "student/talk": true });
      expect(runs.reduce((n, s) => n + s.frames, 0)).toBe(count);
      const dur = [...playlist(runs).matchAll(/duration ([0-9.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
      expect(dur).toBeCloseTo(count / 60, 5);
    }
  } finally {
    unlinkSync(out);
    rmdirSync(dir);
  }
});

it("finds private plans locally, with an explicit path taking priority and no bundled scripts required", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "stage-film-plans-"));
  const file = resolve(dir, "example.stage.json");
  try {
    const sample = { projectId: "test" };
    expect(choosePlan(sample, undefined, resolve(dir, "absent"))).toEqual({});
    writeFileSync(file, JSON.stringify(plan));
    expect(choosePlan(sample, undefined, dir)).toEqual(plan);
    expect(choosePlan({ projectId: "other" }, undefined, dir)).toEqual({});
    expect(choosePlan(sample, file, resolve(dir, "absent"))).toEqual(plan);
  } finally {
    unlinkSync(file);
    rmdirSync(dir);
  }
});

it("uses Stage outputs even for nested scripts in another project's draft directory", () => {
  const path = resolve(tmpdir(), "anime/draft/project/edition/script.json");
  expect(assetRoot(path)).toBe(resolve(tmpdir(), "anime"));
  expect(outputPath(path, "Example_Mix_4k60")).toBe(resolve(root, "outputs/example-mix-4k60.mp4"));
  expect(outputPath(path, "Example_4k60", { reel: true })).toBe(resolve(root, "outputs/example-4k60-reel.mp4"));
  expect(outputPath("film_script.json", "Film", { from: "a", to: "b" })).toBe(
    resolve(root, "outputs/film_4k60_a-b.mp4"),
  );
  expect(outputPath(path, "other", { out: "./custom.mp4" })).toBe(resolve("custom.mp4"));
  expect(outputPath(path, "../elsewhere/a")).toMatch(/^.*\/outputs\/[^/]+\.mp4$/);
});
it("uses the same namespace for the set, actor, effects and caption drawing scripts", () => {
  const source = ["world", "pixel-sets", "stage-effects", "captions"]
    .map((name) => readFileSync(resolve(root, "skills/tracen-stage-film/assets/" + name + ".js"), "utf8"))
    .join("\n");
  expect(() => new Script(source)).not.toThrow();
});
it("builds a new pixel set with layered props, costume and an off-screen actor", () => {
  const sc = {
    ...cue,
    speakerId: "NPC-Girl",
    speakerLabel: "广播",
    characters: [{ speakerId: "NPC-Girl" }, { speakerId: "buena_vista" }],
    sceneId: "street",
  };
  const cast = { buena_vista: "buena-vista-race-outfit" };
  const scPlan = {
    offstage: ["NPC-Girl"],
    scenes: { street: { set: "oldTown", cast } },
    sets: {
      oldTown: {
        light: "dusk",
        layers: ["sky", { prop: "bakery", x: 100, y: 150 }],
        foreground: [{ prop: "tree", x: 41, y: 197 }],
      },
    },
  };
  const { rows, pictures, props } = prepare({ lines: [sc] }, scPlan, root);
  expect(rows[0]).toMatchObject({
    set: "oldTown",
    speaker: null,
    offstage: "广播",
    actors: [cast.buena_vista],
    talking: -1,
  });
  expect(props.bakery[0]).toBe("town");
  expect(pictures.town.startsWith("data:image/webp")).toBe(true);
  expect(pictures.trees.startsWith("data:image/webp")).toBe(true);
  expect(() =>
    prepare({ lines: [sc] }, { ...scPlan, sets: { oldTown: { layers: [{ prop: "missing" }] } } }, root),
  ).toThrow(/像素素材/);
});
it("checks run lanes against the actual cast and animation sheets", () => {
  const stage = { ...plan, cues: { l1: { run: [[140, 240]] } } };
  expect(() => prepare(script, stage, root)).toThrow(/轨迹/);
  stage.cues.l1.run.push([100, 200]);
  expect(() => prepare(script, stage, root)).toThrow(/奔跑图集/);
  stage.cues.l1.actors = ["buena_vista", "mayano_top_gun"];
  expect(prepare(script, stage, root).rows[0].actors).toContain("mayano-top-gun-uniform");
});
it("retimes named chapters when trimming and uses full-episode cues for a reordered reel", () => {
  const direction = {
    ...plan,
    chapters: [
      { startLineId: "l1", title: "A" },
      { startLineId: "l3", title: "B" },
    ],
    reel: [
      ["l3", "l3"],
      ["l1", "l1"],
    ],
    shots: [{ startLineId: "l1", endLineId: "l2", close: true }],
  };
  const slice = prepare(script, direction, root, { from: "l2" });
  expect(slice.chapters).toEqual([
    { index: 0, title: "A" },
    { index: 1, title: "B" },
  ]);
  expect(chapterMetadata([{ start: 0, title: "A #1;B=C" }], 160)).toContain("END=160\ntitle=A \\#1\\;B\\=C");
  const reel = prepare(script, direction, root, { reel: true });
  expect(reel.chapters).toEqual([]);
  expect(reel.rows.map((l) => [l.id, l.cue.close])).toEqual([
    ["l3", undefined],
    ["l1", true],
  ]);
  expect(() => prepare(script, direction, root, { reel: true, to: "l1" })).toThrow(/试看片/);
  expect(() => prepare(script, { ...direction, chapters: direction.chapters.slice(1) }, root)).toThrow(/章节/);
});
