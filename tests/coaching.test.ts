import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { free } from "../src/game/navigation";
import { confirmedFacts } from "../src/agent/stage";
import { choose, go, reload, talk, visit, walk } from "./helpers";

const id = "silence-suzuka";
function watchRace(g: Campus) {
  const pos = { ...g.a.pos };
  expect(g.coaching).toBeTruthy();
  const start = { ...g.focus! };
  g.coaching!.follow = false;
  expect(g.focus).toBeUndefined();
  g.coaching!.follow = true;
  g.tick(0.05, 1, 1, true);
  expect(g.focus!.x).not.toBe(start.x);
  let frames = 0;
  while (g.coaching && frames++ < 1500) {
    expect(g.speed).toBe(1);
    expect(g.focus?.id).toBe(id);
    if (!free(g.zone, g.focus!.x, g.focus!.y)) throw Error("ran off course");
    g.coaching.cue();
    g.coaching.cue();
    g.tick(0.05, 1, 1, true);
  }
  expect(g.a.pos).toEqual(pos);
  expect(g.coaching).toBeNull();
  expect(g.a.team.history.at(-1)?.cues).toBe(g.a.place === "riverbank" ? 3 : 6);
  choose(g, "结束指导");
}
it("assigns the lap, stamina and growth to the athlete, even before her first playable session", () => {
  const g = new Campus();
  go(g, "main_lobby");
  talk(g);
  choose(g, "我来指导训练");
  g.waitUntil(900);
  go(g, "training_ground");
  talk(g);
  choose(g, "去场边计时");
  walk(g);
  const stamina = g.a.stamina;
  choose(g, "弯道节奏");
  expect(reload(g).a.team.history).toEqual([]);
  watchRace(g);
  expect(g.a).toMatchObject({ stamina, record: 0, fitness: 0, knowledge: 1, team: { lead: id } });
  expect(g.a.lives[id]).toMatchObject({ stamina: 85, fitness: 1, knowledge: 1 });
  expect(g.a.lives[id]?.partners.trainer).toBe(1);
  expect(g.a.lives[id]?.hearts.trainer).toBe(10);
  expect(g.a.hearts[id]).toBe(15);
  expect(g.a.lives[id]!.record).toBeGreaterThan(30);
  expect(confirmedFacts(g, id)).toContain("场边");
  expect(g.a.town.books[id]!.events.at(-1)).toMatchObject({ other: "trainer", kind: "coaching" });
  const restored = reload(g);
  expect(restored.a.team).toEqual(g.a.team);
  restored.change(id);
  expect(restored.a.record).toBe(g.a.team.history[0]!.seconds);
});
it.each([
  ["training_ground", "practice", "校内赛"],
  ["racecourse", "tokyo", "东京草地赛"],
  ["riverbank", "long_run", "河堤折返"],
] as const)("watches the athlete at %s", (zone, event, label) => {
  const g = new Campus();
  g.a.day = 6;
  g.a.team.lead = id;
  g.a.week.enrolled = true;
  visit(g, zone, event);
  choose(g, label);
  watchRace(g);
  expect(g.a.fitness).toBe(0);
  expect(g.a.tokyoBest).toBe(0);
  if (event === "tokyo") expect(g.a.lives[id]?.tokyoBest).toBeGreaterThan(0);
  if (event === "practice") expect(g.a.week.result).toBeGreaterThan(0);
  if (event === "long_run") expect(g.a.done).toContain("river");
});
it("can stop coaching without a reward and rejects a tired athlete", () => {
  const g = new Campus();
  g.a.team.lead = id;
  visit(g, "training_ground", "practice");
  choose(g, "匀速");
  g.tick(1);
  g.stopCoaching();
  expect(g.a.team.history).toHaveLength(0);
  expect(g.a.lives[id]).toBeUndefined();
  g.change(id);
  g.a.stamina = 5;
  g.change("trainer");
  visit(g, "training_ground", "practice");
  choose(g, "末段");
  expect(g.notice).toContain("体力不足");
  expect(g.coaching).toBeNull();
});
