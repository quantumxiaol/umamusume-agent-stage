import { rank } from "./trainer";
import { clock } from "./calendar";
import { roommateOf } from "./dorms";
import { appointments, slotFor } from "./invitations";
import type { Progress } from "./life";
import {
  adjust,
  motives,
  pastimes,
  periods,
  periodsOfDay,
  visitMinutes,
  type Choice,
  type Choices,
  type Pastime,
  type Period,
} from "./pastimes";
import { favorite, interests, residents } from "./residents";
import { agenda, studentAt } from "./schedule";
import students from "./students.json";
import { names, type Place } from "./world";

const people: Record<string, string> = students;
export { favorite };

function occupied(a: Progress, id: string, start: number, end: number) {
  if (a.companions.some((c) => c.id === id && c.joined < end && c.until > start)) return true;
  for (const p of [a, ...Object.values(a.lives)]) {
    if (p.outing && (p.player === id || p.outing === id)) return true;
    for (const date of appointments(p, a.day)) {
      if (date.day !== a.day || (date.id !== id && p.player !== id)) continue;
      const slot = slotFor(date);
      if (slot.start < end && slot.end > start) return true;
    }
  }
  return false;
}

export function choosePastime(a: Progress, id: string, period: Period): Choice {
  const n = a.town.life.needs[id]!;
  const like = favorite(id);
  const profile = id === a.player ? a : a.lives[id];
  if (
    n.energy <= 30 ||
    ((profile?.stamina ?? 100) < 25 && (period === "noon" || a.town.life.noon[id]?.kind !== "rest"))
  )
    return { kind: "rest", reason: "tired" };
  if (n.fullness < 36)
    return {
      kind: like === "bread" || (like !== "meal" && n.fullness > 26) ? "bread" : "meal",
      reason: "hungry",
    };
  if (n.mood < 63) return { kind: like === "flowers" || like === "river" ? like : "park", reason: "comfort" };
  const index = residents.indexOf(id);
  if (period === "evening" && (a.day + index) % 3 === 0) {
    const training = interests[id as keyof typeof interests][1];
    return { kind: training === "library" || training === "pool" ? "study" : "tactics", reason: "practice" };
  }
  const latest = a.town.books[id]?.events.findLast((e) => e.kind === "leisure");
  if (latest?.pastime === like) {
    const alternatives: Pastime[] = ["study", "shrine", "river", "fountain", "flowers", "tactics", "park"];
    const others = alternatives.filter((other) => other !== like);
    return { kind: others[(index + a.day) % others.length]!, reason: "change" };
  }
  return { kind: like, reason: "interest" };
}

function canShare(c: Choice, kind: Pastime) {
  if (c.kind === "rest" || kind === "rest") return false;
  if (c.reason === "hungry") return kind === "meal" || kind === "bread";
  if (c.reason === "comfort") return pastimes[kind].effect[2] >= 14;
  return true;
}

// Soft limits on the whole venue, including friends already there. Exhausting
// all food options must never turn a meal into an unrelated activity.
const capacity: Partial<Record<Place, number>> = {
  bakery_shop: 16, cafeteria: 26, main_lobby: 22, goddess_plaza: 28,
  library: 20, clubroom: 18, park: 22, shrine: 18, riverbank: 24, shopping_street: 18,
};
const alternatives: Partial<Record<Pastime, Pastime[]>> = {
  bread: ["sandwich", "bento", "meal"],
  meal: ["bento", "sandwich", "bread"],
  study: ["tactics"], tactics: ["study"],
  park: ["river", "flowers", "shrine"], river: ["park", "fountain"],
  fountain: ["park", "river"], flowers: ["park", "shrine"], shrine: ["river", "fountain"],
};
function distribute(a: Progress, period: Period, choices: Choices) {
  const load = new Map<Place, number>();
  const reserve = (place: Place, n: number) => load.set(place, (load.get(place) ?? 0) + n);
  const at = periods[period].arrive;
  for (const id of residents) {
    if (choices[id] || id === a.player) continue;
    const stop = agenda(id, a.day, a.town.walks).find((s) => s.at <= at && s.leave >= at);
    if (stop) reserve(stop.place, 1);
  }
  if (period === "noon") reserve("cafeteria", 2);
  const ids = Object.keys(choices);
  const offset = (a.day * 37 + at) % Math.max(ids.length, 1);
  const priority = (id: string) => choices[id]!.invited ? 0 : choices[id]!.peer ? 1 : 2;
  const order = ids.slice(offset).concat(ids.slice(0, offset)).sort((x,y) => priority(x) - priority(y));
  const seated = new Set<string>();
  for (const id of order) {
    if (seated.has(id)) continue;
    const { kind, peer } = choices[id]!;
    const group = peer ? [id, peer] : [id];
    const fill = (option: Pastime) => {
      const place = pastimes[option].place;
      return ((load.get(place) ?? 0) + group.length) / (capacity[place] ?? Infinity);
    };
    const options = [kind, ...(alternatives[kind] ?? [])];
    const selected = options.find((k) => fill(k) <= 1) ??
      options.reduce((best, k) => fill(k) < fill(best) ? k : best);
    reserve(pastimes[selected].place, group.length);
    for (const member of group) {
      const c = choices[member]!;
      if (kind !== selected && c.reason !== "friend" && c.reason !== "invited") c.reason = "quieter";
      c.kind = selected;
      seated.add(member);
    }
  }
}

