import { pastimes, periods, periodsOfDay, type Choices, type DailyLife, type Period } from "./pastimes";
import { free, isExit, path, reachable, route } from "./navigation";
import { homeOf, interests } from "./residents";
import { residents, staffIds, walkers, type StaffId } from "./roles";
import { weekend } from "./calendar";
import { dist, point, world, type EventId, type Place, type Point, type Facing } from "./world";

export const meetStart = 15 * 60;
export const meetEnd = 18 * 60;
export const meeting = point(78, 78);
type Stop = { place: Place; pos: Point };
type Step = Stop & { at: number };
type Leg = { start: number; end: number; steps: Step[] };

// Hallways and paths between doors are shared by many students. Only the
// geometry is shared. Each plan computes its own departure and arrival times.
const segments = new Map<string, Point[]>();
function segment(from: Stop, to: Point, door?: (typeof world)[Place]["exits"][number]) {
  const key = [from.place, from.pos.x, from.pos.y, to.x, to.y, door?.to].join("/");
  let points = segments.get(key);
  if (!points) {
    const steps = path(world[from.place], from.pos, to, 0, door);
    if (!steps) throw Error("Route blocked in " + from.place + " " + key);
    points = steps;
    segments.set(key, steps);
  }
  return points;
}

// Precompute walkable steps once. A loaded scene samples the same itinerary as an unloaded one.
function walk(start: number, end: number, from: Stop, to: Stop): Leg {
  let distance = 0;
  const steps: Step[] = [{ ...from, at: 0 }];
  const add = (place: Place, pos: Point) => {
    const prev = steps.at(-1)!;
    distance += prev.place === place ? dist(prev.pos, pos) : 1;
    steps.push({ place, pos, at: distance });
  };
  let here = from;
  for (const door of route(from.place, to.place)) {
    const points = segment(here, door, door);
    for (const p of points) add(here.place, p);
    here = { place: door.to, pos: world[door.to].exits.find((e) => e.to === here.place)!.spawn };
    add(here.place, here.pos);
  }
  const points = segment(here, to.pos);
  if (!distance && !points.length) throw Error("Invalid stop in " + to.place);
  for (const p of points) add(to.place, p);
  for (const step of steps) step.at = start + (step.at / distance) * (end - start);
  return { start, end, steps };
}

// Keep a shortlist for the journal's direct practice invitations.
export const scheduled = ["silence-suzuka", "tokai-teio", "mejiro-mcqueen"];
export type Stroll = [host: string, guest: string];
type Slot = Stop & { at: number; leave: number; label: string; fixed?: boolean; period?: Period };
type Plan = { slots: Slot[]; legs: (Leg | undefined)[] };
export type Posture = Stop & { moving: boolean; facing: Facing; label: string };
const cache = new Map<number, Map<string, Plan>>();
const eveningPlans = new WeakMap<Stroll[], Map<string, Plan>>();

// Work stops use the same doors, walking grid and clock as the students. The
// office seats are on-duty bases, not assignments in either student residence.
function workday(id: StaffId, day: number): Slot[] {
  const director = id === "akikawa-yayoi";
  const desk = homeOf(id);
  return [
    { at: 0, leave: 435, ...desk, label: director ? "审阅提案" : "整理日程" },
    director
      ? { at: 475, leave: 565, place: "goddess_plaza", pos: point(44, 39), label: "晨间巡视" }
      : { at: 475, leave: 565, place: "main_lobby", pos: point(35, 30), label: "迎接来访者" },
    director
      ? { at: 600, leave: 690, place: "council", pos: point(27, 19), label: "听取学生会提案" }
      : { at: 600, leave: 690, ...desk, label: "核对值班表" },
    { at: 735, leave: 820, place: "cafeteria", pos: point(director ? 23 : 31, 22), label: "午间休息" },
    director
      ? { at: 900, leave: 1080, place: "training_ground", pos: point(84, 74),
          label: weekend(day) ? "为校内赛加油" : "巡视训练场" }
      : { at: 900, leave: 1080, place: "main_lobby", pos: point(36, 21), label: "更新公告栏" },
    { at: 1140, leave: 1440, ...desk, label: director ? "批阅校务" : "归档与值班" },
  ];
}

