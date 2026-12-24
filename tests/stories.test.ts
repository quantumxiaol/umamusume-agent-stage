import { sceneFacts } from "../src/agent/scene";
import cast from "../tools/story-cast.json";
import { expect, it } from "vitest";
import { saveString } from "../src/game/archive";
import { exportBackup, readBackup } from "../src/game/backup";
import { chapterIndex, collection, milestones, storyLabel } from "../src/game/bonds";
import { describe, rememberMoment } from "../src/game/community";
import { isStudent, residents } from "../src/game/roles";
import { Campus } from "../src/game/simulation";
import { stories } from "../src/game/stories";
import { advanceStory, storyStep } from "../src/game/story-action";
import { world } from "../src/game/world";
import { chapterPanel } from "../src/ui/storybook";
import { bond, purchase } from "../src/game/life";
import { go, talk, walk } from "./helpers";

const id = "silence-suzuka";
const story = stories[id];
function meet(g: Campus) {
  if (g.zone.id !== "main_lobby") go(g, "main_lobby");
  talk(g);
  g.open("stories");
}

it("anchors all four translated excerpts and the three choices to each student's source", () => {
  expect(Object.keys(stories).sort()).toEqual([...residents].sort());
  for (const [id, c] of Object.entries(stories)) {
    const code = String(cast[id as keyof typeof cast]);
    expect(world[c.place]).toBeDefined();
    expect(c.personal.storyId).toBe(Number("4" + code + "007"));
    expect(c.newYear.storyId).toBe(Number("50" + code + "101"));
    expect(c.valentine.storyId).toBe(Number("50" + code + "107"));
    expect(c.onsen.storyId).toBe(Number("50" + code + "112"));
    expect(c.home.map((v) => v.voiceId)).toEqual([90006, 91012]);
    const routes = c.newYear.routes;
    expect(routes).toHaveLength(3);
    expect(new Set(routes.map((r) => r.next)).size).toBe(3);
    expect(new Set(routes.map((r) => r.zh)).size).toBe(3);
    const texts = [c.title, c.original, ...c.home.map((v) => v.text)];
    for (const q of [c.personal, c.newYear, c.valentine, c.onsen, ...routes.map((r) => r.reply)]) {
      expect(q.block).toBeGreaterThan(0);
      texts.push(q.ja, q.zh);
      if (q.speaker) texts.push(q.speaker);
    }
    for (const option of routes) texts.push(option.ja, option.zh);
    for (const text of texts) {
      expect(text.trim()).toBe(text);
      expect(text).not.toMatch(/[<>]/);
      expect(text.length).toBeGreaterThan(0);
    }
  }
});

it("credits the guest instead of making the student speak the guest's line", () => {
  const g = new Campus();
  const guest = "tsurumaru-tsuyoshi";
  g.a.hearts[guest] = 100;
  g.a.stories = { [guest]: { days: [1, 1, 1], choice: 2, event: "newYear" } };
  expect(chapterPanel(g, guest)).toContain("スペシャルウィーク");
  expect(chapterPanel(g, guest)).toContain("我的胃是无敌的");
});

it("numbers the four stories independently of the visit and reply milestones", () => {
  const g = new Campus();
  meet(g);
  expect(storyLabel(g.a, id)).toContain("翻开故事 1");
  expect(chapterPanel(g, id)).toContain("故事 1</small>");
  expect(chapterPanel(g, id)).not.toMatch(/第\s*[七7]\s*话/);
  g.a.hearts[id] = 100;
  g.a.stories = { [id]: { days: [1, 1, 1], event: "newYear", choice: 1 } };
  const before = chapterPanel(g, id);
  expect(before).toMatch(/故事 2.*回应/s);
  expect(before).not.toContain(story.onsen.zh);
  expect(advanceStory(g, id, 3)).toBe(true);
  const panel = chapterPanel(g, id);
  expect(panel.match(/故事 [1-4]/g)).toEqual(["故事 1", "故事 2", "故事 3", "故事 4"]);
  expect(panel + sceneFacts(g, id).story).not.toMatch(/第\s*[七7]\s*话|新年|情人节|温泉旅行/);
  expect(chapterPanel(g, id, true)).toMatch(/第 7 话.*41002007.*新年の抱負.*バレンタイン.*温泉旅行/s);
});

