import { expect, it, vi } from "vitest";
import {
  advanceCommunity,
  describe,
  gatherings,
  newsLimit,
  greeting,
  rememberMoment,
  sharedHistory,
} from "../src/game/community";
import { acceptInvitation, availableInvitations } from "../src/game/invitations";
import { saveString } from "../src/game/archive";
import { bond, fresh, roster } from "../src/game/life";
import { free, isExit } from "../src/game/navigation";
import { homeOf, residents } from "../src/game/residents";
import { isStudent, staffIds, walkers } from "../src/game/roles";
import { agenda, studentAt } from "../src/game/schedule";
import { Campus } from "../src/game/simulation";
import { dist, world } from "../src/game/world";
import { reload } from "./helpers";

const rice = "rice-shower",
  suzuka = "silence-suzuka";

it("shares greetings once per pair and flowers once per sender, without moving a first-time player home", () => {
  let g = new Campus();
  g.change("special-week");
  expect(bond(g.a, suzuka)).toBe(5);
  expect(bond(g.a, suzuka, true)).toBe(15);
  g = new Campus(saveString(g.a));
  const at = g.where(suzuka);
  g.change(suzuka);
  expect(g.a.place).toBe(at.place);
  expect(g.a.pos).toEqual(at.pos);
  expect(g.a.hearts["special-week"]).toBe(20);
  expect(g.a.bag.rose).toBe(2);
  expect(bond(g.a, "special-week")).toBe(0);
  expect(bond(g.a, "special-week", true)).toBe(15);
  expect(bond(g.a, "special-week", true)).toBe(0);
  expect(g.a.lives["special-week"]?.hearts[suzuka]).toBe(35);
  g.nextDay();
  expect(bond(g.a, "special-week")).toBe(5);
  expect(g.a.lives["special-week"]?.hearts[suzuka]).toBe(40);
});

it("preserves readable notes on older activities with a missing peer", () => {
  const a = fresh();
  rememberMoment(a, "activity", undefined, "在图书馆");
  rememberMoment(a, "coaching");
  const next = new Campus(saveString(a));
  expect(next.a.town.books.trainer?.events.map(describe)).toEqual(["在图书馆", "训练完成"]);
});

it("keeps distinct playable saves under one clock, including outfits, crops and resources", () => {
  let g = new Campus();
  expect(g.a.player).toBe("trainer");
  expect(residents.length).toBeGreaterThanOrEqual(29);
  const ids = Object.keys(roster);
  const goals = ids.map((player, i) => {
    g.change(player, i % 2 === 1);
    expect(g.a.player).toBe(player);
    expect(g.a.bag.carrot).toBe(3);
    expect(g.a.done).toEqual([]);
    const fields = {
      player,
      place: g.a.place,
      pos: { ...g.a.pos },
      coins: 100 + i,
      stamina: 30 + (i % 71),
      fitness: i,
      tokyoBest: i + 12,
      record: i + 40,
      planted: { ["plot" + i]: 1 },
      done: ["task" + i],
      hearts: { [suzuka]: i },
      race: i % 2 === 1 && isStudent(player),
    };
    Object.assign(g.a, fields);
    g.a.bag.carrot = i;
    return { ...fields, bag: { carrot: i } };
  });
  g.waitUntil(650);
  g = reload(g);
  expect(Object.keys(g.a.lives).sort()).toEqual(ids.filter((id) => id !== g.a.player).sort());
  for (const goal of goals) {
    g.change(goal.player);
    expect(g.a).toMatchObject({ ...goal, minute: 650 });
    expect(g.a.lives[goal.player]).toBeUndefined();
    for (const slot of Object.values(g.a.lives))
      if ("lives" in slot || "town" in slot) throw Error("nested save");
  }
  g.reset();
  expect(g.a.player).toBe("trainer");
  expect(g.a.lives).toEqual({});
  expect(g.a.coins).toBe(300);
});

it("migrates a single character and isolates corruption without losing unaffected lives or the date", () => {
  const old = { ...fresh("special-week"), coins: 867, day: 4, minute: 774 };
  const raw = JSON.stringify(old, (k, v) => (["town", "tokyoBest", "lives"].includes(k) ? undefined : v));
  const g = new Campus(raw);
  expect(g.a).toMatchObject({ player: "special-week", coins: 867, tokyoBest: 0, day: 4 });
  g.change(rice);
  g.a.coins = 111;
  g.change("trainer");
  g.a.lives[rice]!.stamina = -1;
  const after = reload(g);
  expect(after.a.lives[rice]).toBeUndefined();
  after.a.coins = -1;
  const final = reload(after);
  expect(final.a).toMatchObject({ day: 4, minute: 774, coins: 300 });
  final.change("special-week");
  expect(final.a.coins).toBe(867);
});

