import { expect, it } from "vitest";
import { advanceCommunity } from "../src/game/community";
import { free, isExit } from "../src/game/navigation";
import { pastimes } from "../src/game/pastimes";
import { isStudent, residents } from "../src/game/roles";
import { Campus } from "../src/game/simulation";
import { round, world, type Place } from "../src/game/world";
import { reload } from "./helpers";

it("spreads the morning rush across the gate and replays it regardless of sampling order", () => {
  const g = new Campus();
  g.nextDay();
  g.a.place = "academy_gate";
  g.a.pos = { ...g.zone.start };
  g.populate();
  const jump = reload(g);
  for (let i = 0; i < 800; i++) g.tick(1 / 30);
  jump.waitUntil(460);
  const onRoad = g.walkers.filter((w) => isStudent(w.id));
  expect(onRoad.length).toBeGreaterThan(15);
  expect(onRoad.length).toBeLessThan(70);
  const lanes = new Map<number, number>();
  for (const w of onRoad) {
    const { x } = round(w);
    lanes.set(x, (lanes.get(x) ?? 0) + 1);
  }
  expect(lanes.size).toBeGreaterThanOrEqual(6);
  expect(Math.max(...lanes.values())).toBeLessThan(18);
  const loaded = reload(jump);
  for (const id of residents.slice().reverse()) {
    const a = g.where(id);
    const b = jump.where(id);
    expect(a.place).toBe(b.place);
    expect(a.pos.x).toBeCloseTo(b.pos.x);
    expect(a.pos.y).toBeCloseTo(b.pos.y);
    expect(loaded.where(id)).toEqual(b);
  }
});

it("keeps groups together and gives hungry students food even when all dining rooms fill", () => {
  const g = new Campus();
  for (const n of Object.values(g.a.town.life.needs)) n.fullness = 5;
  g.waitUntil(755);
  const choices = g.a.town.life.noon;
  const kinds = new Set<string>();
  for (const id of residents) {
    const c = choices[id]!;
    kinds.add(c.kind);
    expect(pastimes[c.kind].effect[1]).toBeGreaterThan(40);
    if (c.peer) expect(choices[c.peer]?.kind).toBe(c.kind);
    expect(g.where(id).place).toBe(pastimes[c.kind].place);
  }
  expect(kinds).toEqual(new Set(["bread", "meal", "bento", "sandwich"]));
});

it("limits overlapping journeys, rotates practice and spreads free time over a full week", { timeout: 30000 }, () => {
  const g = new Campus();
  let samples = 0, crowded = 0, peak = 0;
  const practice = new Set<Place>();
  for (let day = 2; day <= 8; day++) {
    g.nextDay();
    for (let t = 420; t <= 1330; t++) {
      g.a.minute = t;
      advanceCommunity(g.a);
      const cells = new Map<string, number>();
      const areas = new Map<Place, number>();
      let top = 0;
      for (const id of residents) {
        const s = g.where(id);
        const z = world[s.place];
        if (!free(z, s.pos.x, s.pos.y) || (!s.moving && z.exits.some((e) => isExit(e, s.pos))))
          throw Error(id + " off path at " + day + "/" + t);
        const p = round(s.pos);
        const k = s.place + "/" + (p.y * z.w + p.x);
        const n = (cells.get(k) ?? 0) + 1;
        top = Math.max(top, n);
        cells.set(k, n);
        areas.set(s.place, (areas.get(s.place) ?? 0) + 1);
      }
      samples++;
      if (top >= 3) crowded++;
      peak = Math.max(peak, top);
      if ([755, 960, 1180, 1330].includes(t)) expect(top).toBe(1);
      if (t === 755 || t === 1180) {
        expect(areas.get("bakery_shop") ?? 0).toBeLessThanOrEqual(18);
        expect(areas.get("cafeteria") ?? 0).toBeLessThanOrEqual(28);
      }
      if (t === 960) {
        expect(areas.size).toBeGreaterThanOrEqual(8);
        expect(Math.max(...areas.values())).toBeLessThan(30);
        practice.add(g.where("rice-shower").place);
      }
    }
  }
  expect(practice.size).toBeGreaterThanOrEqual(3);
  expect(crowded / samples).toBeLessThan(0.05);
  expect(peak).toBeLessThanOrEqual(5);
});