function makePlans(day: number) {
  const plans = new Map<string, Plan>();
  const used = new Map<Place, Pick<Slot, "at" | "leave" | "pos">[]>();
  function seat(place: Place, at: number, leave: number, fixed?: Point) {
    const zone = world[place];
    const taken = used.get(place) ?? [];
    used.set(place, taken);
    if (fixed) {
      taken.push({ at, leave, pos: fixed });
      return fixed;
    }
    const center =
      place === "training_ground" ? point(80, 75) : place === "goddess_plaza" ? point(40, 42) : zone.start;
    for (let i = 0; i < 400; i++) {
      const col = i % 9,
        row = Math.floor(i / 9);
      const p = point(
        center.x + (col % 2 ? -1 : 1) * Math.ceil(col / 2) * 3,
        center.y + (row % 2 ? -1 : 1) * Math.ceil(row / 2) * 4 + ((col + row * 2) % 3) - 1,
      );
      if (
        // Keep an aisle from the reception desk to the noticeboard during the morning rush.
        (place === "main_lobby" && at < 565 && p.x === 35 && p.y >= 20 && p.y <= 30) ||
        dist(center, p) < 2.5 ||
        !free(zone, p.x, p.y) ||
        zone.exits.some((e) => isExit(e, p)) ||
        taken.some((t) => t.at <= leave && at <= t.leave && dist(t.pos, p) < 2.8)
      )
        continue;
      taken.push({ at, leave, pos: p });
      return p;
    }
    const overflow = spots(place).find((p) =>
      taken.every((t) => t.leave < at || t.at > leave || dist(t.pos, p) >= 2.8),
    );
    if (!overflow) throw Error("No open spot in " + place);
    taken.push({ at, leave, pos: overflow });
    return overflow;
  }
  for (const id of staffIds) {
    const slots = workday(id, day);
    for (const s of slots) seat(s.place, s.at, s.leave, s.pos);
    plans.set(id, { slots, legs: [] });
  }
  // Rotate small groups through theory, training and practical lessons.
  const classes: Place[][] = weekend(day)
    ? [
        ["racecourse", "park", "shrine"],
        ["station", "riverbank", "shopping_street"],
      ]
    : [
        ["classroom", "library", "clubroom"],
        ["gym", "training_ground", "pool"],
        ["council", "main_lobby", "goddess_plaza"],
      ];
  const others = residents.filter((id) => !scheduled.includes(id));
  for (const [i, id] of [...scheduled, ...others].entries()) {
    const home = homeOf(id);
    const [morning, training, evening] = interests[id as keyof typeof interests];
    const slots: Slot[] = [];
    const add = (at: number, leave: number, place: Place, label: string, pos?: Point, fixed = false) => {
      slots.push({ at, leave, place, label, pos: seat(place, at, leave, pos), fixed });
    };
    const core = i < 3;
    const shift = (i + day) % 3;
    add(0, 420 + (i % 5) * 3, home.place, "起床整理", home.pos);
    add(
      475,
      core ? [870, 720, 690][i]! : 535 + (i % 6),
      morning,
      core ? ["晨间自习", "战术课", "晨间阅读"][i]! : "朝会前的自由时间",
      core ? [point(21, 29), point(16, 19), point(29, 19)][i] : undefined,
      i === 1,
    );
    if (!core) {
      const study = classes[Math.floor(i / 3) % classes.length]![shift]!;
      add(585, 680 + (i % 9), study, weekend(day) ? "周末出游" : "上午研修", undefined, !weekend(day));
      add(
        735,
        830 + (i % 12),
        (["cafeteria", "goddess_plaza", "main_lobby"] as const)[(i + day) % 3]!,
        "午休",
      );
    } else if (i === 1) add(732, 858, "corridor", "课间休息", point(19, 15));
    else if (i === 2) add(710, 880, "goddess_plaza", "午间散步", point(48, 34));
    add(
      meetStart,
      meetEnd,
      training,
      "放学后的练习",
      core ? [meeting, point(82, 78), point(75, 78)][i] : undefined,
      true,
    );
    add(
      core ? [1170, 1105, 1150][i]! : 1160,
      1240 + (i % 10),
      evening,
      "傍晚散步",
      core ? [point(41, 30), point(48, 34), point(47, 24)][i] : undefined,
    );
    add(1330, 1440, home.place, "回寮休息", home.pos, true);
    plans.set(id, { slots, legs: [] });
  }
  return plans;
}
// An evening visit only changes the guest's last two walks. Leave the six
// reusable timetable patterns untouched when another save has different friends.
function visits(base: Map<string, Plan>, pairs: Stroll[]) {
  const changed = new Map<string, Plan>();
  const taken = [...base.values()].map((p) => p.slots.at(-2)!);
  for (const [host, guest] of pairs) {
    const visit = base.get(host)!.slots.at(-2)!;
    const zone = world[visit.place];
    let pos: Point | undefined;
    for (let r = 3; r <= 7 && !pos; r++) {
      for (const [dx, dy] of [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
        [r, 2],
        [-r, -2],
        [2, -r],
        [-2, r],
      ] as const) {
        const p = point(visit.pos.x + dx, visit.pos.y + dy);
        if (
          free(zone, p.x, p.y) &&
          !zone.exits.some((e) => isExit(e, p)) &&
          !taken.some((s) => s.place === visit.place && dist(s.pos, p) < 2.6)
        ) {
          pos = p;
          break;
        }
      }
    }
    if (!pos) continue;
    const guestPlan = base.get(guest)!;
    const slots = guestPlan.slots.slice();
    const date = { ...slots.at(-2)!, place: visit.place, pos, label: "结伴散步" };
    slots[slots.length - 2] = date;
    taken.push(date);
    changed.set(guest, { slots, legs: guestPlan.legs.slice(0, slots.length - 2) });
  }
  return changed;
}
function basePlan(id: string, day: number, pairs?: Stroll[]) {
  const pattern = (day % 3) + (weekend(day) ? 3 : 0);
  if (!cache.has(pattern)) cache.set(pattern, makePlans(day));
  const base = cache.get(pattern)!;
  if (pairs?.length) {
    if (!eveningPlans.has(pairs)) eveningPlans.set(pairs, visits(base, pairs));
    const visit = eveningPlans.get(pairs)!.get(id);
    if (visit) return visit;
  }
  return base.get(id)!;
}

