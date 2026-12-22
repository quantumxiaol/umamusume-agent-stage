import { expect, it } from "vitest";
import { saveString } from "../src/game/archive";
import { exportBackup, readBackup } from "../src/game/backup";
import { chapterIndex, collection, milestones } from "../src/game/bonds";
import { rememberMoment } from "../src/game/community";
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

it("gives every student a complete original chapter with two different outcomes", () => {
  expect(Object.keys(stories).sort()).toEqual([...residents].sort());
  const all = Object.values(stories);
  for (const key of ["title", "gift", "wish", "letter"] as const)
    expect(new Set(all.map((c) => c[key])).size).toBe(residents.length);
  for (const c of all) {
    expect(world[c.place]).toBeDefined();
    expect(c.answers[0]).not.toEqual(c.answers[1]);
    expect(c.options[0]).not.toEqual(c.options[1]);
    for (const text of [c.title, c.gift, c.wish, ...c.answers, ...c.options, c.letter]) {
      expect(text.trim()).toBe(text);
      expect(text).not.toMatch(/[<>]/);
      expect(text.length).toBeGreaterThan(1);
    }
  }
});

it.each([0, 1] as const)("persists choice %i during a real walk, return visit and handover", (choice) => {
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
  expect(advanceStory(g, id, 1, 2 as 0)).toBe(false);
  expect(advanceStory(g, id, 1, choice)).toBe(true);
  expect(advanceStory(g, id, 1, choice)).toBe(false);
  expect(g.a.town.books[id]!.events.filter((e) => e.kind === "story")).toHaveLength(1);
  expect(chapterPanel(g, id)).toContain(story.options[choice]);
  expect(chapterPanel(g, id)).not.toContain(story.answers[choice]);
  g = new Campus(saveString(g.a));
  g.a.hearts[id] = 80;
  g.open("stories");
  expect(advanceStory(g, id, 2)).toBe(false);
  meet(g);
  expect(advanceStory(g, id, 2)).toBe(true);
  expect(chapterPanel(g, id)).toContain(story.answers[choice]);
  expect(chapterPanel(g, id)).not.toContain(story.answers[choice === 1 ? 0 : 1]);
  expect(advanceStory(g, id, 3)).toBe(false);
  expect(chapterPanel(g, id)).not.toContain(story.gift);
  g.a.hearts[id] = 100;
  const before = [g.a.coins, g.a.minute, g.a.hearts[id]];
  expect(advanceStory(g, id, 3)).toBe(true);
  expect(advanceStory(g, id, 3)).toBe(false);
  expect(advanceStory(g, id, 4)).toBe(false);
  expect([g.a.coins, g.a.minute, g.a.hearts[id]]).toEqual(before);
  expect(chapterPanel(g, id)).toContain(story.gift);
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
  expect(g.a.stories?.[id]).toEqual({ days: [1, 1, 1, 1], choice });
  expect(chapterPanel(g, id)).toContain(story.letter);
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

it("can complete all routes for all student IDs without double rewards", () => {
  const g = new Campus();
  g.open("stories");
  for (const key of residents) {
    if (!isStudent(key)) throw Error(key);
    g.a.place = stories[key].place;
    g.a.pos = { ...world[g.a.place].start };
    g.walkers = [{ ...g.a.pos, id: key, facing: "up", moving: false }];
    for (const [index, threshold] of milestones.entries()) {
      g.a.hearts[key] = threshold;
      expect(advanceStory(g, key, index, index === 1 ? 0 : undefined), key).toBe(true);
    }
  }
  expect(collection(readBackup(exportBackup(g.a)))).toBe(residents.length);
});

it("can earn the whole ribbon starting with an ordinary trainer and five days of visits", () => {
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
  expect(g.a.stories?.[id]).toEqual({ days: [1, 3, 4, 5], choice: 0 });
});
