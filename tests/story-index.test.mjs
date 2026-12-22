import { expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chapters } from "../tools/story-index.mjs";
import { branches, readScenes, storyFiles, verifyExcerpts } from "../tools/story-source.mjs";
import cast from "../tools/story-cast.json";
import { residents } from "../src/game/roles";

it("maps each student explicitly and never substitutes a neighbouring story ID", () => {
  expect(Object.keys(cast).sort()).toEqual([...residents].sort());
  const ids = Object.values(cast);
  expect(ids.every(Number.isInteger)).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
  expect(cast["sakura-laurel"]).toBe(1076);
  expect(cast["narita-top-road"]).toBe(1077);
  expect(cast["rose-kingdom"]).toBe(1144);
  expect(cast["daring-tact"]).toBe(1075);
  expect(cast.epiphaneia).toBe(1141);
  expect(cast.rulership).toBe(1145);
  expect(cast.phalaenopsis).toBe(1149);
});

it("indexes files omitted or incorrectly marked empty by an older manifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "tracen-index-"));
  try {
    writeFileSync(join(dir, "manifest.json"), '[{"chara_id":1075,"personal_story_count":0}]');
    writeFileSync(join(dir, "1075-A.md"), "# A");
    writeFileSync(join(dir, "1141-B.md"), "# B");
    expect([...storyFiles(dir).keys()].sort()).toEqual([1075, 1141]);
    writeFileSync(join(dir, "1141-C.md"), "# C");
    expect(() => storyFiles(dir)).toThrow(/Ambiguous/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("selects four exact story IDs, follows branches and checks speaker and text on the selected path", () => {
  const dir = mkdtempSync(join(tmpdir(), "tracen-story-"));
  const file = join(dir, "1075-A.md");
  const line = (block, next, who = "A") =>
    "- **" + who + "**: line<br>" + block + "\n  - <sub>block=" + block + " / cue_id=-1 / next_block=" + next + "</sub>";
  const event = (name, code) => "### " + name + "\n- story_id=`" + code + "`\n" + line(1, -1);
  try {
    writeFileSync(file, [
      "# A (`1075`)", "## 个人剧情", event("seven", 41075007), "## 育成事件",
      event("新年の抱負", 501075901), event("新年の抱負", 501075101),
      "  - choice: fast -> next_block=`2`", "  - choice: faster -> next_block=`2`",
      "  - choice: rest -> next_block=`4`", "  - choice: greet -> next_block=`6`",
      line(2, 9), line(4, 7), line(6, 9, "B"), line(7, 9), line(9, -1),
      event("バレンタイン", 501075107), event("温泉旅行", 501075112),
    ].join("\n"));
    const targets = {
      personal: { id: 41075007, title: "seven" },
      newYear: { id: 501075101, title: "新年の抱負" },
      valentine: { id: 501075107, title: "バレンタイン" },
      onsen: { id: 501075112, title: "温泉旅行" },
    };
    const scenes = readScenes(file, "A", 1075, targets);
    expect(() => readScenes(file, "B", 1075, targets)).toThrow(/Header/);
    const choices = branches(scenes.newYear);
    expect(choices.map((r) => r.replies.map((b) => b.block))).toEqual([[2], [4, 7], [6]]);
    const actor = { key: "test", name: "A", scenes, home: [] };
    const story = { home: [], original: "seven" };
    for (const [name, scene] of Object.entries(scenes))
      story[name] = { storyId: scene.storyId, block: 1, ja: "line1" };
    story.newYear.fork = 1;
    story.newYear.routes = choices.map((r) => {
      const { block, speaker, text } = r.replies.at(-1);
      return { next: r.next, ja: r.option, reply: { block, ja: text, speaker } };
    });
    verifyExcerpts(actor, story);
    const third = story.newYear.routes[2];
    third.reply.speaker = "A";
    expect(() => verifyExcerpts(actor, story)).toThrow(/block 6/);
    third.reply = story.newYear.routes[0].reply;
    expect(() => verifyExcerpts(actor, story)).toThrow(/block 2/);
    scenes.newYear.blocks[1].next = 2;
    expect(() => branches(scenes.newYear)).toThrow(/Broken branch/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("stops before training events, returning no script text by default", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tracen-chapters-"));
  try {
    const file = join(dir, "fixture.md");
    writeFileSync(file, [
      "# Index", "## 个人剧情", "### One", "- story_id=`1`",
      "- **A**: A line from the first scene.", "### Two", "- story_id=`2`",
      "- **B**: A different speaker.", "- **A**: This is the<br>second scene.",
      "## 育成事件", "### Unrelated", "- story_id=`3`", "- **A**: Not a personal chapter.",
    ].join("\n"));
    expect(await chapters(file, "A")).toEqual([
      { title: "One", storyId: "1", samples: [] },
      { title: "Two", storyId: "2", samples: [] },
    ]);
    expect((await chapters(file, "A", 2))[1].samples).toEqual(["This is the second scene."]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
