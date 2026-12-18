import { expect, it } from "vitest";
import { confirmedFacts, stageSnapshot } from "../src/agent/stage";
import { lines, rememberMoment } from "../src/game/community";
import {
  addressOf,
  hallIds,
  hallOf,
  isRoom,
  nameplate,
  occupants,
  roomIds,
  roommateOf,
  roomsOn,
} from "../src/game/dorms";
import { fresh, roster } from "../src/game/life";
import { free, route } from "../src/game/navigation";
import { homeOf, residents } from "../src/game/residents";
import { Campus } from "../src/game/simulation";
import { regions, world } from "../src/game/world";
import { choose, go, reload, visit, walk } from "./helpers";

it("places exactly one door for each twin room on the correct floor", () => {
  expect(regions).toHaveLength(24);
  expect(hallIds).toHaveLength(4);
  expect(roomIds).toHaveLength(23);
  expect(roomIds.flatMap(occupants).sort()).toEqual([...residents].sort());
  expect(roomIds.filter((id) => occupants(id).length === 2)).toHaveLength(residents.length - roomIds.length);
  for (const hall of hallIds) {
    const z = world[hall];
    const doors = z.exits.filter((e) => isRoom(e.to));
    expect(doors.map((e) => e.to)).toEqual(roomsOn(hall));
    expect(z.sites.some((s) => s.event === "sleep")).toBe(false);
    for (const door of doors) {
      expect(z.props).toContainEqual(expect.objectContaining({ kind: "roomDoor", x: door.x, y: door.y - 1 }));
      const room = world[door.to];
      expect(room.exits.map((e) => e.to)).toEqual([hall]);
      for (const event of ["sleep", "journal", "rest"]) {
        expect(room.sites.filter((s) => s.event === event)).toHaveLength(2);
      }
      for (const item of room.sites) expect(free(room, item.prop!.x, item.prop!.y)).toBe(false);
    }
  }
  expect(route("ritto_101", "miho_202").map((e) => e.to)).toEqual([
    "ritto_1f",
    "dormitory",
    "miho_1f",
    "miho_2f",
    "miho_202",
  ]);
});

it("wakes every student beside her own bed and only spawns her assigned roommate", () => {
  for (const id of residents) {
    const g = new Campus();
    g.change(id);
    g.nextDay();
    const loaded = reload(g);
    const { place, side } = addressOf(id);
    const home = homeOf(id);
    expect(loaded.a).toMatchObject({ player: id, place, pos: home.pos, minute: 420 });
    expect(nameplate(place)).toContain(roster[id]);
    const bed = world[place].sites.filter((s) => s.event === "sleep")[side];
    expect(loaded.near(), id).toBe(bed);
    expect(bed?.label).toContain(roster[id]);
    const mate = roommateOf(id);
    expect(loaded.walkers.map((w) => w.id)).toEqual(mate ? [mate] : []);
    if (mate) {
      expect(roommateOf(mate)).toBe(id);
      expect(homeOf(mate).pos).not.toEqual(home.pos);
    }
    loaded.interact();
    choose(loaded, "休息过夜");
    expect(loaded.a).toMatchObject({ day: 3, place, pos: home.pos });
  }
});

it("takes visitors and roommates to their own beds, never sleeping in the other bed", () => {
  const g = new Campus();
  g.change("silence-suzuka");
  visit(g, "ritto_101", "sleep");
  expect(choose(g, "回自己的床")).toContain("特别周");
  walk(g);
  expect(g.a.pos).toEqual(homeOf("silence-suzuka").pos);
  expect(g.a.day).toBe(1);
  g.interact();
  choose(g, "休息过夜");
  go(g, "miho_202");
  const spare = g.zone.sites.find((s) => s.prop?.kind === "bedRight")!;
  g.moveTo(spare, spare);
  walk(g);
  expect(choose(g, "回自己的床")).toContain("暂时空着");
  walk(g);
  expect(g.a).toMatchObject({ day: 2, place: "ritto_101", pos: homeOf("silence-suzuka").pos });
  visit(g, "ritto_101", "fridge");
  expect(g.page).toBe("bag");
  g.open(null);
  g.change("trainer");
  visit(g, "miho_101", "sleep");
  choose(g, "回办公室");
  walk(g);
  expect(g.a).toMatchObject({ day: 2, place: "office", pos: homeOf("trainer").pos });
});