it("resolves appointments even when the owner changes roles and applies rollover once per profile", () => {
  let g = new Campus();
  g.a.week.lessons = 4;
  expect(acceptInvitation(g.a, { kind: "picnic", id: suzuka, day: 6 })).toBe(true);
  expect(acceptInvitation(g.a, { kind: "practice", id: "special-week", day: 1 })).toBe(true);
  g.change(rice);
  g.a.week.laps = 3;
  g.a.done.push("swim");
  g.a.stamina = 3;
  g.change(suzuka);
  expect(g.a.player).toBe(rice);
  expect(availableInvitations(g.a, suzuka).find((x) => x.kind === "picnic")?.day).toBe(7);
  for (let i = 0; i < 5; i++) g.nextDay();
  g = reload(g);
  expect(g.a).toMatchObject({ day: 6, stamina: 100, done: [], ...location(rice) });
  expect(g.a.lives.trainer).toMatchObject({
    place: "office",
    memory: { result: "missed" },
    week: { lessons: 4 },
  });
  expect(g.a.town.books["special-week"]?.events).toContainEqual(
    expect.objectContaining({ kind: "missed", other: "trainer" }),
  );
  g.waitUntil(610);
  expect(g.where(suzuka).place).toBe("park");
  g.change("trainer");
  expect(g.a.bookings).toHaveLength(1);
  g.nextDay();
  g.nextDay();
  expect(g.a).toMatchObject({ day: 8, bookings: [], lastWeek: { lessons: 4 }, week: { lessons: 0 } });
  g.change(rice);
  expect(g.a).toMatchObject({ ...location(rice), lastWeek: { lessons: 0, laps: 3 }, week: { laps: 0 } });
});
function location(id: string) {
  const { place, pos } = homeOf(id);
  return { place, pos };
}

it("assigns a separate bed to each student and traverses every weekday and weekend itinerary on foot", () => {
  expect(new Set(residents.map((id) => JSON.stringify(location(id)))).size).toBe(residents.length);
  for (const day of [1, 2, 3, 6, 7, 14]) {
    for (const id of residents) {
      expect(studentAt(id, 420, day)).toMatchObject(location(id));
      expect(studentAt(id, 1400, day)).toMatchObject(location(id));
      expect(agenda(id, day).length).toBeGreaterThanOrEqual(5);
      let prev = studentAt(id, 420, day);
      for (let t = 420; t <= 1331; t += 0.5) {
        const s = studentAt(id, t, day),
          z = world[s.place];
        if (!free(z, s.pos.x, s.pos.y))
          throw Error(id + " blocked in " + s.place + " at " + t + " day " + day);
        if (s.place !== prev.place && !world[prev.place].exits.some((e) => e.to === s.place))
          throw Error(id + " teleported on day " + day + " at " + t);
        if (!s.moving && z.exits.some((e) => isExit(e, s.pos))) throw Error("standing in an exit");
        prev = s;
      }
    }
    for (const t of gatherings) {
      const poses = residents.map((id) => studentAt(id, t, day));
      expect(new Set(poses.map((s) => JSON.stringify([s.place, s.pos]))).size).toBe(poses.length);
    }
  }
});

it("samples only available neighbours and saves both sides exactly once across time jumps", () => {
  const one = new Campus();
  expect(acceptInvitation(one.a, { kind: "practice", id: suzuka, day: 1 })).toBe(true);
  const many = reload(one);
  one.waitUntil(1380);
  for (const t of gatherings) many.waitUntil(t);
  many.waitUntil(1380);
  const after = reload(many);
  advanceCommunity(after.a);
  expect(after.a.town).toEqual(one.a.town);
  const pairs = new Set<string>();
  expect(one.a.town.news.length).toBeGreaterThan(20);
  for (const e of one.a.town.news) {
    const [x, y] = e.pair;
    expect(pairs.has(x + y)).toBe(false);
    pairs.add(x + y);
    if (e.minute >= 900 && e.minute < 1080) expect(e.pair).not.toContain(suzuka);
    // Compare against the saved destinations, including choices made at lunch and after practice.
    const { walks, life } = one.a.town;
    const a = studentAt(x, e.minute, e.day, walks, life),
      b = studentAt(y, e.minute, e.day, walks, life);
    expect(a.place).toBe(e.place);
    expect(b.place).toBe(e.place);
    expect(dist(a.pos, b.pos)).toBeLessThanOrEqual(8);
    for (const [id, other] of [
      [x, y],
      [y, x],
    ] as const) {
      expect(one.a.town.books[id]?.events).toContainEqual(
        expect.objectContaining({ other, minute: e.minute, kind: "social" }),
      );
    }
  }
});

