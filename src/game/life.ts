import { validNotebook, type Notebook } from "./vignettes";
import { migrateTrainer, profile, validTrainer, type Trainer } from "./trainer";
import { readAlbum, type Album } from "./bonds";
import { bondLetters, overnightMail, validMail, type Mail } from "./letters";
import { expandMail, expandTown } from "./archive";
import { adjust } from "./pastimes";
import { readCompany, type Companion } from "./company";
import { readTeam, type Team } from "./coaching";
import { newWeek, validWeek, type Week } from "./calendar";
import { remember, validSocial, type DatePlan, type Memory } from "./friendship";
import { slotFor, validBookings, type Booking } from "./invitations";
import { isStaff, isStudent, roster } from "./roles";
import { emptyTown, planStrolls, readTown, type Town } from "./community";
import { homeOf } from "./residents";
import { clamp, formerHall, places, stamps, tour, world, type Facing, type Place, type Point } from "./world";
import { free, isExit } from "./navigation";

export { bundle, bundles, roster } from "./roles";

export const items = {
  carrot: { name: "胡萝卜", price: 20, energy: 12 },
  milk: { name: "鲜牛奶", price: 40, energy: 25 },
  bun: { name: "胡萝卜面包", price: 65, energy: 45 },
  rose: { name: "粉玫瑰", price: 35, energy: 0 },
  bento: { name: "训练便当", price: 0, energy: 70 },
  seed: { name: "胡萝卜种子", price: 10, energy: 0 },
};
export type Item = keyof typeof items;
export type Profile = {
  // A friend can gain progress before the player ever takes control of them.
  unplayed?: true;
  mail?: Mail;
  notebook?: Notebook;
  trainerProfile?: Trainer;
  team: Team;
  stamina: number;
  coins: number;
  place: Place;
  pos: Point;
  facing: Facing;
  player: string;
  race: boolean;
  bag: Record<Item, number>;
  hearts: Record<string, number>;
  stories?: Album;
  planted: Record<string, number>;
  done: string[];
  visited: Place[];
  record: number;
  knowledge: number;
  fitness: number;
  tokyoBest: number;
  tourStep: number;
  outing: string | null;
  riverStep: number;
  plan: DatePlan | null;
  bookings: Booking[];
  memory: Memory | null;
  partners: Record<string, number>;
  week: Week;
  lastWeek: Week | null;
};
// The active slot is kept flat for the simulator. Parked slots never contain a
// copy of the campus clock, the other saves or the shared event log.
export type Progress = Profile & {
  day: number;
  minute: number;
  muted: boolean;
  lives: Record<string, Profile>;
  town: Town;
  companions: Companion[];
};
export const saveKey = "tracen.spring.v1";
export function fresh(player = "trainer"): Progress {
  return {
    team: readTeam(),
    lives: {},
    town: emptyTown(),
    companions: [],
    tokyoBest: 0,
    day: 1,
    minute: 480,
    stamina: 100,
    coins: 300,
    place: "goddess_plaza",
    pos: { ...world.goddess_plaza.start },
    facing: "down",
    player,
    race: false,
    bag: { carrot: 3, milk: 1, bun: 1, rose: 2, seed: 3, bento: 0 },
    hearts: {},
    planted: {},
    done: [],
    visited: ["goddess_plaza"],
    record: 0,
    knowledge: 0,
    fitness: 0,
    muted: false,
    tourStep: -1,
    outing: null,
    riverStep: -1,
    plan: null,
    bookings: [],
    memory: null,
    partners: {},
    week: newWeek(),
    lastWeek: null,
  };
}

const nonnegative = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0;
const countMap = (x: unknown) =>
  !!x && typeof x === "object" && !Array.isArray(x) && Object.values(x).every(nonnegative);