it("migrates the two old halls in active and parked profiles, memories and visited areas", () => {
  const original = fresh("satono-diamond");
  original.day = 11;
  original.minute = 460;
  rememberMoment(original, "gift", "kitasan-black");
  const legacy = JSON.parse(JSON.stringify(original));
  legacy.town.books["satono-diamond"].events[0].place = "bedroom";
  legacy.town.books["kitasan-black"].events[0].place = "bedroom";
  legacy.lives.trainer = { ...fresh(), place: "miho", visited: ["miho"], coins: 202 };
  legacy.lives["rice-shower"] = { ...fresh("rice-shower"), place: "miho", visited: ["miho"], coins: 711 };
  const g = new Campus(
    JSON.stringify({
      ...legacy,
      place: "bedroom",
      pos: { x: 11, y: 27 },
      coins: 330,
      stamina: 87,
      visited: ["miho", "bedroom", "main_lobby"],
    }),
  );
  expect(g.a).toMatchObject({
    day: 11,
    minute: 460,
    coins: 330,
    stamina: 87,
    player: "satono-diamond",
    place: "ritto_103",
    pos: { x: 22, y: 20 },
  });
  expect(g.a.visited).toEqual(["miho_1f", "ritto_1f", "main_lobby", "ritto_103"]);
  expect(g.a.town.books["satono-diamond"]?.events[0]).toMatchObject({ kind: "gift", place: "ritto_1f" });
  expect(g.a.town.books["kitasan-black"]?.events[0]).toMatchObject({ kind: "gift", place: "ritto_1f" });
  g.change("trainer");
  expect(g.a).toMatchObject({ place: "miho_1f", pos: world.miho_1f.start, coins: 202 });
  g.change("rice-shower");
  expect(reload(g).a).toMatchObject({
    place: "miho_101",
    pos: homeOf("rice-shower").pos,
    coins: 711,
    day: 11,
  });
});

it("can follow a second-floor resident home without moving the trainer", () => {
  const g = new Campus();
  const id = "loves-only-you";
  const start = g.a.place;
  g.watch(id);
  const seen = new Set<string>();
  for (let minute = 1240; minute <= 1330; minute++) {
    g.waitUntil(minute);
    seen.add(g.zone.id);
  }
  expect([...seen].slice(-4)).toEqual(["dormitory", "miho_1f", "miho_2f", "miho_202"]);
  expect(g.focus).toMatchObject(homeOf(id).pos);
  expect(g.walkers.map((w) => w.id)).toEqual([id]);
  g.watch(null);
  expect(g.zone.id).toBe(start);
});

it("keeps bedtime chats local to each occupied pair, including the room details in Stage", () => {
  const g = new Campus();
  g.waitUntil(1340);
  const meetings = g.a.town.news.filter((m) => m.minute === 1340);
  expect(meetings.length).toBeGreaterThan(0);
  for (const m of meetings) {
    const room = addressOf(m.pair[0]).place;
    expect(m.place).toBe(room);
    expect(m.pair[1]).toBe(roommateOf(m.pair[0]));
    expect(lines(m)[0]).toContain("睡前");
  }
  const saved = reload(g);
  expect(saved.a.town.news).toEqual(g.a.town.news);
  saved.change("special-week");
  const id = "silence-suzuka";
  const snap = stageSnapshot(saved, id);
  expect(snap.scene_id).toBe("ritto_101");
  expect(snap.portals.map((p) => p.target_scene_id)).toEqual([hallOf("ritto_101")]);
  expect(snap.actors.map((x) => x.actor_id)).toEqual(["special-week", id]);
  expect(confirmedFacts(saved, id)).toContain("栗东寮 101 室 · 右床，室友是特别周");
  expect(() => stageSnapshot(saved, "tokai-teio")).toThrow();
});
