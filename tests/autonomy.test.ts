import { expect, it } from "vitest";
import { confirmedFacts } from "../src/agent/stage";
import { choosePastime, favorite, freeTime, openInvite } from "../src/game/autonomy";
import { advanceCommunity, lines, rememberMoment } from "../src/game/community";
import { finishDate } from "../src/game/dates";
import { acceptInvitation, slotFor } from "../src/game/invitations";
import { fresh } from "../src/game/life";
import { free, isExit } from "../src/game/navigation";
import { makeLife, pastimes, periods, periodsOfDay, type Pastime } from "../src/game/pastimes";
import { residents } from "../src/game/residents";
import { agenda, studentAt } from "../src/game/schedule";
import { Campus } from "../src/game/simulation";
import { dist, world } from "../src/game/world";
import { choose, go, reload, talk, walk } from "./helpers";

const suzuka = "silence-suzuka",
  rice = "rice-shower";
const leisure = (g: Campus, id: string) =>
  g.a.town.books[id]?.events.filter((e) => e.kind === "leisure") ?? [];

it("prefers recovery, food and a change of scene over hobbies, then varies recent choices", () => {
  const a = fresh(),
    n = a.town.life.needs[suzuka]!;
  const choice = () => choosePastime(a, suzuka, "noon");
  expect(Object.keys(a.town.life.needs)).toEqual(residents);
  for (const id of residents) expect(pastimes[favorite(id)]).toBeDefined();
  Object.assign(n, { energy: 6, fullness: 15, mood: 30 });
  expect(choice()).toEqual({ kind: "rest", reason: "tired" });
  n.energy = 77;
  expect(choice()).toEqual({ kind: "meal", reason: "hungry" });
  n.fullness = 97;
  expect(choice()).toMatchObject({ reason: "comfort" });
  n.mood = 84;
  expect(choice()).toEqual({ kind: "river", reason: "interest" });
  rememberMoment(a, "greeting", suzuka);
  Object.assign(n, { energy: 77, fullness: 97, mood: 84 });
  a.town.books[suzuka]!.events.push({
    day: 1,
    minute: 610,
    place: "riverbank",
    kind: "leisure",
    pastime: "river",
  });
  expect(choice().kind).not.toBe("river");
  expect(choice().reason).toBe("change");
});
it("carries energy and mood into tomorrow, with per-student bounds and no writes to parked RPG resources", () => {
  const g = new Campus();
  g.change(rice);
  g.a.stamina = 12;
  g.change("trainer");
  const profile = structuredClone(g.a.lives[rice]);
  const life = g.a.town.life;
  life.needs[rice]!.mood = 98;
  rememberMoment(g.a, "gift", rice);
  expect(life.needs[rice]!.mood).toBe(100);
  g.waitUntil(735);
  expect(freeTime(g.a, rice)?.choice).toMatchObject({ kind: "rest", reason: "tired" });
  const before = life.needs[rice]!.energy;
  g.waitUntil(790);
  expect(life.needs[rice]!.energy).toBe(Math.min(100, before + 42));
  expect(g.a.town.news.filter((m) => m.minute === 755 && m.pair.includes(rice))).toHaveLength(0);
  g.waitUntil(1390);
  expect(g.a.lives[rice]).toEqual(profile);
  const tomorrow = makeLife(2, life);
  g.nextDay();
  expect(g.a.town.life).toEqual(tomorrow);
  expect(g.a.town.life).not.toEqual(makeLife(2));
});
it("reaches the saved destinations using walkable tiles, connected exits and distinct seats", () => {
  const a = fresh();
  advanceCommunity(a, 1300);
  const { walks, life } = a.town;
  for (const id of residents) {
    const sample = (t: number) => studentAt(id, t, a.day, walks, life);
    let prev = sample(659);
    for (let minute = 660; minute <= 1330; minute += 0.25) {
      const s = sample(minute);
      if (!free(world[s.place], s.pos.x, s.pos.y)) throw Error(id + " blocked at " + minute);
      if (s.place !== prev.place && !world[prev.place].exits.some((e) => e.to === s.place))
        throw Error(id + " jumped at " + minute);
      prev = s;
    }
    for (const key of periodsOfDay) {
      const choice = life[key][id]!;
      const slot = agenda(id, a.day, walks, life).find((s) => s.period === key)!;
      expect(choice.result).toBe("done");
      expect(sample(periods[key].finish)).toMatchObject({
        moving: false,
        place: pastimes[choice.kind].place,
        pos: slot.pos,
      });
      expect(world[slot.place].exits.some((e) => isExit(e, slot.pos))).toBe(false);
    }
  }
  for (const key of periodsOfDay) {
    const seats = residents.map((id) => studentAt(id, periods[key].meet, a.day, walks, life));
    expect(new Set(seats.map((s) => JSON.stringify([s.place, s.pos]))).size).toBe(residents.length);
  }
  expect(agenda(suzuka, 1).some((s) => s.period)).toBe(false);
});
it("can seat a whole class choosing the same activity without blocking an entrance", () => {
  for (const kind of Object.keys(pastimes) as Pastime[]) {
    const life = makeLife(1);
    for (const id of residents) life.noon[id] = { kind, reason: "interest" };
    const seats = residents.map((id) => studentAt(id, 755, 1, undefined, life));
    const zone = world[pastimes[kind].place];
    expect(new Set(seats.map((s) => JSON.stringify(s.pos))).size, kind).toBe(residents.length);
    expect(
      seats.every((s) => free(zone, s.pos.x, s.pos.y) && !zone.exits.some((e) => isExit(e, s.pos))),
      kind,
    ).toBe(true);
  }
});
it("friends agree in pairs, actually meet and speak about the selected activity", () => {
  const g = new Campus();
  for (let day = 1; day <= 7; day++) {
    for (const key of periodsOfDay) {
      const span = periods[key];
      g.waitUntil(span.decide);
      const plans = g.a.town.life[key];
      const pairs = Object.entries(plans).filter(([, c]) => c.peer);
      expect(pairs.length).toBeGreaterThan(0);
      expect(pairs.length).toBeLessThanOrEqual(8);
      g.waitUntil(span.meet);
      for (const [id, c] of pairs) {
        expect(plans[c.peer!]).toMatchObject({ peer: id, kind: c.kind });
        const first = g.where(id),
          second = g.where(c.peer!);
        expect(first.place).toBe(second.place);
        expect(dist(first.pos, second.pos)).toBeLessThanOrEqual(8);
        const m = g.a.town.news.find((m) => m.day === day && m.minute === span.meet && m.pair.includes(id))!;
        expect(m?.pair).toContain(c.peer);
        expect(m.pastime).toBe(c.kind);
        expect(lines(m).slice(1)).toEqual(pastimes[c.kind].exchange);
      }
    }
    for (const id of g.a.town.walks.flat()) expect(g.a.town.life.evening[id]).toBeUndefined();
    g.nextDay();
  }
  expect(leisure(g, rice)).toHaveLength(6);
});
it("leaves room for bedtime chats and explores varied needs and places over a month", () => {
  const g = new Campus(),
    kinds = new Set<string>(),
    motives = new Set<string>();
  let bedtime = 0;
  for (let day = 1; day <= 31; day++) {
    g.waitUntil(1390);
    const { news, life } = g.a.town;
    if (news.some((m) => m.day === day && m.minute === 1340)) bedtime++;
    for (const key of periodsOfDay)
      for (const [id, c] of Object.entries(life[key])) {
        kinds.add(c.kind);
        motives.add(c.reason);
        if (c.peer)
          expect(
            news.some(
              (m) =>
                m.day === day &&
                m.minute === periods[key].meet &&
                m.pair.includes(id) &&
                m.pair.includes(c.peer!) &&
                m.pastime === c.kind,
            ),
          ).toBe(true);
      }
    g.nextDay();
  }
  expect(bedtime).toBeGreaterThan(0);
  expect(kinds).toEqual(new Set(Object.keys(pastimes)));
  for (const reason of ["comfort", "hungry", "tired", "friend", "practice"])
    expect(motives.has(reason)).toBe(true);
});

