import { expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chapters } from "../tools/story-index.mjs";
import cast from "../tools/story-cast.json";
import { residents } from "../src/game/roles";

it("maps each student explicitly and never substitutes a neighbouring story ID", () => {
  expect(Object.keys(cast).sort()).toEqual([...residents].sort());
  const ids = Object.values(cast).filter(Boolean);
  expect(new Set(ids).size).toBe(ids.length);
  expect(cast["sakura-laurel"]).toBe(1076);
  expect(cast["narita-top-road"]).toBe(1077);
  expect(cast["rose-kingdom"]).toBeNull();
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