it("keeps a bounded offline history with durable relationships after a year", { timeout: 30000 }, () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(Error("unexpected request"));
  try {
    const g = new Campus();
    for (const id of walkers) g.change(id);
    g.change("trainer");
    rememberMoment(g.a, "gift", rice);
    for (let i = 0; i < 365; i++) g.nextDay();
    const after = reload(g);
    expect(fetch).not.toHaveBeenCalled();
    expect(greeting(after.a, rice)).toContain("玫瑰");
    expect(sharedHistory(after.a, rice)).toContain("玫瑰");
    expect(sharedHistory(after.a, suzuka)).not.toContain("玫瑰");
    expect(after.a.town.news).toHaveLength(newsLimit);
    expect(after.a.town.books[rice]?.practiceDays).toBe(365);
    for (const id of staffIds) {
      expect(after.a.lives[id]?.place).toBe("office");
      expect(after.a.town.books[id]?.practiceDays ?? 0).toBe(0);
    }
    expect(after.a.town.books[rice]?.events.filter((e) => e.kind === "routine")).toHaveLength(4);
    const data = saveString(after.a);
    expect(data.length).toBeLessThan(500000);
    expect(new Campus(data).a.town).toEqual(after.a.town);
    for (const id of residents) {
      const b = after.a.town.books[id]!;
      expect(b.events.filter((e) => e.kind === "social")).toHaveLength(20);
      expect(Object.values(b.ties).reduce((n, t) => n + t.count, 0)).toBeGreaterThan(20);
    }
  } finally {
    fetch.mockRestore();
  }
});

it("follows the selected character across exits and through midnight without changing the playable save", () => {
  const g = new Campus();
  g.a.stamina = 19;
  const original = { ...g.a.pos };
  g.watch(rice);
  g.speed = 20;
  g.moveTo(g.zone.start);
  g.change(suzuka);
  g.travel("gym");
  g.interact(g.zone.sites[0]);
  g.use("carrot");
  g.tick(0.1, 1, 1, true);
  expect(g.a.minute).toBeCloseTo(483);
  expect(g.page).toBeNull();
  const seen = new Set<string>();
  for (let i = 0; i < 1150; i++) {
    g.tick(0.025);
    seen.add(g.zone.id);
    expect(g.focus?.id).toBe(rice);
    expect(g.zone.id).toBe(g.where(rice).place);
  }
  expect(seen.size).toBeGreaterThan(4);
  g.watch(null);
  expect(g.zone.id).toBe("goddess_plaza");
  expect(g.a).toMatchObject({ player: "trainer", stamina: 19, pos: original, bag: { carrot: 3 } });
  expect(reload(g).a.pos).toEqual(original);
  g.watch(suzuka);
  g.waitUntil(1438);
  g.watchNext();
  expect(g.a).toMatchObject({ day: 2, place: "office", minute: 420 });
  expect(g.focus?.id).toBe(suzuka);
  g.watch(null);
  expect(g.zone.id).toBe("office");
});

it("keeps the shopping companion in view inside the bakery", () => {
  const g = new Campus();
  expect(acceptInvitation(g.a, { kind: "shopping", id: rice, day: 1 })).toBe(true);
  g.waitUntil(970);
  g.a.bookings[0]!.together = true;
  g.a.place = "bakery_shop";
  g.a.pos = { ...world.bakery_shop.start };
  g.watch(rice);
  expect(g.zone.id).toBe("bakery_shop");
  expect(g.focus?.id).toBe(rice);
  g.watchNext();
  expect(g.focus?.id).toBe(rice);
});

