import { it, expect } from "vitest";
import { Campus } from "../src/game/simulation";
import { choose, go, lap, reload, talk, visit, walk } from "./helpers";

function invite() {
  const g = new Campus();
  g.change("special-week");
  go(g, "main_lobby");
  talk(g);
  return g;
}
it.each([0, 100])("runs a joint lap from a saved invitation with previous best %i", (best) => {
  let g = invite();
  g.a.record = best;
  choose(g, "一起跑吧");
  go(g, "training_ground");
  g.waitUntil(900);
  g = reload(g);
  talk(g);
  choose(g, "一起去起点");
  walk(g);
  choose(g, "开始合练");
  lap(g);
  expect(g.a.plan?.state).toBe(best ? "record" : "finished");
  const coins = g.a.coins;
  choose(g, "明天见");
  visit(g, "training_ground", "practice");
  choose(g, "开始计时");
  lap(g);
  expect(g.a.coins).toBe(coins + 60);
  g.nextDay();
  g = reload(g);
  g.waitUntil(480);
  go(g, "main_lobby");
  talk(g);
  expect(choose(g, "一起跑吧")).toContain(best ? "新的纪录" : "逆风");
  expect(g.a.plan?.state).toBe("accepted");
});
it("checks both students before charging for a joint lap", () => {
  const g = invite();
  choose(g, "一起跑吧");
  go(g, "training_ground");
  g.waitUntil(900);
  talk(g);
  choose(g, "一起去起点");
  walk(g);
  const stamina = g.a.stamina;
  const peer = g.a.lives["silence-suzuka"]!;
  peer.stamina = 14;
  choose(g, "开始合练");
  expect(g.lap).toBeNull();
  expect(g.notice).toContain("体力不足");
  expect(g.a.stamina).toBe(stamina);
  expect(peer.stamina).toBe(14);
  expect(peer.partners).toEqual({});
});
it("distinguishes a missed appointment from turning one down", () => {
  for (const missed of [true, false]) {
    const g = invite();
    choose(g, missed ? "一起跑吧" : "今天另有安排");
    g.waitUntil(1080);
    g.nextDay();
    g.waitUntil(480);
    go(g, "main_lobby");
    talk(g);
    expect(choose(g, "一起跑吧").includes("没能一起跑")).toBe(missed);
  }
});