// A decision changes one free period only. Never mutate the six shared weekday
// templates or another save's route cache. Rebuild only when a batch changes.
const revised = new WeakMap<
  DailyLife,
  { noon: Choices; evening: Choices; pairs: Stroll[] | undefined; plans: Map<string, Plan> }
>();
function dayPlans(day: number, pairs: Stroll[] | undefined, life: DailyLife) {
  const cached = revised.get(life);
  if (cached && cached.noon === life.noon && cached.evening === life.evening && cached.pairs === pairs)
    return cached.plans;
  const plans = new Map<string, Plan>();
  for (const id of walkers) plans.set(id, basePlan(id, day, pairs));
  for (const period of periodsOfDay) {
    const choices = life[period];
    if (!Object.keys(choices).length) continue;
    const at = periods[period].arrive;
    const taken = new Map<Place, Point[]>();
    function reserve(place: Place, pos: Point) {
      const used = taken.get(place) ?? [];
      used.push(pos);
      taken.set(place, used);
    }
    for (const [id, plan] of plans) {
      if (choices[id]) continue;
      const stop = plan.slots.find((s) => s.at <= at && s.leave >= at);
      if (stop) reserve(stop.place, stop.pos);
    }
    const placed = new Set<string>();
    function assign(id: string, near?: Point) {
      const c = choices[id]!,
        activity = pastimes[c.kind],
        place = activity.place;
      const occupied = taken.get(place) ?? [];
      const candidates = spots(place);
      const available = (gap: number, peer?: Point) =>
        candidates.find(
          (p) =>
            (!peer || dist(p, peer) <= 6) &&
            occupied.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 >= gap * gap),
        );
      const pos =
        (near && (available(2.6, near) || available(2, near))) ||
        available(2.6) ||
        available(2) ||
        available(1);
      if (!pos) throw Error("No space for leisure in " + place);
      reserve(place, pos);
      placed.add(id);
      const slots = plans.get(id)!.slots.slice();
      const index =
        period === "evening"
          ? slots.length - 2
          : id === "silence-suzuka"
            ? 2
            : slots.findIndex((s) => s.at <= at && s.leave >= at);
      if (period === "noon" && id === "silence-suzuka") {
        const morning = slots[1]!;
        slots[1] = { ...morning, leave: 690 };
        slots.splice(
          index,
          0,
          { ...morning, at, leave: 825 },
          { ...morning, at: 860, label: "回大厅整理笔记" },
        );
      }
      slots[index] = { at, leave: slots[index]!.leave, place, pos, label: activity.title, period };
      plans.set(id, { slots, legs: [] });
      if (c.peer && !placed.has(c.peer) && choices[c.peer]?.peer === id) assign(c.peer, pos);
    }
    // Seat pairs first, while adjacent places are still available.
    for (const id of residents) if (choices[id]?.peer && !placed.has(id)) assign(id);
    for (const id of residents) if (choices[id] && !placed.has(id)) assign(id);
  }
  revised.set(life, { noon: life.noon, evening: life.evening, pairs, plans });
  return plans;
}