it("updates old story captions for display without modifying stored choices or personal notes", () => {
  const entry = { day: 1, minute: 500, place: "main_lobby", kind: "story" } as const;
  const old = story.title + " · ";
  expect(describe({ ...entry, note: old + "翻开第七话" })).toBe(old + "翻开故事 1");
  for (const caption of ["新年选项", "回顾新年片段"]) {
    const note = old + caption + " · 新年快乐！";
    const saved = { ...entry, note };
    expect(describe(saved)).toMatch(/故事 2 .*新年快乐！$/);
    expect(saved.note).toBe(note);
    expect(describe({ ...saved, kind: "pin" })).toBe(note);
  }
});

it("does not silently assign a new route when reading old preview saves", () => {
  const g = new Campus();
  g.a.stories = { [id]: { days: [1, 1, 1, 1], choice: 0 } };
  g.a.hearts[id] = 100;
  const loaded = new Campus(saveString(readBackup(exportBackup(g.a))));
  loaded.open("stories");
  expect(collection(loaded.a)).toBe(1);
  expect(chapterPanel(loaded, id)).toContain("补选");
  expect(chapterPanel(loaded, id)).not.toContain(story.newYear.routes[0]!.reply.zh);
  expect(advanceStory(loaded, id, 4, 2)).toBe(true);
  expect(advanceStory(loaded, id, 4, 1)).toBe(false);
  expect(loaded.a.stories?.[id]).toEqual({ days: [1,1,1,1], choice: 2, event: "newYear" });
  expect(chapterPanel(loaded, id)).toContain(story.newYear.routes[2]!.reply.zh);
  expect(collection(loaded.a)).toBe(1);
});

it.each([0, 1, 2] as const)("persists choice %i during a real walk, return visit and handover", (choice) => {
  let g = new Campus();
  meet(g);
  expect(g.a.hearts[id]).toBe(5);
  expect(advanceStory(g, id, 0)).toBe(true);
  expect(advanceStory(g, id, 0)).toBe(false);
  expect(chapterPanel(g, id)).toContain("还差 45");
  g.a.hearts[id] = 50;
  expect(advanceStory(g, id, 1, choice)).toBe(false);
  go(g, story.place);
  g.open("stories");
  expect(advanceStory(g, id, 1)).toBe(false);
  expect(advanceStory(g, id, 1, 3 as 0)).toBe(false);
  expect(advanceStory(g, id, 1, choice)).toBe(true);
  expect(advanceStory(g, id, 1, choice)).toBe(false);
  expect(g.a.town.books[id]!.events.filter((e) => e.kind === "story")).toHaveLength(1);
  expect(sceneFacts(g, id).story).not.toContain(story.newYear.routes[choice]!.zh);
  expect(chapterPanel(g, id)).toContain(story.newYear.routes[choice]!.zh);
  expect(chapterPanel(g, id)).not.toContain(story.newYear.routes[choice]!.reply.zh);
  g = new Campus(saveString(g.a));
  g.a.hearts[id] = 80;
  g.open("stories");
  expect(advanceStory(g, id, 2)).toBe(false);
  meet(g);
  expect(advanceStory(g, id, 2)).toBe(true);
  expect(chapterPanel(g, id)).toContain(story.newYear.routes[choice]!.reply.zh);
  expect(chapterPanel(g, id)).not.toContain(story.newYear.routes[choice === 1 ? 0 : 1]!.reply.zh);
  expect(advanceStory(g, id, 3)).toBe(false);
  expect(chapterPanel(g, id)).not.toContain(story.valentine.zh);
  g.a.hearts[id] = 100;
  const before = [g.a.coins, g.a.minute, g.a.hearts[id]];
  expect(advanceStory(g, id, 3)).toBe(true);
  expect(advanceStory(g, id, 3)).toBe(false);
  expect(advanceStory(g, id, 4)).toBe(false);
  expect([g.a.coins, g.a.minute, g.a.hearts[id]]).toEqual(before);
  expect(chapterPanel(g, id)).toContain(story.valentine.zh);
  expect(collection(g.a)).toBe(1);
  expect(g.a.town.books[id]!.events.filter((e) => e.kind === "story")).toHaveLength(3);
  for (let i = 0; i < 40; i++) rememberMoment(g.a, "meal");
  g.nextDay();
  g.change("special-week");
  expect(collection(g.a)).toBe(0);
  expect(chapterIndex(g.a, id)).toBe(0);
  const result = readBackup(exportBackup(g.a));
  g = new Campus(saveString(result));
  g.change("trainer");
  expect(g.a.stories?.[id]).toEqual({ days: [1, 1, 1, 1], choice, event: "newYear" });
  expect(sceneFacts(g, id).story).toContain(story.newYear.routes[choice]!.zh);
  expect(sceneFacts(g, id).story).toContain("纪念册");
  expect(chapterPanel(g, id)).toContain(story.onsen.zh);
  g.reset();
  expect(collection(g.a)).toBe(0);
});