function parseProfile(a: Progress) {
  try {
    if (!validMail(a)) delete a.mail;
    if (!validNotebook(a)) delete a.notebook;
    migrateTrainer(a);
    if (!validTrainer(a)) delete a.trainerProfile;
    readAlbum(a, a.day);
    a.team = readTeam(a.team);
    a.tokyoBest ??= 0;
    // The previous large sleeping halls no longer have a matching coordinate space.
    // Resolve each role separately, including profiles parked in the same save.
    const hall = formerHall(a.place);
    if (Array.isArray(a.visited)) a.visited = [...new Set(a.visited.map((id) => formerHall(id) ?? id))];
    if (hall) {
      const destination = isStudent(a.player)
        ? homeOf(a.player)
        : ({ place: hall, pos: world[hall].start } as const);
      a.place = destination.place;
      a.pos = { ...destination.pos };
      if (!a.visited.includes(a.place)) a.visited.push(a.place);
    }
    if (a.place === "corridor" && a.pos && !free(world[a.place], a.pos.x, a.pos.y))
      a.pos = { ...world[a.place].start };
    // Older saves can be standing on tiles that became doors during the expansion.
    if (places.includes(a.place) && nonnegative(a.pos?.x) && nonnegative(a.pos?.y)) {
      const door = world[a.place].exits.find((e) => isExit(e, a.pos));
      if (door) a.pos = { ...door.spawn };
    }
    a.tourStep ??= -1;
    a.plan ??= null;
    a.bookings ??= [];
    a.outing ??= null;
    a.riverStep ??= -1;
    if (!isStudent(a.player)) {
      a.riverStep = -1;
      a.race = false;
    }
    if (isStaff(a.player)) {
      a.outing = a.plan = null;
      a.team = readTeam();
    }
    a.bag.bento ??= 0;
    a.memory ??= null;
    a.partners ??= {};
    a.week ??= newWeek();
    a.lastWeek ??= null;
    // A bad appointment should not cost the player their inventory or roll back the campus.
    if (!validBookings(a)) a.bookings = [];
    else a.bookings.sort((x, y) => x.day - y.day || slotFor(x).start - slotFor(y).start);
    if (
      (a.unplayed === undefined || a.unplayed === true) &&
      validSocial(a) &&
      (a.outing === null || (isStudent(a.outing) && a.outing !== a.player)) &&
      Number.isInteger(a.riverStep) &&
      a.riverStep >= -1 &&
      a.riverStep < 3 &&
      validWeek(a.week) &&
      (!a.lastWeek || validWeek(a.lastWeek)) &&
      countMap(a.partners) &&
      Number.isInteger(a.tourStep) &&
      a.tourStep >= -1 &&
      a.tourStep <= tour.length &&
      places.includes(a.place) &&
      nonnegative(a.pos.x) &&
      nonnegative(a.pos.y) &&
      free(world[a.place], a.pos.x, a.pos.y) &&
      !world[a.place].exits.some((e) => isExit(e, a.pos)) &&
      Object.hasOwn(roster, a.player) &&
      ["up", "down", "right", "left"].includes(a.facing) &&
      [a.stamina, a.coins, a.day, a.minute, a.record, a.fitness, a.knowledge, a.tokyoBest].every(
        nonnegative,
      ) &&
      a.stamina <= 100 &&
      a.minute < 1440 &&
      Number.isSafeInteger(a.day) &&
      a.day > 0 &&
      [a.race, a.muted].every((v) => typeof v === "boolean") &&
      Array.isArray(a.visited) &&
      a.visited.every((id) => places.includes(id)) &&
      Array.isArray(a.done) &&
      a.done.every((k) => typeof k === "string") &&
      countMap(a.hearts) &&
      countMap(a.planted) &&
      countMap(a.bag) &&
      Object.keys(items).every((k) => nonnegative(a.bag[k as Item]))
    )
      return a;
  } catch {
    /* Isolate one invalid profile from the other slots. */
  }
  return null;
}

export function personal(a: Progress): Profile {
  const { day, minute, muted, lives, town, companions, ...slot } = a;
  return slot;
}

function profileSlot(a: Progress, id: string) {
  if (!Object.hasOwn(roster, id)) throw Error("Unknown character");
  if (a.player === id) return a;
  if (!a.lives[id]) {
    const home = homeOf(id);
    a.lives[id] = {
      ...personal(fresh(id)), unplayed: true,
      place: home.place, pos: { ...home.pos }, visited: [home.place],
    };
  }
  return a.lives[id];
}
export function studentSlot(a: Progress, id: string) {
  if (!isStudent(id)) throw Error("Unknown student");
  return profileSlot(a, id);
}
export function restore(raw: string | null) {
  if (!raw) return fresh();
  try {
    const data = JSON.parse(raw);
    const { lives, town, companions, ...fields } = data;
    expandMail(fields, town?.archiveV1?.words);
    let a = parseProfile(fields);
    if (!a) {
      a = fresh(Object.hasOwn(roster, fields.player) ? fields.player : "trainer");
      if (Number.isSafeInteger(fields.day) && fields.day > 0) a.day = fields.day;
      if (nonnegative(fields.minute) && fields.minute < 1440) a.minute = fields.minute;
      a.muted = fields.muted === true;
    }
    a.lives = {};
    a.town = readTown(expandTown(town), a.day);
    if (lives && typeof lives === "object") {
      for (const [id, slot] of Object.entries(lives)) {
        if (!Object.hasOwn(roster, id) || id === a.player || !slot || typeof slot !== "object") continue;
        expandMail(slot, town?.archiveV1?.words);
        const p = parseProfile({ ...slot, day: a.day, minute: a.minute, muted: a.muted } as Progress);
        if (p?.player === id) a.lives[id] = personal(p);
      }
    }
    a.companions = readCompany(a, companions);
    return a;
  } catch {
    return fresh();
  }
}
export function switchProfile(a: Progress, id: string) {
  if (!Object.hasOwn(roster, id) || id === a.player) return a;
  const slot = a.lives[id] ?? personal(fresh(id));
  delete slot.unplayed;
  a.lives[a.player] = personal(a);
  delete a.lives[id];
  return {
    ...slot,
    day: a.day,
    minute: a.minute,
    muted: a.muted,
    lives: a.lives,
    town: a.town,
    companions: [],
  };
}

