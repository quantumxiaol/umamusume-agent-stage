import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { stamps } from "../src/game/world";
import { choose, go, reload, visit, walk } from "./helpers";

it("can wake in the bedroom, use the desk and closet, attend class and walk back downstairs", () => {
  let g = new Campus();
  g.change("special-week");
  visit(g, "ritto_101", "sleep");
  choose(g, "休息过夜");
  g = reload(g);
  expect([g.a.day, g.a.minute, g.a.place]).toEqual([2, 420, "ritto_101"]);
  visit(g, "ritto_101", "journal");
  expect(g.page).toBe("journal");
  g.open(null);
  visit(g, "ritto_101", "outfit");
  expect(g.page).toBe("wardrobe");
  g.open(null);
  visit(g, "classroom", "lesson");
  choose(g, "开始听课");
  expect(g.a.knowledge).toBe(2);
  expect(g.a.minute).toBe(720);
  choose(g, "去大厅");
  walk(g);
  expect(g.a.place).toBe("main_lobby");
  visit(g, "classroom", "lesson");
  expect(g.page).toBeNull();
  expect(g.a.knowledge).toBe(2);
});
it("does not change the six-stamp reward when visiting interiors", () => {
  const g = new Campus();
  for (const p of ["classroom", "ritto_101", ...stamps] as const) go(g, p);
  expect(g.a.coins).toBe(600);
  go(g, "ritto_101");
  expect(g.a.coins).toBe(600);
});

it("restores V1.0 saves on newly opened doors without losing items or currency", () => {
  const g = new Campus();
  for (const [place, x, y] of [
    ["dormitory", 35, 25],
    ["main_lobby", 22, 20],
    ["shopping_street", 17, 21],
    ["shopping_street", 47, 43],
    ["academy_gate", 4, 84],
  ] as const) {
    const old = {
      ...g.a,
      place,
      pos: { x, y },
      coins: 988,
      bag: { ...g.a.bag, bento: undefined, carrot: 42 },
      week: undefined,
      plan: undefined,
      outing: undefined,
      riverStep: undefined,
    };
    const loaded = new Campus(JSON.stringify(old));
    expect(loaded.a).toMatchObject({ place, coins: 988, bag: { carrot: 42, bento: 0 } });
    expect(loaded.a.pos).not.toEqual(old.pos);
    loaded.tick(0.016);
    expect(loaded.a.place).toBe(place);
  }
});