it("validates the active role, proximity, activity and the expected milestone at commit time", () => {
  const g = new Campus();
  meet(g);
  expect(advanceStory(g, "trainer", 0)).toBe(false);
  expect(advanceStory(g, "akikawa-yayoi", 0)).toBe(false);
  expect(advanceStory(g, "__proto__", 0)).toBe(false);
  expect(advanceStory(g, id, 2)).toBe(false);
  g.a.hearts[id] = 4;
  expect(advanceStory(g, id, 0)).toBe(false);
  g.a.hearts[id] = 100;
  g.open("journal");
  expect(advanceStory(g, id, 0)).toBe(false);
  g.watch(id);
  expect(storyStep(g, id).ready).toBe(false);
  g.watch(null);
  g.change(id);
  expect(storyStep(g, id).ready).toBe(false);
  expect(g.a.stories).toBeUndefined();
});

it("recovers damaged bookmarks individually, rejects lossy imports and reads old backups unchanged", () => {
  const g = new Campus();
  const old = exportBackup(g.a);
  expect(readBackup(old)).toEqual(g.a);
  g.a.coins = 448;
  g.a.hearts = { [id]: 100, "rice-shower": 5 };
  g.a.stories = { [id]: { days: [1, 1], choice: 0 }, "rice-shower": { days: [1] } };
  for (const bad of [
    { days: [] }, { days: [1, 2], choice: 1 }, { days: [1, 1], choice: 9 },
    { days: [1, 1, 1] }, { days: [1], choice: 1 }, { days: [1, 1, 1, 1, 1], choice: 1 },
    { days: [1], text: "<img>" }, { days: [1.2] },
  ]) {
    const file = JSON.parse(exportBackup(g.a));
    file.campus.stories[id] = bad;
    expect(() => readBackup(JSON.stringify(file))).toThrow();
    const a = new Campus(JSON.stringify(file.campus)).a;
    expect(a.coins).toBe(448);
    expect(a.stories?.["rice-shower"]?.days).toEqual([1]);
    expect(JSON.stringify(a.stories)).not.toContain("<img>");
  }
});

it.each([0, 1, 2] as const)("can follow New Year choice %i for every student and restore the album", (choice) => {
  const g = new Campus();
  g.open("stories");
  for (const key of residents) {
    if (!isStudent(key)) throw Error(key);
    g.a.place = stories[key].place;
    g.a.pos = { ...world[g.a.place].start };
    g.walkers = [{ ...g.a.pos, id: key, facing: "up", moving: false }];
    for (const [index, threshold] of milestones.entries()) {
      g.a.hearts[key] = threshold;
      expect(advanceStory(g, key, index, index === 1 ? choice : undefined), key).toBe(true);
      expect(advanceStory(g, key, index, index === 1 ? choice : undefined), key).toBe(false);
    }
    const reply = stories[key].newYear.routes[choice]!.reply;
    expect(chapterPanel(g, key)).toContain(reply.zh);
    expect(chapterPanel(g, key)).not.toContain("日文原文与出处");
    expect(chapterPanel(g, key, true)).toContain(reply.ja);
  }
  const restored = readBackup(exportBackup(g.a));
  expect(collection(restored)).toBe(residents.length);
  expect(restored.stories).toEqual(g.a.stories);
});

it("can collect both seasonal excerpts starting with an ordinary trainer and five days of visits", () => {
  const g = new Campus();
  const schedule = () => {
    g.seek(id);
    walk(g);
    expect(g.page && typeof g.page !== "string" && g.page.contact?.id).toBe(id);
    g.open("stories");
  };
  for (let day = 1; day <= 5; day++) {
    if (day > 1) {
      g.nextDay();
      g.waitUntil(480);
    }
    schedule();
    if (!g.a.bag.rose) purchase(g.a, "rose");
    expect(bond(g.a, id, true)).toBe(15);
    if (day === 1) expect(advanceStory(g, id, 0)).toBe(true);
    if (day === 3) {
      go(g, story.place);
      g.open("stories");
      expect(advanceStory(g, id, 1, 0)).toBe(true);
    }
    if (day === 4) expect(advanceStory(g, id, 2)).toBe(true);
    if (day === 5) expect(advanceStory(g, id, 3)).toBe(true);
  }
  expect(g.a.stories?.[id]).toEqual({ days: [1, 3, 4, 5], choice: 0, event: "newYear" });
});
