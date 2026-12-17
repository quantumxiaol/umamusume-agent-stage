import { it, expect } from "vitest";
import { weeklyGoal } from "../src/game/calendar";
import { Campus } from "../src/game/simulation";
import { choose, go, lap, reload, talk, visit, walk } from "./helpers";

it("plays a full school week, persists a race result and reopens registration on Monday", () => {
  let g = new Campus();
  g.change("special-week");
  visit(g, "main_lobby", "news");
  choose(g, "报名校内赛");
  for (let day = 1; day <= 5; day++) {
    if (day <= 2) {
      visit(g, "classroom", "lesson");
      choose(g, "开始听课");
      choose(g, "留在教室");
      visit(g, "training_ground", "practice");
      choose(g, "开始计时");
      lap(g);
    }
    g.nextDay();
    g = reload(g);
  }
  expect(g.a.week).toMatchObject({ enrolled: true, lessons: 2, laps: 2, bonus: true });
  expect(weeklyGoal(g.a)).toBe("");
  visit(g, "classroom", "lesson");
  expect(g.notice).toContain("周末休课");
  visit(g, "training_ground", "practice");
  choose(g, "参加校内赛");
  lap(g);
  expect(choose(g, "继续散步")).toContain("下周目标");
  g = reload(g);
  expect(g.a.week.result).toBeGreaterThan(0);
  g.nextDay();
  visit(g, "training_ground", "practice");
  expect(JSON.stringify(g.page)).not.toContain("参加校内赛");
  choose(g, "离开");
  g.nextDay();
  expect(g.a.day).toBe(8);
  expect(g.a.week.enrolled).toBe(false);
  expect(g.a.lastWeek?.result).toBeGreaterThan(0);
  visit(g, "corridor", "news");
  choose(g, "报名校内赛");
  expect(g.a.week.enrolled).toBe(true);
});

it("moves past a missed race, handles time crossing midnight, and upgrades the original save", () => {
  let g = new Campus();
  const old = {
    ...g.a,
    partners: undefined,
    week: undefined,
    lastWeek: undefined,
    memory: undefined,
    plan: undefined,
    coins: 928,
  };
  g = new Campus(JSON.stringify(old));
  expect(g.a.coins).toBe(928);
  visit(g, "main_lobby", "news");
  choose(g, "报名校内赛");
  g.a.day = 7;
  g.a.minute = 1435;
  visit(g, "main_lobby", "rest");
  choose(g, "坐一会儿");
  expect(reload(g).a.day).toBe(8);
  expect(g.a.lastWeek?.result).toBeNull();
  expect(g.a.week.enrolled).toBe(false);
});

it.each(["tokai-teio", "mejiro-mcqueen"])("keeps a shared history with %s", (id) => {
  const g = new Campus();
  g.change("special-week");
  go(g, id === "tokai-teio" ? "classroom" : "main_lobby");
  talk(g, id);
  choose(g, "一起跑吧");
  go(g, "training_ground");
  g.waitUntil(910);
  talk(g, id);
  choose(g, "一起去起点");
  walk(g);
  choose(g, "开始合练");
  lap(g);
  g.nextDay();
  expect(reload(g).a.partners[id]).toBe(1);
});