it("decides once and gives no credit before arrival and completion, even across reloads or sleep", () => {
  let g = new Campus();
  const fast = new Campus(),
    sleeping = new Campus();
  g.waitUntil(659);
  expect(g.a.town.life.noon).toEqual({});
  g.tick(1);
  expect(g.notice).toContain("V 查看");
  const plan = structuredClone(g.a.town.life.noon);
  g = reload(g);
  g.waitUntil(789);
  expect(g.a.town.life.noon).toEqual(plan);
  expect(leisure(g, rice)).toHaveLength(0);
  g.waitUntil(790);
  expect(leisure(g, rice)).toHaveLength(1);
  g = reload(g);
  g.waitUntil(1390);
  fast.waitUntil(1390);
  expect(g.a.town).toEqual(fast.a.town);
  g.nextDay();
  sleeping.nextDay();
  expect(g.a.town).toEqual(sleeping.a.town);
});
it("stops the spectator at a decision before the new stop and sends no player invitations", () => {
  const g = new Campus();
  g.change(rice);
  g.watch(suzuka);
  g.watchNext();
  expect(g.a.minute).toBe(660);
  expect(openInvite(g.a)).toBeUndefined();
  expect(g.a.town.life.noon[rice]).toBeDefined();
  expect(g.nextStop?.at).toBe(735);
  g.watchNext();
  const plan = freeTime(g.a, suzuka)!;
  expect(g.where(suzuka)).toMatchObject({ place: plan.activity.place, moving: false });
  expect(reload(g).a.town.life.noon[rice]?.result).toBe("missed");
  g.watch(null);
  g.waitUntil(800);
  expect(leisure(g, rice)).toHaveLength(0);
  expect(leisure(g, suzuka)).toHaveLength(1);
});
it("respects player bookings on parked profiles, the playable student and existing companions", () => {
  const g = new Campus();
  expect(acceptInvitation(g.a, { kind: "meal", day: 1, id: rice })).toBe(true);
  g.change("special-week");
  g.speed = 0;
  go(g, "main_lobby");
  talk(g, suzuka);
  g.open(null);
  expect(g.join(suzuka)).toBe(true);
  g.waitUntil(800);
  for (const id of [rice, "special-week", suzuka]) {
    expect(g.a.town.life.noon[id]).toBeUndefined();
    expect(leisure(g, id)).toHaveLength(0);
  }
  expect(g.where(rice).place).toBe("cafeteria");
});
it("a new commitment after planning takes priority even if completed before the free period ends", () => {
  const g = new Campus();
  g.waitUntil(660);
  const { id } = openInvite(g.a)!;
  expect(acceptInvitation(g.a, { kind: "meal", day: 1, id })).toBe(true);
  expect(openInvite(g.a)).toBeUndefined();
  const b = g.a.bookings[0]!,
    slot = slotFor(b);
  g.a.place = slot.place;
  g.a.pos = { ...slot.pos };
  g.waitUntil(740);
  const before = g.a.town.life.needs[id]!.fullness;
  expect(finishDate(g.a, b)).toContain("完成");
  expect(g.a.town.life.needs[id]!.fullness).toBe(Math.min(100, before + pastimes.meal.effect[1]));
  g.waitUntil(810);
  expect(leisure(g, id)).toHaveLength(0);
  expect(g.a.town.life.noon[id]?.result).toBe("missed");
});
it("does not pay an autonomous reward after briefly taking control or inviting the host along", () => {
  for (const action of ["play", "party"]) {
    const g = new Campus();
    g.waitUntil(660);
    const { id } = openInvite(g.a)!;
    g.visitInvitation();
    walk(g);
    g.open(null);
    if (action === "play") {
      g.change(id);
      g.change("trainer");
    } else {
      expect(g.join(id)).toBe(true);
      g.leave();
    }
    g.waitUntil(800);
    expect(leisure(g, id)).toHaveLength(0);
    expect(openInvite(g.a)).toBeUndefined();
  }
});
it("restores valid decisions and needs independently of a corrupt entry or a legacy town", () => {
  const g = new Campus();
  g.waitUntil(700);
  const { life } = g.a.town;
  life.needs[rice]!.mood = 200;
  Object.assign(life.noon[rice]!, { kind: "constructor" });
  const copy = reload(g);
  expect(copy.a.town.life.noon[rice]).toBeUndefined();
  expect(copy.a.town.life.needs[rice]).toEqual(makeLife(1).needs[rice]);
  expect(copy.a.town.life.needs[suzuka]).toEqual(life.needs[suzuka]);
  expect(copy.a.town.life.noon[suzuka]?.kind).toBe(life.noon[suzuka]?.kind);
  for (const c of Object.values(copy.a.town.life.noon)) expect(c.peer).not.toBe(rice);
  const legacy = new Campus(JSON.stringify(g.a, (key, value) => (key === "life" ? undefined : value)));
  expect(legacy.a.minute).toBe(700);
  expect(legacy.a.town.books[suzuka]).toEqual(g.a.town.books[suzuka]);
  legacy.waitUntil(1080);
  expect(openInvite(legacy.a)).toBeDefined();
});
it("addresses one player, does not book a date, and scopes invitation context to the current conversation", () => {
  const g = new Campus();
  g.waitUntil(660);
  const { id } = openInvite(g.a)!;
  expect(Object.values(g.a.town.life.noon).filter((c) => c.invited)).toHaveLength(1);
  expect(confirmedFacts(g, id)).toContain("已邀请玩家");
  const other = residents.find((x) => x !== id)!;
  expect(confirmedFacts(g, other)).not.toContain("已邀请玩家");
  g.change(other);
  expect(openInvite(g.a)).toBeUndefined();
  g.change("trainer");
  expect(g.a.bookings).toEqual([]);
  const declined = openInvite(g.a)!;
  declined.choice.reply = "declined";
  expect(confirmedFacts(g, id)).toContain("婉拒");
  expect(openInvite(reload(g).a)).toBeUndefined();
  expect(g.a.coins).toBe(300);
  g.waitUntil(1080);
  expect(openInvite(g.a)?.id).not.toBe(id);
});
it("travels through doors to a paid invitation, requires an explicit choice and settles once for both", () => {
  const g = new Campus();
  for (const n of Object.values(g.a.town.life.needs)) n.fullness = 8;
  g.waitUntil(660);
  const offer = openInvite(g.a)!;
  expect(offer.slot.place).not.toBe(g.a.place);
  expect(offer.activity.price).toBeGreaterThan(0);
  g.visitInvitation();
  expect(g.a.minute).toBe(735);
  expect(g.a.coins).toBe(300);
  walk(g);
  expect(g.a.place).toBe(offer.slot.place);
  expect(offer.choice.reply).toBeUndefined();
  const { id } = offer,
    coins = g.a.coins,
    affinity = g.a.hearts[id] ?? 0,
    time = g.a.minute;
  choose(g, "应邀");
  expect(g.a.coins).toBe(coins - offer.activity.price);
  expect(g.a.minute).toBeCloseTo(time + 15);
  expect(g.a.hearts[id]).toBe(affinity + 4);
  expect(g.a.lives[id]?.hearts.trainer).toBe(affinity + 4);
  for (const actor of [id, "trainer"])
    expect(g.a.town.books[actor]?.events.at(-1)?.note).toContain(offer.activity.title);
  const saved = reload(g);
  expect(openInvite(saved.a)).toBeUndefined();
  expect(confirmedFacts(saved, id)).toContain("刚来一起参加");
  saved.visitInvitation();
  expect(saved.a.coins).toBe(coins - offer.activity.price);
});
it("shares an invited meal as a student without billing the host or feeding her twice", () => {
  const g = new Campus();
  g.change(rice);
  for (const n of Object.values(g.a.town.life.needs)) n.fullness = 8;
  g.waitUntil(660);
  const { id, activity } = openInvite(g.a)!;
  const host = g.a.town.life.needs[id]!,
    guest = g.a.town.life.needs[rice]!;
  const before = host.fullness,
    coins = g.a.lives[id]?.coins ?? 300;
  g.visitInvitation();
  walk(g);
  choose(g, "应邀");
  expect(guest.fullness).toBe(8 + activity.effect[1]);
  g.waitUntil(800);
  expect(host.fullness).toBe(before + activity.effect[1]);
  expect(g.a.lives[id]?.coins).toBe(coins);
  expect(leisure(g, id)).toHaveLength(1);
  expect(leisure(g, rice)).toHaveLength(0);
});

it("never charges for a failed, late or ignored invitation", () => {
  const g = new Campus();
  for (const n of Object.values(g.a.town.life.needs)) n.fullness = 8;
  g.waitUntil(660);
  const offer = openInvite(g.a)!;
  g.visitInvitation();
  walk(g);
  g.a.coins = 0;
  const time = g.a.minute;
  choose(g, "应邀");
  expect(g.a.minute).toBe(time);
  expect(openInvite(g.a)?.id).toBe(offer.id);
  g.waitUntil(offer.slot.leave - 14);
  expect(openInvite(g.a)).toBeUndefined();
  g.visitInvitation();
  expect(g.a.coins).toBe(0);
  expect(offer.choice.reply).toBeUndefined();
  expect(g.a.bookings).toHaveLength(0);
});
