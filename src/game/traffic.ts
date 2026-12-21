import { free, isExit, path, route } from "./navigation";
import { dist, point, world, type Exit, type Place, type Point } from "./world";

export type Stop = { place: Place; pos: Point };
type Visit = Stop & { at: number; leave: number };
type Plans = ReadonlyMap<string, { slots: Visit[]; priority: boolean }>;
type Step = Stop & { at: number };
type Passage = { door: Point; spawn: Point };
const entrances = new WeakMap<Exit, Passage[]>();

// Walk through the usable width of a door. Check both the threshold and
// the walkable strip behind it, including narrow doors next to furniture.
function passage(place: Place, exit: Exit, lane: number) {
  let choices = entrances.get(exit);
  if (!choices) {
    const z = world[place];
    const horizontal = exit.face === "up" || exit.face === "down";
    choices = [];
    for (let d = -Math.floor(exit.radius); d <= exit.radius; d++) {
      const shift = (p: Point) => point(p.x + (horizontal ? d : 0), p.y + (horizontal ? 0 : d));
      const door = shift(exit), spawn = shift(exit.spawn);
      const clear = [0, 1, 2, 3].every((step) => {
        const x = door.x + Math.sign(spawn.x - door.x) * step;
        const y = door.y + Math.sign(spawn.y - door.y) * step;
        return free(z, x, y) && !z.exits.some((e) => e !== exit && isExit(e, { x, y }));
      });
      if (clear) choices.push({ door, spawn });
    }
    if (!choices.length) choices.push({ door: exit, spawn: exit.spawn });
    entrances.set(exit, choices);
  }
  return choices[lane % choices.length]!;
}

// Routes through a building recur across days. Only static geometry belongs
// in this bounded cache; times and reservations belong to one timetable.
const segments = new Map<string, Point[]>();
function segment(from: Stop, to: Point, door?: Exit) {
  const key = [from.place, from.pos.x, from.pos.y, to.x, to.y, door?.to].join("/");
  const cached = segments.get(key);
  if (cached) return cached;
  const steps = path(world[from.place], from.pos, to, 0, door);
  if (!steps) throw Error("Route blocked in " + key);
  if (segments.size >= 8192) segments.delete(segments.keys().next().value!);
  segments.set(key, steps);
  return steps;
}

function walk(from: Visit, to: Visit, lane: number) {
  const steps: Step[] = [{ place: from.place, pos: from.pos, at: 0 }];
  function add(place: Place, pos: Point) {
    const prev = steps.at(-1)!;
    steps.push({ place, pos, at: prev.at + (prev.place === place ? dist(prev.pos, pos) : 1) });
  }
  let here: Stop = from;
  for (const exit of route(from.place, to.place)) {
    const next = world[exit.to].exits.find((e) => e.to === here.place)!;
    const { door } = passage(here.place, exit, lane);
    for (const p of segment(here, door, exit)) add(here.place, p);
    here = { place: exit.to, pos: passage(exit.to, next, lane).spawn };
    add(here.place, here.pos);
  }
  for (const p of segment(here, to.pos)) add(to.place, p);
  const distance = steps.at(-1)!.at;
  if (!distance) return steps;
  for (const step of steps) step.at /= distance;
  return steps;
}

// Test a few smooth pace changes against other pedestrians' passage times.
// Each curve is monotone and keeps both endpoints and the booked times fixed.
const paces = [0, 0.06, -0.06, 0.13, -0.13, 0.2, -0.2, 0.28, -0.28, 0.36, -0.36, 0.44, -0.44, 0.5, -0.5];
type Reservations = Map<Place, Map<number, { minute: number; gap: number }[]>>;
function yieldToWalkers(steps: Step[], start: number, end: number, reservations: Reservations, priority: boolean) {
  const duration = end - start;
  const at = (t: number, pace: number) => start + duration * (t + pace * t * (1 - t));
  const cells = steps.map(({ place, pos }) => {
    let grid = reservations.get(place);
    if (!grid) {
      grid = new Map();
      reservations.set(place, grid);
    }
    const tile = pos.y * world[place].w + pos.x;
    let times = grid.get(tile);
    if (!times) {
      times = [];
      grid.set(tile, times);
    }
    return times;
  });
  let best = 0, minimum = Infinity;
  const gap = Math.min(1.5, 1.4 * duration / steps.length);
  for (const pace of priority ? [0] : paces) {
    let score = 0;
    for (let i = 1; i < steps.length - 1 && score < minimum; i++) {
      const t = at(steps[i]!.at, pace);
      let count = 0;
      for (const other of cells[i]!) if (Math.abs(other.minute - t) < (other.gap + gap) / 2) count++;
      score += count > 1 ? count * 12 : count;
    }
    if (score < minimum) {
      minimum = score;
      best = pace;
      if (!score) break;
    }
  }
  for (const [i, step] of steps.entries()) {
    step.at = at(step.at, best);
    cells[i]!.push({ minute: step.at, gap });
  }
}

type Walk = { from: Visit; to: Visit; lane: number; priority: boolean };
type Wave = { pending: Walk[]; times: Reservations; cursor: number };
type Batch = { wave: Wave; steps?: Step[] };
const schedules = new WeakMap<Plans, Map<Visit, Batch>>();

// Only concurrent walks share reservations. Stable departure order means
// a direct lookup after fast-forwarding agrees with continuous simulation.
function departures(plans: Plans, day: number) {
  const walks: Walk[] = [];
  let lane = (day % 3) * 19;
  for (const { slots, priority } of plans.values()) {
    lane += 11;
    for (let i = 1; i < slots.length; i++) {
      const from = slots[i - 1]!, to = slots[i]!;
      if (from.place !== to.place || dist(from.pos, to.pos)) walks.push({ from, to, lane, priority });
    }
  }
  const batches = new Map<Visit, Batch>();
  let wave: Wave | undefined;
  let lastArrival = 0;
  for (const walk of walks.sort((a, b) => a.from.leave - b.from.leave)) {
    if (!wave || walk.from.leave >= lastArrival)
      wave = { pending: [], times: new Map(), cursor: 0 };
    // Staff and the three journal rendezvous have fixed routes. The rest of
    // the cohort adapts its pace to them, even after lunch plans change.
    if (walk.priority) wave.pending.unshift(walk);
    else wave.pending.push(walk);
    lastArrival = Math.max(lastArrival, walk.to.at);
    batches.set(walk.to, { wave });
  }
  schedules.set(plans, batches);
  return batches;
}

export function journey(plans: Plans, destination: Visit, day: number) {
  const batches = schedules.get(plans) ?? departures(plans, day);
  const batch = batches.get(destination)!;
  const { wave } = batch;
  // Reserve the fixed routes first, then plan each group as it departs.
  while (!batch.steps) {
    const { from, to, lane, priority } = wave.pending[wave.cursor++]!;
    const steps = walk(from, to, lane);
    yieldToWalkers(steps, from.leave, to.at, wave.times, priority);
    batches.get(to)!.steps = steps;
    if (wave.cursor === wave.pending.length) wave.times.clear();
  }
  return batch.steps;
}