// Make the decision once. Friends can accept an invitation if it still
// satisfies their own needs. A prior agreement always wins.
export function decideFreeTime(a: Progress, period: Period, watching: boolean, busy: Set<string>) {
  const { arrive, finish } = periods[period];
  const choices: Choices = {};
  const walks = a.town.walks;
  for (const id of residents) {
    if (busy.has(id) || occupied(a, id, arrive, finish + 1)) continue;
    if (period === "evening" && walks.some((pair) => pair.includes(id))) continue;
    choices[id] = choosePastime(a, id, period);
  }
  const candidates: { host: string; guest: string; score: number }[] = [];
  for (const [i, host] of residents.entries()) {
    const plan = choices[host];
    if (!plan) continue;
    const ties = a.town.books[host]?.ties;
    const mate = roommateOf(host);
    for (const [j, guest] of residents.entries()) {
      const other = choices[guest],
        tie = ties?.[guest];
      if (
        !other ||
        guest === host ||
        tie?.last === a.day ||
        // Until they have a shared memory, join only for a common plan.
        // This also leaves roommates with different interests a chance to catch up at bedtime.
        (!tie && (other.kind !== plan.kind || (guest !== mate && favorite(host) !== favorite(guest)))) ||
        !canShare(other, plan.kind)
      )
        continue;
      if (walks.some((pair) => pair.includes(host) && pair.includes(guest))) continue;
      const score =
        Math.min(15, tie?.affinity ?? 0) +
        (guest === mate ? 5 : 0) +
        (other.kind === plan.kind ? 8 : 0) +
        ((i * 5 + j * 11 + a.day * (i + 1)) % 13);
      candidates.push({ host, guest, score });
    }
  }
  const used = new Set<string>();
  for (const { host, guest } of candidates.sort((x, y) => y.score - x.score)) {
    if (used.has(host) || used.has(guest)) continue;
    const first = choices[host]!,
      second = choices[guest]!;
    first.peer = guest;
    second.peer = host;
    second.kind = first.kind;
    if (first.reason === "interest" || first.reason === "change") first.reason = "friend";
    if (second.reason !== "hungry" && second.reason !== "comfort") second.reason = "invited";
    used.add(host).add(guest);
    if (used.size >= 8) break;
  }
  // One optional, drop-in invitation. It never reserves a player's calendar.
  if (!watching && !occupied(a, a.player, arrive, finish + 1)) {
    const tier = rank(a);
    const score = (id: string) =>
      tier * Math.min(3, a.partners[id] ?? 0) +
      (id === a.team.lead ? 200 : 0) +
      (a.hearts[id] ?? 0) +
      (a.town.books[id]?.ties[a.player]?.affinity ?? 0) +
      ((residents.indexOf(id) * 17 + 7 * a.day) % 13);
    const host = Object.keys(choices)
      .filter(
        (id) =>
          !choices[id]!.peer &&
          choices[id]!.kind !== "rest" &&
          (period === "noon" || a.town.life.noon[id]?.invited !== a.player),
      )
      .sort((x, y) => score(y) - score(x))[0];
    if (host) choices[host]!.invited = a.player;
  }
  distribute(a, period, choices);
  a.town.life[period] = choices;
}

export function currentPeriod(minute: number): Period | undefined {
  return periodsOfDay.findLast((k) => minute >= periods[k].decide);
}

