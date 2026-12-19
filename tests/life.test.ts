import { readdirSync, readFileSync } from "node:fs";
import { baseFrame } from "../src/art/actors";
import { describe, expect, it } from "vitest";
import { bond, bundles, fresh, garden, purchase, restore, sleep } from "../src/game/life";
import { free } from "../src/game/navigation";
import { Campus } from "../src/game/simulation";
import { lane, places, point, tour, world, type EventId, type Place } from "../src/game/world";

function finishWalk(g: Campus) {
  let count = 0;
  while (g.steps.length && ++count < 5000) {
    g.tick(0.03);
    if (!free(g.zone, g.a.pos.x, g.a.pos.y)) throw new Error("walked into " + g.a.place + " obstacle");
  }
  expect(g.steps).toHaveLength(0);
}
function visit(g: Campus, id: Place, event: EventId) {
  if (g.zone.id !== id) {
    g.travel(id);
    finishWalk(g);
  }
  const s = g.zone.sites.find((t) => t.event === event)!;
  g.moveTo(s, s);
  finishWalk(g);
}
function confirm(g: Campus) {
  const p = g.page;
  if (!p || typeof p === "string") throw Error("no dialogue");
  p.actions[0]!.run();
}

describe("daily life", () => {
  it("follows 01–07 across the road and through the lobby, paying the reward once", () => {
    let g = new Campus();
    for (let i = 0; i < tour.length; i++) {
      g.followTour();
      finishWalk(g);
      expect(g.a.tourStep, tour[i]!.label).toBe(i + 1);
      g = new Campus(JSON.stringify(g.a));
    }
    expect(g.a.place).toBe("main_lobby");
    expect(g.a.coins).toBe(500);
    g.followTour();
    g.tick(0.03);
    expect(g.a.coins).toBe(500);
  });
  it("keeps day, inventory, friendship and crops across reload and sleep", () => {
    const g = new Campus();
    const w = g.walkers[0]!;
    g.moveTo(w, w);
    finishWalk(g);
    confirm(g);
    expect(g.a.hearts[w.id]).toBe(20);
    expect(bond(g.a, w.id, true)).toBe(0);
    expect(g.a.bag.rose).toBe(1);
    visit(g, "main_lobby", "read");
    confirm(g);
    expect(g.a.knowledge).toBe(1);
    visit(g, "shopping_street", "flowers");
    confirm(g);
    expect(g.a.bag.rose).toBe(2);
    visit(g, "dormitory", "garden");
    expect(g.a.bag.seed).toBe(2);
    visit(g, "dormitory", "garden");
    expect(g.a.bag.seed).toBe(2);
    visit(g, "dormitory", "sleep");
    confirm(g);
    expect(g.a.day).toBe(2);
    const after = new Campus(JSON.stringify(g.a));
    visit(after, "dormitory", "garden");
    expect(after.a.bag.carrot).toBe(6);
    expect(after.a.bag.seed).toBe(3);
    expect(after.a.hearts[w.id]).toBe(20);
    expect(bond(after.a, w.id)).toBe(5);
    expect(after.a.done).toEqual(["garden", "talk:" + w.id]);
  });
  it("prevents overdrafts and repeated harvests", () => {
    const a = fresh();
    a.coins = 0;
    purchase(a, "bun");
    expect(a.bag.bun).toBe(1);
    const p = point(12, 2);
    garden(a, p);
    sleep(a);
    garden(a, p);
    garden(a, p);
    expect(a.bag.carrot).toBe(6);
  });
  it("assigns each student at most once per shift", () => {
    const g = new Campus();
    for (const minute of [480, 900, 1190]) {
      const students: string[] = [];
      for (const place of places) {
        g.a.minute = minute;
        g.a.place = place;
        g.populate();
        students.push(...g.walkers.map((w) => w.id));
      }
      expect(students).not.toContain(g.a.player);
      expect(new Set(students).size).toBe(students.length);
    }
  });
  it("drops invalid saves and stops the clock behind menus", () => {
    for (const raw of [
      "{",
      "null",
      JSON.stringify({ ...fresh(), pos: point(40, 32) }),
      JSON.stringify({ ...fresh(), bag: null }),
    ]) {
      expect(restore(raw)).toEqual(fresh());
    }
    const g = new Campus();
    g.a.minute = 1439.99;
    g.open("journal");
    g.tick(0.1);
    expect(g.a.day).toBe(1);
    g.open(null);
    g.tick(0.1);
    expect(g.a.day).toBe(2);
    expect(g.a.minute).toBe(420);
  });
  it("cancels automatic walking on manual input", () => {
    const g = new Campus();
    g.travel("dormitory");
    g.tick(0.04, 1);
    expect(g.trip).toBeUndefined();
    expect(g.steps).toHaveLength(0);
    expect(g.a.pos.x).toBeGreaterThan(40);
  });
});

it("runs a timed lap in six sections and pays a daily bonus only once", () => {
  const g = new Campus();
  g.change("special-week");
  for (const r of [25, 26.5, 28])
    for (const p of lane(r)) expect(free(world.training_ground, p.x, p.y)).toBe(true);
  for (let i = 0; i < 2; i++) {
    visit(g, "training_ground", "practice");
    confirm(g);
    for (let j = 0; j < 6; j++) {
      expect(g.lap?.checkpoint).toBe(j);
      g.runSection();
      finishWalk(g);
    }
    expect(g.lap).toBeNull();
    expect(g.a.record).toBeGreaterThan(28);
    expect(g.a.fitness).toBe(i + 1);
    expect(g.a.coins).toBe(460 + 60 * i);
  }
});

it("loads the full ChibiWeaver roster and all animation frames used in game", () => {
  const dir = "content/characters";
  expect(bundles.slice().sort()).toEqual(
    readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort(),
  );
  for (const key of bundles) {
    const atlas = JSON.parse(readFileSync(dir + "/" + key + "/atlas.json", "utf8"));
    for (const face of ["up", "down", "left", "right"] as const)
      for (const state of ["idle", "walk"])
        for (let i = 0; i < 2; i++) {
          expect(atlas.frames[state + "/" + face + "/00" + i].frame).toMatchObject({ ...baseFrame(face, state === "walk", i), w: 64, h: 64 });
        }
    expect(atlas.frames["idle/down/000"].frame).toMatchObject({ x: 0, y: 0 });
  }
});