it("turns friendships into tomorrow's walks, reroutes guests on foot and replays the saved plans", () => {
  const g = new Campus();
  for (let day = 2; day <= 15; day++) {
    g.nextDay();
    const walks = g.a.town.walks;
    expect(walks).toHaveLength(3);
    expect(new Set(walks.flat()).size).toBe(6);
    const other = reload(g);
    expect(other.a.town.walks).toEqual(walks);
    for (const [host, guest] of walks) {
      expect(g.a.town.books[host]!.ties[guest]!.affinity).toBeGreaterThan(0);
      const hostPlace = studentAt(host, 1180, day).place;
      expect(studentAt(guest, 1180, day).place).not.toBe(hostPlace);
      for (let t = 1080; t < 1331; t += 0.25) {
        const { pos, place } = studentAt(guest, t, day, walks);
        if (!free(world[place], pos.x, pos.y)) throw Error(guest + " blocked in " + place);
      }
    }
    g.waitUntil(1180);
    other.waitUntil(1180);
    expect(other.a.town.news).toEqual(g.a.town.news);
    for (const [host, guest] of walks) {
      expect(g.where(guest).place).toBe(g.where(host).place);
      expect(dist(g.where(guest).pos, g.where(host).pos)).toBeLessThanOrEqual(8);
      expect(
        g.a.town.news.some(
          (m) => m.minute === 1180 && m.day === day && m.pair.includes(host) && m.pair.includes(guest),
        ),
      ).toBe(true);
    }
  }
});

it("never auto-spends a playable student's time or grants them offline training credit", () => {
  const g = new Campus();
  g.change(rice);
  g.waitUntil(1200);
  expect(g.a.town.books[rice]?.practiceDays ?? 0).toBe(0);
  expect(g.a.town.news.every((e) => !e.pair.includes(rice) || e.minute === 480)).toBe(true);
  g.watch(rice);
  g.nextDay();
  g.waitUntil(1200);
  expect(g.a.town.books[rice]?.practiceDays).toBe(1);
  expect(g.a.coins).toBe(300);
  expect(g.a.fitness).toBe(0);
});

it("shows an accepted invitation in the actual itinerary and makes it the next stop", () => {
  const g = new Campus();
  expect(acceptInvitation(g.a, { kind: "shopping", id: rice, day: 1 })).toBe(true);
  const slots = g.today(rice);
  expect(slots.find((s) => s.at === 960)).toMatchObject({ place: "shopping_street", leave: 1199 });
  expect(slots.filter((s) => s.at <= 975 && s.leave >= 975)).toHaveLength(1);
  g.change("special-week");
  g.watch(rice);
  g.waitUntil(940);
  g.watchNext();
  expect(g.a.minute).toBe(960);
  expect(g.zone.id).toBe("shopping_street");
  expect(g.focus?.id).toBe(rice);
});

it("forgets an evicted excerpt on both sides even when only one diary reaches its limit", () => {
  const g = new Campus();
  rememberMoment(g.a, "pin", rice, "private");
  for (let i = 0; i < 8; i++) rememberMoment(g.a, "pin", suzuka, "diary-" + i);
  expect(sharedHistory(g.a, rice)).not.toContain("private");
  expect(JSON.stringify(reload(g).a)).not.toContain("private");
  expect(sharedHistory(g.a, suzuka)).toContain("diary-7");
  expect(sharedHistory(g.a, suzuka)).not.toContain("diary-5");
});

it("isolates one malformed diary and retains the other participants and public meetings", () => {
  const g = new Campus();
  g.waitUntil(1210);
  const raw = JSON.stringify(g.a);
  const data = JSON.parse(raw);
  data.town.books[rice].events = [null];
  const after = new Campus(JSON.stringify(data));
  expect(after.a.town.books[rice]).toBeUndefined();
  expect(after.a.town.books[suzuka]).toEqual(g.a.town.books[suzuka]);
  expect(after.a.town.news).toEqual(g.a.town.news);
});

it("retains private notes and other students' lives when one compact diary is damaged", () => {
  const g = new Campus();
  g.waitUntil(1210);
  rememberMoment(g.a, "pin", suzuka, "明天，跑道见！");
  const raw = saveString(g.a);
  expect(new Campus(raw).a.town).toEqual(g.a.town);
  const data = JSON.parse(raw);
  const { words, diaries } = data.town.archiveV1;
  diaries.find(([key]: [number]) => words[key] === rice)[3] = [null];
  const after = new Campus(JSON.stringify(data));
  expect(after.a.town.books[rice]).toBeUndefined();
  expect(after.a.town.books[suzuka]).toEqual(g.a.town.books[suzuka]);
  expect(after.a.town.news).toEqual(g.a.town.news);
});
