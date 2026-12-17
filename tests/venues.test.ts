import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { venue } from "../src/game/venues";
import { choose, lap, reload, visit } from "./helpers";

const activities = [
  ["library", "research", "查阅比赛年鉴", 40, -8, 0, 2, 0],
  ["cafeteria", "meal", "领取套餐", 25, 65, -35, 0, 0],
  ["infirmary", "care", "躺下休息", 40, 80, 0, 0, 0],
  ["council", "duty", "帮忙整理", 35, -8, 85, 1, 0],
  ["office", "planning", "制定计划", 20, -5, 0, 1, 0],
  ["clubroom", "review", "团队复盘", 35, -10, 0, 1, 1],
  ["gym", "strength", "力量训练", 30, -18, 0, 0, 2],
  ["pool", "swim", "泳道训练", 30, -12, 0, 0, 1],
  ["shrine", "prayer", "双手合十", 10, 20, 0, 0, 0],
  ["shrine", "lot", "抽签", 5, 0, -10, 0, 0],
] as const;

for (const [place, event, label, time, energy, coins, knowledge, fitness] of activities) {
  it("confirms " + event + " once per person and day in " + place, () => {
    const g = new Campus();
    g.change("special-week");
    visit(g, place, event);
    const { a } = g;
    a.stamina = 20;
    const start = a.minute;
    expect(a.done).toEqual([]);
    choose(g, label);
    expect(a).toMatchObject({
      place,
      stamina: 20 + energy,
      minute: start + time,
      coins: 300 + coins,
      fitness,
      knowledge,
      bag: { seed: event === "lot" ? 4 : 3 },
    });
    expect(a.town.books["special-week"]?.events.at(-1)).toMatchObject({ place, kind: event });
    const after = reload(g);
    const saved = JSON.stringify(after.a);
    expect(venue(after.a, event)?.run()).toContain("今天已经");
    expect(JSON.stringify(after.a)).toBe(saved);
    after.change("rice-shower");
    expect(after.a.done).not.toContain(event);
    after.nextDay();
    after.change("special-week");
    expect(after.a.done).not.toContain(event);
  });
}

it("rejects insufficient stamina, funds and time without altering any state", () => {
  const g = new Campus();
  g.change("special-week");
  const { a } = g;
  a.stamina = 3;
  a.coins = 5;
  a.minute = 1439;
  const before = JSON.stringify(a);
  expect(venue(a, "strength")?.run()).toContain("体力不足");
  expect(venue(a, "meal")?.run()).toContain("金币不足");
  expect(venue(a, "care")?.run()).toContain("太晚");
  expect(JSON.stringify(a)).toBe(before);
});

it("tracks a separate six-section race and pays only once without scoring a school lap", () => {
  const g = new Campus();
  g.change("special-week");
  for (let i = 0; i < 2; i++) {
    visit(g, "racecourse", "tokyo");
    const before = g.a.coins;
    choose(g, "挑战草地赛");
    lap(g);
    choose(g, "返回看台");
    expect(g.a.coins - before).toBe(i === 0 ? (g.a.tokyoBest <= 45 ? 240 : 100) : 0);
    expect(g.a.tokyoBest).toBeGreaterThan(0);
    expect(g.a.record).toBe(0);
    expect(g.a.week).toMatchObject({ result: null, laps: 0 });
  }
  const after = reload(g);
  expect(after.a.tokyoBest).toBe(g.a.tokyoBest);
  after.change("rice-shower");
  expect(after.a.tokyoBest).toBe(0);
});

it("wakes a Miho resident by her own bed after resting", () => {
  const g = new Campus();
  g.change("rice-shower");
  visit(g, "miho_101", "sleep");
  choose(g, "休息过夜");
  expect(g.a).toMatchObject({ day: 2, place: "miho_101", pos: { x: 14, y: 20 } });
});