// Taking control, joining a group or completing a date interrupts the plan.
// Keep the route stable for the other residents, but never award a missed activity.
export function interruptFreeTime(a: Progress, id: string, from = a.minute, until = 1440) {
  for (const key of periodsOfDay) {
    const c = a.town.life[key][id],
      span = periods[key];
    if (c && !c.result && from <= span.finish && until > span.arrive) c.result = "missed";
  }
}

export function freeTime(a: Progress, id: string) {
  const period = currentPeriod(a.minute);
  if (!period || a.town.life.day !== a.day) return;
  const c = a.town.life[period][id];
  if (!c || c.result === "missed") return;
  const slot = agenda(id, a.day, a.town.walks, a.town.life).find((s) => s.period === period);
  if (!slot || a.minute > slot.leave || occupied(a, id, a.minute, a.minute + 1)) return;
  if (!c.result && occupied(a, id, slot.at, periods[period].finish + 1)) return;
  const active = a.minute >= slot.at;
  const friend =
    c.peer &&
    a.town.life[period][c.peer]?.result !== "missed" &&
    !occupied(a, c.peer, a.minute, a.minute + 1) &&
    (c.result || !occupied(a, c.peer, slot.at, periods[period].finish + 1))
      ? c.peer
      : undefined;
  return { period, choice: c, activity: pastimes[c.kind], slot, active, friend };
}
export function why(c: Choice, friend?: string) {
  if (friend && (c.reason === "friend" || c.reason === "invited"))
    return c.reason === "friend" ? "想找" + people[friend] + "聊聊天" : people[friend] + "约我一起去";
  if (c.reason === "friend" || c.reason === "invited") return "临时改成一个人逛逛";
  return motives[c.reason];
}

export function openInvite(a: Progress) {
  if (a.riverStep >= 0) return;
  const period = currentPeriod(a.minute);
  if (!period) return;
  const choices = a.town.life[period];
  const id = Object.keys(choices).find((id) => choices[id]!.invited === a.player && !choices[id]!.reply);
  if (!id || id === a.player) return;
  const plan = freeTime(a, id);
  if (!plan) return;
  const start = Math.max(a.minute, plan.slot.at),
    end = start + visitMinutes;
  if (end > plan.slot.leave || occupied(a, id, start, end) || occupied(a, a.player, a.minute, end)) return;
  return { id, ...plan };
}

export function lifeContext(a: Progress, id: string) {
  const n = a.town.life.needs[id];
  if (!n) return "";
  const plan = freeTime(a, id);
  const state = "精力 " + n.energy + "、饱腹 " + n.fullness + "、心情 " + n.mood + "（满值 100）。";
  if (!plan) return state;
  const { activity, choice, slot, friend, active } = plan;
  const intent =
    (active ? "这会儿在" : clock(slot.at) + " 打算去") +
    names[activity.place] +
    "，" +
    (friend ? "和" + people[friend] + "一起" : "") +
    activity.title;
  return (
    state +
    intent +
    "，" +
    why(choice, friend) +
    "。" +
    (choice.invited === a.player
      ? choice.reply === "joined"
        ? "玩家刚来一起参加了活动。"
        : choice.reply === "declined"
          ? "玩家已婉拒，别再次催促。"
          : openInvite(a)?.id === id
            ? "已邀请玩家有空就来，尚未确认。"
            : ""
      : "")
  );
}

// Feed the same checkpoints in real time, on a time jump and on going to bed.
// Only the simulated needs change, never inventory, coins or personal bests.
export function updateNeeds(a: Progress, id: string, minute: number) {
  const n = a.town.life.needs[id]!;
  if (minute === 480) adjust(n, -3, interests[id as keyof typeof interests][0] === "cafeteria" ? 12 : -4, 0);
  if (minute === 610) adjust(n, -12, -17, -3);
  if (minute === 940) adjust(n, -10, -11, 0);
  if (minute === 1030) adjust(n, -16, -13, 2);
  if (minute === 1340) adjust(n, 9, -6, 3);
}

export function finishFreeTime(a: Progress, period: Period, id: string, busy: Set<string>) {
  const c = a.town.life[period][id];
  if (!c || c.result) return;
  const { arrive, finish } = periods[period];
  const pose = studentAt(id, finish, a.day, a.town.walks, a.town.life);
  if (
    busy.has(id) ||
    occupied(a, id, arrive, finish + 1) ||
    pose.moving ||
    pose.place !== pastimes[c.kind].place
  ) {
    c.result = "missed";
    return;
  }
  c.result = "done";
  adjust(a.town.life.needs[id]!, ...pastimes[c.kind].effect);
  return c;
}
