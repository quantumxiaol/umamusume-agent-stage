import { expect } from "vitest";
import { Campus } from "../src/game/simulation";
import type { EventId, Place } from "../src/game/world";

export function walk(g: Campus) {
  let n = 0;
  while (g.steps.length && n++ < 5000 && !g.page) g.tick(0.04);
  expect(g.steps).toHaveLength(0);
}
export function go(g: Campus, place: Place) {
  g.travel(place);
  walk(g);
  expect(g.a.place).toBe(place);
}
export function visit(g: Campus, place: Place, event: EventId) {
  if (place !== g.a.place) go(g, place);
  const s = g.zone.sites.find((s) => s.event === event)!;
  g.moveTo(s, s);
  walk(g);
}
export function choose(g: Campus, label: string) {
  const p = g.page;
  if (!p || typeof p === "string") throw Error("No dialog for " + label + ", " + g.notice);
  const action = p.actions.find((x) => x.label.includes(label));
  if (!action) throw Error("Missing " + label + " on " + p.body);
  action.run();
  return p.body;
}
export function talk(g: Campus, id = "silence-suzuka") {
  const w = g.walkers.find((w) => w.id === id)!;
  expect(w, id + " in " + g.zone.id).toBeDefined();
  g.moveTo(w, w);
  walk(g);
}
export function lap(g: Campus) {
  for (let i = 0; i < 6; i++) {
    expect(g.lap?.checkpoint).toBe(i);
    g.runSection();
    walk(g);
  }
  expect(g.lap).toBeNull();
}
export function reload(g: Campus) {
  return new Campus(JSON.stringify(g.a));
}
