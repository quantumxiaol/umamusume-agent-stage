import { describe, expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { residents } from "../src/game/residents";
import { agenda } from "../src/game/schedule";
import { free, isExit, path } from "../src/game/navigation";
import { checkpoints, places, point, world } from "../src/game/world";

for (const id of places)
  describe(id, () => {
    const z = world[id];
    it("has reachable sites, return spawns and NPC endpoints", () => {
      for (const site of z.sites) {
        expect(path(z, z.start, site, site.radius - 0.15), site.label).not.toBeNull();
      }
      for (const e of z.exits) {
        expect(path(z, z.start, e, 0, e), e.to).not.toBeNull();
        expect(free(z, e.spawn.x, e.spawn.y)).toBe(true);
        expect(world[e.to].exits.some((r) => r.to === id)).toBe(true);
      }
      const checked = new Set<string>();
      for (const day of [1, 2, 3, 6, 7, 14]) {
        for (const student of residents) {
          for (const stop of agenda(student, day)) {
            if (stop.place !== id) continue;
            const key = JSON.stringify(stop.pos);
            if (checked.has(key)) continue;
            checked.add(key);
            expect(path(z, z.start, stop.pos), student + " in " + id).not.toBeNull();
          }
        }
      }
    });
    it("routes between maps without walking into walls or bouncing back", () => {
      for (const to of places) {
        // Each trip starts in the morning. Chaining all 24 trips now crosses midnight.
        const game = new Campus();
        game.a.place = id;
        game.a.pos = { ...z.start };
        game.populate();
        game.travel(to);
        let n = 0,
          collision = false;
        while (game.steps.length && ++n < 4000) {
          game.tick(0.04);
          if (!free(game.zone, game.a.pos.x, game.a.pos.y)) collision = true;
        }
        expect(collision).toBe(false);
        expect(game.a.place).toBe(to);
        expect(game.a.pos).toEqual(world[to].start);
        expect(game.zone.exits.some((e) => isExit(e, game.a.pos))).toBe(false);
      }
    });
  });
it("allows walking around the pool but never through it", () => {
  const z = world.goddess_plaza;
  const g = new Campus();
  for (let i = 0; i < 80; i++) g.tick(0.025, 0, -1);
  expect(g.a.pos.y).toBeGreaterThan(36);
  expect(path(z, z.start, point(40, 32))).toBeNull();
  const detour = path(z, z.start, point(40, 25))!;
  expect(detour.some((p) => Math.abs(p.x - 40) >= 5)).toBe(true);
});
it("can visit every lap checkpoint", () => {
  for (const p of checkpoints)
    expect(path(world.training_ground, world.training_ground.start, p)).not.toBeNull();
});
