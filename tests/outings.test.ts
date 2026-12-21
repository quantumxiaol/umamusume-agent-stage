import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { cook } from "../src/game/outings";
import { eat, fresh, purchase, studentSlot } from "../src/game/life";
import { choose, go, reload, visit, walk } from "./helpers";

it("bakes a harvest into a picnic, joins a friend on Saturday and finishes three stretches only once", () => {
  let g = new Campus();
  g.change("special-week");
  g.a.day = 5;
  g.a.bag.carrot = 0;
  visit(g, "dormitory", "garden");
  g.nextDay();
  visit(g, "dormitory", "garden");
  visit(g, "bakery_shop", "cook");
  choose(g, "制作一份");
  expect(g.a.bag).toMatchObject({ bento: 1, bun: 0, carrot: 1 });
  visit(g, "station", "outing");
  choose(g, "目白麦昆");
  g = reload(g);
  expect(g.walkers.some((w) => w.id === g.a.outing)).toBe(true);
  g.change("mejiro-mcqueen");
  expect(g.a.player).toBe("special-week");
  visit(g, "park", "picnic");
  const peer = studentSlot(g.a, "mejiro-mcqueen");
  peer.stamina = 19;
  choose(g, "开始野餐");
  expect(g.a.bag.bento).toBe(0);
  expect(peer.stamina).toBe(89);
  visit(g, "riverbank", "long_run");
  choose(g, "开始折返跑");
  for (let i = 0; i < 3; i++) {
    g = reload(g);
    expect(g.a.riverStep).toBe(i);
    g.runSection();
    walk(g);
  }
  expect(g.a.fitness).toBe(2);
  expect(g.a.outing).toBeNull();
  expect(g.a.hearts["mejiro-mcqueen"]).toBe(20);
  expect(g.a.lives["mejiro-mcqueen"]).toMatchObject({
    stamina: 69, fitness: 2, hearts: { "special-week": 20 }, coins: 300,
  });
  visit(g, "riverbank", "long_run");
  expect(g.page).toBeNull();
  expect(g.a.fitness).toBe(2);
  go(g, "ritto_1f");
  g.nextDay();
  expect(g.a.outing).toBeNull();
  expect(g.a.hearts["mejiro-mcqueen"]).toBe(20);
});
it("keeps weekend plans optional and prevents free meals and negative ingredients", () => {
  const g = new Campus();
  visit(g, "station", "outing");
  expect(g.a.outing).toBeNull();
  expect(g.notice).toContain("周六");
  const a = fresh();
  purchase(a, "bento");
  expect(a.bag.bento).toBe(0);
  cook(a);
  cook(a);
  expect(a.bag.bento).toBe(1);
  expect(a.bag.bun).toBe(0);
  a.stamina = 20;
  eat(a, "bento");
  expect(a.stamina).toBe(90);
  expect(a.bag.bento).toBe(0);
});
