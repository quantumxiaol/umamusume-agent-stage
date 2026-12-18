import { expect, it } from "vitest";
import { bedPosition, motionTime, posture } from "../src/art/posture";
import { addressOf } from "../src/game/dorms";
import students from "../src/game/students.json";
import { Coaching } from "../src/game/coaching";
import { rememberMoment } from "../src/game/community";
import { Campus } from "../src/game/simulation";
import { bedside, point } from "../src/game/world";
import { go, talk } from "./helpers";

const suzuka = "silence-suzuka",
  teio = "tokai-teio",
  special = "special-week";
function npc(g: Campus, id: string) {
  const actor = g.walkers.find((w) => w.id === id)!;
  return posture(g, g.zone.id, id, actor, actor.facing, actor.moving, false, 2);
}

it("renders actual morning study, lunch, bedtime conversations and each roommate's own bed", () => {
  const g = new Campus();
  g.watch(teio);
  g.waitUntil(545);
  expect(npc(g, teio)).toBe("read");
  g.watch(suzuka);
  g.waitUntil(735);
  expect(npc(g, suzuka)).toBe("eat");
  g.waitUntil(1340);
  expect([npc(g, suzuka), npc(g, special)]).not.toContain("sleep");
  g.waitUntil(1365);
  const snapshot = JSON.stringify(g.a);
  expect(g.zone.id).toBe("ritto_101");
  for (const id of [suzuka, special]) expect(npc(g, id)).toBe("sleep");
  expect(bedPosition(g.zone.id, suzuka, bedside(1))?.x).toBe(25);
  expect(bedPosition(g.zone.id, special, bedside(0))?.x).toBe(11);
  expect(bedPosition(g.zone.id, special, bedside(1))).toBeUndefined();
  expect(bedPosition(g.zone.id, teio, bedside(0))).toBeUndefined();
  expect(JSON.stringify(g.a)).toBe(snapshot);
  expect(posture(g, "ritto_101", suzuka, bedside(1), "up", false, true, 1)).toBeUndefined();
});

it("puts every resident in her own bed when the trainer follows her after lights out", () => {
  const g = new Campus();
  g.waitUntil(1365);
  for (const id of Object.keys(students)) {
    g.watch(id);
    const { place, side } = addressOf(id);
    expect(g.zone.id, id).toBe(place);
    expect(npc(g, id), id).toBe("sleep");
    const actor = g.walkers.find((walker) => walker.id === id)!;
    expect(bedPosition(place, id, actor)?.x, id).toBe(side === 0 ? 11 : 25);
  }
});

it("only runs during sprints, training and laps, leaving the coach and normal walkers alone", () => {
  const g = new Campus();
  const runner = (id: string, player: boolean) =>
    posture(g, "training_ground", id, point(1, 1), "left", true, player, 1);
  expect(runner(teio, false)).toBeUndefined();
  expect(runner(teio, true)).toBeUndefined();
  g.sprint = true;
  expect(runner(teio, true)).toBe("run");
  g.sprint = false;
  g.coaching = new Coaching(teio, "pace", 0);
  expect(runner(teio, false)).toBe("run");
  expect(runner(suzuka, false)).toBeUndefined();
  expect(runner("trainer", true)).toBeUndefined();
  g.coaching = null;
  g.lap = { checkpoint: 0, seconds: 0, offTrack: false, partner: special };
  expect(runner(special, false)).toBe("run");
});

it("uses local conversation and event state without calling a model", () => {
  const g = new Campus();
  go(g, "main_lobby");
  talk(g, suzuka);
  expect(npc(g, suzuka)).toBe("talk");
  g.open(null);
  rememberMoment(g.a, "gift", suzuka);
  expect(npc(g, suzuka)).toBe("happy");
  g.waitUntil(Math.ceil(g.a.minute + 5));
  expect(npc(g, suzuka)).not.toBe("happy");
  g.a.town.news.push({
    day: g.a.day,
    minute: g.a.minute,
    place: g.a.place,
    pair: [suzuka, special],
    variant: 1,
  });
  expect(npc(g, suzuka)).toBe("talk");
  g.a.minute += 4;
  expect(npc(g, suzuka)).not.toBe("talk");
});

it("lets a player and guest settle into the same activity, then releases the pose on movement", () => {
  const game = new Campus();
  game.change(special);
  const a = game.a;
  a.place = "library";
  const pose = (id: string, moving = false) =>
    posture(game, a.place, id, a.pos, "up", moving, id === a.player, 1);
  expect(pose(special)).toBeUndefined();
  rememberMoment(a, "activity", suzuka);
  expect(pose(special)).toBe("read");
  expect(pose(suzuka)).toBe("read");
  expect(pose(special, true)).toBeUndefined();
  a.place = "cafeteria";
  rememberMoment(a, "activity", teio);
  expect(pose(special)).toBe("eat");
  expect(pose(teio)).toBe("eat");
});

it("staggers the idle cycle across the whole class without touching the world clock", () => {
  const phases = Object.keys(students).map((id) => motionTime(id, 0));
  expect(new Set(phases).size).toBe(phases.length);
  expect(phases.every((t) => t >= 0 && t < 12)).toBe(true);
  expect(motionTime(teio, 20) - motionTime(teio, 10)).toBeCloseTo(10);
});

it("keeps small idle gestures front-facing and reacts to local mood", () => {
  const g = new Campus();
  const act = (phase: number) => posture(g, "goddess_plaza", teio, g.a.pos, "down", false, true, phase);
  const needs = g.a.town.life.needs[teio]!;
  needs.mood = 70;
  expect(act(0.2)).toBe("blink");
  expect(act(6.2)).toBe("ear_twitch");
  expect(act(9.7)).toBe("tail_sway");
  needs.mood = 20;
  expect(act(0.2)).toBe("angry");
  needs.mood = 40;
  expect(act(0.2)).toBe("sad");
  needs.mood = 95;
  expect(act(0.2)).toBe("happy");
  expect(posture(g, "goddess_plaza", teio, g.a.pos, "left", false, true, 0.2)).toBeUndefined();
});