const landmarks: Partial<Record<Place, EventId>> = {
  library: "research",
  clubroom: "review",
  bakery_shop: "bread",
  infirmary: "care",
  shrine: "prayer",
  shopping_street: "flowers",
  riverbank: "rest",
  goddess_plaza: "rest",
  cafeteria: "rest",
  park: "picnic",
};
const openSpots = new Map<Place, Point[]>();
function spots(place: Place) {
  const cached = openSpots.get(place);
  if (cached) return cached;
  const zone = world[place],
    center = zone.start;
  const options = reachable(zone).filter(
    (p) => dist(center, p) >= 2 && !zone.exits.some((e) => isExit(e, p)),
  );
  const targets = zone.sites.filter((s) => s.event === landmarks[place]);
  const score = (p: Point) =>
    (targets.length
      ? Math.min(...targets.map((s) => dist(s, p))) + dist(center, p) * 0.22
      : dist(center, p)) +
    (zone.props.some((o) => o.y > p.y && o.y - p.y <= 4 && Math.abs(o.x - p.x) < o.width / 2 + 1) ? 9 : 0);
  const scores = new Map(options.map((p) => [p, score(p)]));
  options.sort((a, b) => scores.get(a)! - scores.get(b)!);
  openSpots.set(place, options);
  return options;
}
function planFor(id: string, day: number, pairs?: Stroll[], life?: DailyLife) {
  return life?.day === day ? dayPlans(day, pairs, life).get(id)! : basePlan(id, day, pairs);
}
export function agenda(id: string, day: number, pairs?: Stroll[], life?: DailyLife) {
  return planFor(id, day, pairs, life).slots;
}
export function studentAt(id: string, minute: number, day = 1, pairs?: Stroll[], life?: DailyLife): Posture {
  const { slots, legs } = planFor(id, day, pairs, life);
  const index = slots.findIndex((s) => minute <= s.leave);
  const to = slots[index] ?? slots.at(-1)!;
  if (minute >= to.at || index < 1)
    return { place: to.place, pos: to.pos, moving: false, facing: "down", label: to.label };
  const from = slots[index - 1]!;
  if (from.place === to.place && dist(from.pos, to.pos) === 0)
    return { place: from.place, pos: from.pos, moving: false, facing: "down", label: from.label };
  const leg = (legs[index] ??= walk(from.leave, to.at, from, to));
  let lo = 1,
    hi = leg.steps.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (leg.steps[mid]!.at > minute) hi = mid;
    else lo = mid + 1;
  }
  const a = leg.steps[lo - 1]!,
    b = leg.steps[lo]!;
  const ratio = (minute - a.at) / (b.at - a.at);
  const dx = b.pos.x - a.pos.x,
    dy = b.pos.y - a.pos.y;
  return {
    place: a.place,
    pos: a.place === b.place ? point(a.pos.x + dx * ratio, a.pos.y + dy * ratio) : a.pos,
    facing: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down",
    moving: true,
    label: "在路上",
  };
}
