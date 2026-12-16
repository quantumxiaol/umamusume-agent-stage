import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { stamps } from "../src/game/world";
import { choose, go, reload, visit, walk } from "./helpers";

it("can wake in the bedroom, use the desk and closet, attend class and walk back downstairs", () => {
  let g = new Campus();
  visit(g, "bedroom", "sleep");
  choose(g, "休息过夜");
  g = reload(g);
  expect([g.a.day, g.a.minute, g.a.place]).toEqual([2, 420, "bedroom"]);
  visit(g, "bedroom", "journal");
  expect(g.page).toBe("journal");
  g.open(null);
  visit(g, "bedroom", "outfit");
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
  for (const p of ["classroom", "bedroom", ...stamps] as const) go(g, p);
  expect(g.a.coins).toBe(600);
  go(g, "bedroom");
  expect(g.a.coins).toBe(600);
});
