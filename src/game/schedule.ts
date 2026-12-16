import { path, route } from "./navigation";
import { dist, point, world, type Place, type Point, type Facing } from "./world";

export const meetStart = 15 * 60;
export const meetEnd = 18 * 60;
export const meeting = point(78, 78);
type Stop = { place: Place; pos: Point };
type Step = Stop & { at: number };
type Leg = { start: number; end: number; steps: Step[] };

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
    const points = path(world[here.place], here.pos, door, 0, door);
    if (!points) throw Error("Route blocked in " + here.place);
    for (const p of points) add(here.place, p);
    here = { place: door.to, pos: world[door.to].exits.find((e) => e.to === here.place)!.spawn };
    add(here.place, here.pos);
  }
  const points = path(world[to.place], here.pos, to.pos);
  if (!points || (!distance && !points.length)) throw Error("Invalid stop in " + to.place);
  for (const p of points) add(to.place, p);
  for (const step of steps) step.at = start + (step.at / distance) * (end - start);
  return { start, end, steps };
}

const lobby: Stop = { place: "main_lobby", pos: point(21, 29) };
const stand: Stop = { place: "training_ground", pos: meeting };
const home: Stop = { place: "dormitory", pos: point(41, 30) };
const classroom: Stop = { place: "classroom", pos: point(16, 19) };
const hall: Stop = { place: "corridor", pos: point(19, 15) };
const garden: Stop = { place: "goddess_plaza", pos: point(48, 34) };
const plans: Record<string, Leg[]> = {
  "silence-suzuka": [walk(870, meetStart, lobby, stand), walk(meetEnd, 1170, stand, home)],
  "tokai-teio": [
    walk(720, 732, classroom, hall),
    walk(858, meetStart, hall, { place: "training_ground", pos: point(82, 78) }),
    walk(meetEnd, 1105, { place: "training_ground", pos: point(82, 78) }, garden),
  ],
  "mejiro-mcqueen": [
    walk(690, 710, { place: "main_lobby", pos: point(29, 19) }, garden),
    walk(880, meetStart, garden, { place: "training_ground", pos: point(75, 78) }),
    walk(
      meetEnd,
      1150,
      { place: "training_ground", pos: point(75, 78) },
      { place: "shopping_street", pos: point(47, 24) },
    ),
  ],
};
export const scheduled = Object.keys(plans);
export function studentAt(id: string, minute: number): Stop & { moving: boolean; facing: Facing } {
  const legs = plans[id]!;
  const leg = legs.find((l) => l.end > minute);
  if (!leg || minute <= leg.start) {
    const stop = leg ? leg.steps[0]! : legs.at(-1)!.steps.at(-1)!;
    return { place: stop.place, pos: stop.pos, moving: false, facing: "down" };
  }
  const i = leg.steps.findIndex((s) => s.at > minute);
  const a = leg.steps[i - 1]!,
    b = leg.steps[i]!;
  const ratio = (minute - a.at) / (b.at - a.at);
  const dx = b.pos.x - a.pos.x,
    dy = b.pos.y - a.pos.y;
  const facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
  return {
    place: a.place,
    pos: a.place === b.place ? point(a.pos.x + dx * ratio, a.pos.y + dy * ratio) : a.pos,
    moving: true,
    facing,
  };
}