export { clock } from "./calendar";

export function sleep(a: Progress, watching = false) {
  a.companions = [];
  if (a.player === "trainer" && !watching) (a.trainerProfile ??= profile(a)).days++;
  for (const slot of [a, ...Object.values(a.lives)]) {
    remember(slot, a.day);
    overnightMail(slot, a.day);
    slot.outing = null;
    slot.riverStep = -1;
    if (a.day % 7 === 0) {
      slot.lastWeek = slot.week;
      slot.week = newWeek();
    }
    const upcoming = slot.bookings.find((b) => b.kind === "practice" && b.day === a.day + 1);
    if (upcoming)
      slot.plan = {
        id: upcoming.id,
        state: "accepted",
        ...(upcoming.start !== undefined ? { start: upcoming.start, end: upcoming.end! } : {}),
      };
    slot.bookings = slot.bookings.filter((b) => b !== upcoming && b.day > a.day);
    slot.stamina = 100;
    slot.done = [];
    const home = homeOf(slot.player);
    slot.place = home.place;
    slot.pos = { ...home.pos };
    slot.facing = "down";
    visit(slot, home.place);
  }
  a.day++;
  a.minute = 420;
  planStrolls(a, watching);
}
export function visit(a: Profile, place: Place) {
  if (!a.visited.includes(place)) {
    a.visited.push(place);
    if (stamps.includes(place) && stamps.every((p) => a.visited.includes(p))) a.coins += 300;
  }
}

export function purchase(a: Progress, item: Item) {
  if (item === "bento") return "在面包屋用胡萝卜和面包制作。";
  const price = items[item].price;
  if (a.coins < price)
    return isStaff(a.player) ? "金币不足，完成今日值勤可以领取津贴。" : "金币不足，去训练场完成一次计时训练赚些金币吧。";
  a.coins -= price;
  a.bag[item]++;
  return items[item].name + " +1";
}
export function eat(a: Progress, item: Item) {
  if (!a.bag[item]) return "背包里没有" + items[item].name;
  if (!items[item].energy)
    return item === "seed" ? "去宿舍菜圃播种，隔天就能收获。" : "和同学交谈时可以送花。";
  if (a.stamina >= 100) return "体力充沛，留到训练后吧。";
  const before = a.stamina;
  a.bag[item]--;
  a.stamina = Math.min(100, a.stamina + items[item].energy);
  const needs = a.town.life.needs[a.player];
  if (needs) adjust(needs, Math.ceil(items[item].energy / 3), items[item].energy, 2);
  return "体力 +" + (a.stamina - before);
}
export function garden(a: Progress, p: Point) {
  const key = p.x + "," + p.y;
  if (a.planted[key] === a.day) return "幼苗已经浇过水，明天再来看吧。";
  if (a.planted[key]) {
    delete a.planted[key];
    a.bag.carrot += 3;
    a.bag.seed++;
    return "收获了 3 根胡萝卜和 1 包种子。";
  }
  if (!a.bag.seed) return "种子用完了，晴见花铺有售。";
  if (a.stamina < 5) return "播种需要 5 点体力。";
  a.bag.seed--;
  a.stamina -= 5;
  a.planted[key] = a.day;
  return "播种完成，明天就能收获了。";
}
export function shareBond(a: Progress, id: string, gain: number, peerGain = gain) {
  const peer = profileSlot(a, id);
  const before = a.hearts[id] ?? 0, other = peer.hearts[a.player] ?? 0;
  a.hearts[id] = clamp(before + gain, 0, 100);
  peer.hearts[a.player] = clamp(other + peerGain, 0, 100);
  bondLetters(a, a.day, id, before);
  bondLetters(peer, a.day, a.player, other);
  return peer;
}
export function bond(a: Progress, id: string, gift = false) {
  if (id === a.player || !Object.hasOwn(roster, id)) return 0;
  const flag = (gift ? "gift:" : "talk:") + id;
  if (a.done.includes(flag)) return 0;
  if (gift && !a.bag.rose) return 0;
  if (gift) a.bag.rose--;
  a.done.push(flag);
  const old = a.hearts[id] ?? 0;
  const peer = shareBond(a, id, gift ? 15 : 5);
  // A greeting is shared once a day. Each person can still give their own flower.
  if (!gift) peer.done.push("talk:" + a.player);
  return a.hearts[id]! - old;
}

export const tasks = [
  { flag: "talk", title: "和一位同学打招呼", place: "goddess_plaza", reward: 30 },
  { flag: "read", title: "到大厅左侧的图书馆自习", place: "main_lobby", reward: 50 },
  { flag: "practice", title: "完成一次跑道计时训练", place: "training_ground", reward: 100 },
  { flag: "garden", title: "在宿舍菜圃播种或收获", place: "dormitory", reward: 40 },
] as const;
export function complete(a: Progress, flag: (typeof tasks)[number]["flag"]) {
  if (a.done.includes(flag)) return 0;
  const task = tasks.find((t) => t.flag === flag)!;
  a.done.push(flag);
  a.coins += task.reward;
  return task.reward;
}
