import { expect, it } from "vitest";
import { acceptInvitation } from "../src/game/invitations";
import { Campus, clockSpeeds } from "../src/game/simulation";
import { clockPanel } from "../src/ui/clock";
import { choose, lap, reload, visit } from "./helpers";

it("changes only the campus clock, keeping movement and stamina on real time", () => {
  const normal = new Campus();
  const start = normal.a.minute;
  normal.tick(0.05, 1, 0, true);
  expect(normal.moving).toBe(true);
  for (const speed of clockSpeeds) {
    const g = new Campus();
    g.speed = speed;
    g.tick(0.05, 1, 0, true);
    expect(g.a.pos).toEqual(normal.a.pos);
    expect(g.a.stamina).toBe(normal.a.stamina);
    expect(g.a.minute).toBeCloseTo(start + 0.05 * 1.5 * speed);
  }
});

it("keeps a planned walk across the clock panel and cancels it only on a time jump", () => {
  const g = new Campus();
  g.travel("training_ground");
  const steps = g.steps;
  expect(steps.length).toBeGreaterThan(0);
  const before = { ...g.a.pos };
  g.open("clock");
  g.speed = 5;
  g.tick(1);
  expect(g.a.pos).toEqual(before);
  expect(g.a.minute).toBe(480);
  g.open(null);
  expect(g.steps).toBe(steps);
  g.tick(0.05);
  expect(g.moving).toBe(true);
  g.open("clock");
  g.waitUntil(720);
  expect(g.trip).toBeUndefined();
  expect(g.steps).toHaveLength(0);
  expect(g.speed).toBe(1);
  expect(g.page).toBeNull();
});

it("rejects unknown rates, invalid targets, rewinding and jumps into tomorrow", () => {
  const g = new Campus();
  g.open("clock");
  for (const value of [NaN, Infinity, -1, 480, 479, 481.5, 1440, 1800]) {
    g.speed = value;
    g.waitUntil(value);
    expect(g.speed).toBe(1);
    expect(g.a.minute).toBe(480);
    expect(g.page).toBe("clock");
  }
  g.speed = 0;
  g.waitUntil(1439);
  g.tick(2);
  expect(g.a.minute).toBe(1439);
  expect(clockPanel(g, "")).not.toContain("clock-jump");
  g.speed = 20;
  g.tick(0.05);
  expect(g.a).toMatchObject({ day: 2, minute: 420 });
  expect(g.speed).toBe(1);
});

it("defaults to the invitation and saves schedule changes once across accelerated time and fast forward", () => {
  const g = new Campus();
  const id = "rice-shower";
  expect(acceptInvitation(g.a, { kind: "shopping", id, day: 1 })).toBe(true);
  const direct = reload(g);
  direct.waitUntil(960);
  g.open("clock");
  expect(clockPanel(g, "")).toContain('value="16:00"');
  g.speed = 20;
  g.open(null);
  for (let i = 0; i < 200; i++) g.tick(0.05);
  expect(g.a.minute).toBe(780);
  g.open("clock");
  let saved = "";
  g.onSave = (a) => (saved = JSON.stringify(a));
  g.waitUntil(960);
  const loaded = new Campus(saved);
  expect(loaded.a.minute).toBe(960);
  expect(loaded.where(id).place).toBe("shopping_street");
  expect(loaded.a.town).toEqual(direct.a.town);
});

it("keeps follow controls independent and pauses a student mid-journey", () => {
  const g = new Campus();
  g.speed = 2;
  g.watch("silence-suzuka");
  expect(g.speed).toBe(1);
  g.waitUntil(880);
  expect(g.focus?.moving).toBe(true);
  const pos = { x: g.focus!.x, y: g.focus!.y };
  g.speed = 0;
  g.tick(1);
  expect(g.focus).toMatchObject({ ...pos, moving: false });
  expect(g.nextStop?.at).toBe(900);
  expect(clockPanel(g, "")).toContain('value="15:00"');
  g.watchNext();
  expect(g.a.minute).toBe(900);
  g.watch(null);
  expect(g.speed).toBe(2);
  expect(reload(g).speed).toBe(1);
});

it("locks the clock at normal speed during timed laps and resumes the chosen rate at the finish", () => {
  const g = new Campus();
  g.change("special-week");
  visit(g, "training_ground", "practice");
  g.speed = 10;
  choose(g, "开始计时");
  const start = g.a.minute;
  g.open("clock");
  expect(clockPanel(g, "")).not.toContain("clock-rates");
  g.speed = 0;
  g.waitUntil(1300);
  expect(g.speed).toBe(1);
  expect(g.a.minute).toBe(start);
  g.open(null);
  g.tick(0.05);
  expect(g.a.minute).toBeCloseTo(start + 0.075);
  lap(g);
  expect(g.speed).toBe(10);
});
