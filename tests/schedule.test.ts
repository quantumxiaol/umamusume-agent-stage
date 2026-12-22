import { expect, it } from "vitest";
import { free } from "../src/game/navigation";
import { scheduled, studentAt } from "../src/game/schedule";
import { Campus } from "../src/game/simulation";
import { world } from "../src/game/world";

it("samples continuous walkable routes, including the lobby, plaza and stand", () => {
  for (const id of scheduled) {
    let prev = studentAt(id, 420);
    const seen = new Set([prev.place]);
    for (let t = 420; t < 1440; t += 0.25) {
      const s = studentAt(id, t);
      if (!free(world[s.place], s.pos.x, s.pos.y)) throw Error(id + " blocked at " + t);
      if (s.place !== prev.place) {
        expect(world[prev.place].exits.some((e) => e.to === s.place)).toBe(true);
        seen.add(s.place);
      }
      prev = s;
    }
    expect([...seen]).toContain("training_ground");
    if (id === "silence-suzuka")
      expect([...seen]).toEqual([
        "ritto_101",
        "ritto_1f",
        "dormitory",
        "academy_gate",
        "goddess_plaza",
        "main_lobby",
        "training_ground",
      ]);
  }
});
it("recreates the same position after changing areas, reloading or switching players", () => {
  const g = new Campus();
  g.a.minute = 886;
  const id = "silence-suzuka";
  const s = studentAt(id, g.a.minute);
  g.a.place = s.place;
  g.a.pos = { ...g.zone.start };
  g.populate();
  const loaded = new Campus(JSON.stringify(g.a));
  expect(loaded.walkers.find((w) => w.id === id)).toMatchObject(s.pos);
  loaded.change(id);
  expect(loaded.walkers.some((w) => w.id === id)).toBe(false);
  loaded.change("trainer");
  expect(loaded.walkers.find((w) => w.id === id)).toMatchObject(s.pos);
});

it("uses the actual overlap for early and late evening strolls", () => {
  const g = new Campus();
  const [host, guest] = ["tokai-teio", "mejiro-mcqueen"] as const;
  g.a.town.walks = [[host, guest]];
  const a = g.today(host).at(-2)!;
  const b = g.today(guest).at(-2)!;
  g.a.minute = Math.max(a.at, b.at);
  expect(g.a.minute).toBeLessThan(1160);
  expect(g.where(host).label).toContain("目白麦昆");
  expect(g.where(guest).label).toContain("东海帝皇");
  g.a.minute = Math.min(a.leave, b.leave) + 1;
  expect(g.where(host).label).not.toContain("目白麦昆");
});
