import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { companyIntent, freeUntil } from "../src/game/company";
import { activities, acceptInvitation, busyStudents } from "../src/game/invitations";
import { groupActivities, groupActivity, groupBlock, groupDetails } from "../src/game/group";
import { free, isExit } from "../src/game/navigation";
import { dist, point, world } from "../src/game/world";
import { studentAt } from "../src/game/schedule";
import { roster } from "../src/game/life";
import { go, choose, talk, walk, reload } from "./helpers";

const id = "silence-suzuka";
function party(size = 1) {
  const g = new Campus();
  g.speed = 0;
  go(g, "main_lobby");
  talk(g, id);
  choose(g, "邀请同行");
  expect(g.a.companions).toHaveLength(0);
  choose(g, "一起出发");
  expect(g.companion(id)).toBeTruthy();
  for (const other of Object.keys(roster)) {
    if (g.a.companions.length >= size) break;
    if (other === id || other === "trainer" || freeUntil(g.a, other) <= g.a.minute) continue;
    go(g, g.where(other).place);
    talk(g, other);
    choose(g, "邀请同行");
    choose(g, "一起出发");
  }
  expect(g.a.companions).toHaveLength(size);
  return g;
}
it("follows three companions around corners, through gates and stairs, including on a paused clock", () => {
  const g = party(3);
  const ids = g.a.companions.map((m) => m.id);
  let running = 0,
    doors = 0;
  for (const place of ["miho_203", "classroom", "office", "ritto_101", "library"] as const) {
    g.travel(place);
    let n = 0;
    while (g.steps.length && ++n < 4500) {
      const area = g.a.place;
      const before = g.a.companions.map((m) => point(m.x, m.y));
      g.tick(0.045);
      const crossed = area !== g.a.place;
      if (crossed) doors++;
      for (const [i, m] of g.a.companions.entries()) {
        if (!free(g.zone, m.x, m.y) || g.zone.exits.some((e) => isExit(e, m)))
          throw Error("invalid position " + g.a.place + " " + JSON.stringify(m));
        if (!crossed && dist(m, before[i]!) > 0.5) throw Error("walker teleported");
        if (crossed && [g.a.pos, ...g.a.companions.slice(0, i)].some((p) => dist(m, p) < 1))
          throw Error("crowded spawn");
        const w = g.walkers.filter((w) => w.id === m.id);
        if (w.length !== 1 || dist(w[0]!, m) > 0.001) throw Error("duplicate or missing walker");
        if (m.moving) running++;
      }
    }
    expect(g.a.place).toBe(place);
    for (let i = 0; i < 80; i++) g.tick(0.04);
    expect(g.a.companions.map((c) => c.id)).toEqual(ids);
    for (const m of g.a.companions) expect(dist(m, g.a.pos)).toBeLessThan(9);
  }
  expect(doors).toBeGreaterThan(15);
  expect(running).toBeGreaterThan(500);
  expect(g.a.minute).toBe(480);
});
it("can stop for a conversation, save, resume walking and dismiss one member at a time", () => {
  const g = party(2);
  go(g, "library");
  talk(g);
  expect(g.page).toBeTruthy();
  g.open(null);
  const copy = reload(g);
  expect(copy.a.companions.map((c) => c.id)).toEqual(g.a.companions.map((c) => c.id));
  go(copy, "goddess_plaza");
  expect(copy.where(id).place).toBe("goddess_plaza");
  expect(copy.leave(id)).toBe(true);
  expect(copy.a.companions).toHaveLength(1);
  expect(copy.where(id).place).toBe(studentAt(id, copy.a.minute).place);
  expect(copy.walkers.some((w) => w.id === id)).toBe(false);
  copy.leave();
  expect(reload(copy).a.companions).toHaveLength(0);
});
it("rejects invalid actors, corrupted saves, remote offers and extra members without resetting the player", () => {
  const g = party(3);
  const a = g.a,
    m = a.companions[0]!;
  expect(g.join("trainer")).toBe(false);
  expect(g.join(id)).toBe(false);
  expect(g.join("unknown")).toBe(false);
  const next = Object.keys(roster).find((other) => other !== "trainer" && !g.companion(other))!;
  go(g, g.where(next).place);
  talk(g, next);
  expect(g.join(next)).toBe(false);
  a.coins = 437;
  const changed = new Campus(
    JSON.stringify({
      ...a,
      companions: [
        null,
        { ...m, id: "trainer" },
        { ...m, x: -1 },
        { ...m, distance: 8 },
        { ...m, until: 9999 },
        m,
      ],
    }),
  );
  expect(changed.a.coins).toBe(437);
  expect(changed.a.companions).toHaveLength(1);
  expect(changed.companion(id)?.until).toBe(900);
  changed.leave();
  go(changed, "dormitory");
  expect(changed.join(id)).toBe(false);
});
it("honors accepted appointments and scheduled classes when time jumps and during normal movement", () => {
  const g = party(2),
    other = g.a.companions[1]!;
  expect(other.until).toBe(585);
  expect(busyStudents(g.a, 550).has(other.id)).toBe(true);
  expect(busyStudents(g.a, 610).has(other.id)).toBe(false);
  g.waitUntil(585);
  expect(g.companion(other.id)).toBeUndefined();
  expect(g.companion(id)).toBeDefined();
  expect(acceptInvitation(g.a, { id, kind: "meal", day: 1 })).toBe(true);
  g.save();
  expect(g.companion(id)?.until).toBe(720);
  g.waitUntil(719);
  g.speed = 1;
  g.tick(1);
  expect(g.a.companions).toHaveLength(0);
  expect(g.where(id).place).toBe("cafeteria");
  go(g, "cafeteria");
  talk(g);
  expect(g.join(id)).toBe(false);
});
it("preserves a deadline when fast-forwarding past an entire class and releases the remaining team before practice", () => {
  const g = party(2);
  g.waitUntil(712);
  expect(g.a.companions.map((c) => c.id)).toEqual([id]);
  g.waitUntil(1130);
  expect(g.a.companions).toEqual([]);
});
it("does not leak a party into spectator mode, a parked profile or the next day", () => {
  for (const mode of ["watch", "change", "sleep"]) {
    const g = party();
    if (mode === "watch") g.watch(id);
    if (mode === "change") g.change("rice-shower");
    if (mode === "sleep") g.nextDay();
    expect(g.a.companions).toHaveLength(0);
    for (const slot of Object.values(g.a.lives)) expect(slot).not.toHaveProperty("companions");
    expect(g.join("trainer")).toBe(false);
  }
});
it("blocks arrival effects without consent and settles a shared meal exactly once for the whole group", () => {
  const g = party(2),
    a = g.a;
  const coins = a.coins,
    minute = a.minute,
    group = a.companions.map((c) => c.id),
    bonds = group.map((id) => a.hearts[id] ?? 0);
  g.leadGroup("meal");
  walk(g);
  for (let i = 0; i < 90 && !g.page; i++) g.tick(0.04);
  expect(a.coins).toBe(coins);
  expect(a.place).toBe("cafeteria");
  choose(g, "再逛逛");
  expect(a.minute).toBe(minute);
  g.leadGroup("meal");
  walk(g);
  for (let i = 0; i < 90 && !g.page; i++) g.tick(0.04);
  choose(g, "一起用餐");
  expect(a.minute).toBe(minute + 25);
  expect(a.coins).toBe(coins - 105);
  for (const [i, id] of group.entries()) {
    expect(a.hearts[id]).toBe(bonds[i]! + 4);
    expect(bonds[i]).toBe(5); // the greeting when joining the group
    expect(a.lives[id]!.hearts.trainer).toBe(9);
    expect(reload(g).a.town.books[id]?.events.at(-1)).toMatchObject({
      other: "trainer",
      kind: "activity",
      note: expect.stringContaining("食堂"),
    });
  }
  expect(groupActivity(a, "meal")).toContain("已经");
  expect(a.coins).toBe(coins - 105);
});
it.each(groupActivities)("takes a group to %s and checks the actual facility and duration", (kind) => {
  const g = party(),
    a = g.a;
  const slot = activities[kind];
  expect(free(world[slot.place], slot.pos.x, slot.pos.y)).toBe(true);
  g.leadGroup(kind);
  walk(g);
  for (let i = 0; i < 100 && !g.page; i++) g.tick(0.05);
  expect(a.place).toBe(slot.place);
  const { scene } = groupDetails(a, kind);
  const atVenue = a.stamina;
  choose(g, scene.action);
  expect(a.minute).toBe(480 + scene.minutes);
  if (kind === "strength" || kind === "swim") {
    expect(a.stamina).toBe(atVenue);
    expect(a.lives[id]!.stamina).toBe(100 + scene.energy!);
    expect(a.fitness).toBe(0);
    expect(a.lives[id]!.fitness).toBe(2);
  }
});
it("checks budgets, available time, cancellation and clear spoken requests", () => {
  const g = party(),
    a = g.a;
  a.coins = 12;
  expect(groupBlock(a, "meal")).toContain("金");
  g.leadGroup("study");
  g.cancel();
  go(g, "library");
  expect(g.page).toBeNull();
  g.waitUntil(895);
  expect(groupBlock(a, "study")).toContain("来不及");
  expect(companyIntent("铃鹿，跟我走，我带你去一个地方。")).toBe("follow");
  expect(companyIntent("不用跟我走啦")).toBe("stop");
  expect(companyIntent("明天跟我去食堂吧")).toBeUndefined();
  expect(companyIntent("三点跟我去食堂吧")).toBeUndefined();
});
