import { dist, point, round, world, type Exit, type Place, type Point, type Zone } from "./world";

export function free(z: Zone, x: number, y: number) {
  const i = Math.round(x),
    j = Math.round(y);
  return i >= 0 && i < z.w && j >= 0 && j < z.h && !z.blocked[j * z.w + i];
}

export function isExit(e: Exit, p: Point) {
  const [along, across] =
    e.face === "up" || e.face === "down" ? [p.y - e.y, p.x - e.x] : [p.x - e.x, p.y - e.y];
  return Math.abs(along) < 0.48 && Math.abs(across) <= e.radius;
}

// Travellers can pause on a portal. Saved feet belong on its interior landing.
export function landing(z: Zone, p: Point) {
  return z.exits.find((e) => isExit(e, p))?.spawn ?? p;
}

// Breadth first over the small grid. All eight directions take one step.
// Keep the approach on the reachable side of an object and avoid incidental exits.
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

function canStep(z: Zone, from: Point, x: number, y: number, exit?: Exit) {
  if (!free(z, x, y)) return false;
  if (x !== from.x && y !== from.y && !(free(z, x, from.y) && free(z, from.x, y))) return false;
  return !z.exits.some((e) => e !== exit && isExit(e, { x, y }));
}

// Use the same movement rules to discover all floor tiles available for a gathering.
export function reachable(z: Zone) {
  const result: Point[] = [];
  const start = round(z.start);
  if (!free(z, start.x, start.y)) return result;
  const seen = new Uint8Array(z.w * z.h);
  result.push(start);
  seen[start.y * z.w + start.x] = 1;
  for (const p of result) {
    for (const [dx, dy] of directions) {
      const x = p.x + dx,
        y = p.y + dy,
        i = y * z.w + x;
      if (seen[i] || !canStep(z, p, x, y)) continue;
      seen[i] = 1;
      result.push(point(x, y));
    }
  }
  return result;
}

export function path(
  z: Zone,
  from: Point,
  goal: Point,
  radius = 0,
  exit?: Exit,
  canStop?: (tile: Point) => boolean,
): Point[] | null {
  const start = round(from);
  if (!free(z, start.x, start.y)) return null;
  const index = start.y * z.w + start.x;
  const prev = new Int32Array(z.w * z.h).fill(-1);
  const queue = new Int32Array(prev.length);
  let head = 0,
    tail = 1;
  prev[index] = index;
  queue[0] = index;
  while (head < tail) {
    const id = queue[head++]!;
    const p = point(id % z.w, Math.floor(id / z.w));
    if (dist(p, goal) <= radius && (!canStop || canStop(p))) {
      const steps: Point[] = [];
      for (let i = id; i !== index; i = prev[i]!) steps.push(point(i % z.w, Math.floor(i / z.w)));
      if (dist(start, from) > 0.01) steps.push(start);
      return steps.reverse();
    }
    for (const [dx, dy] of directions) {
      const x = p.x + dx,
        y = p.y + dy,
        next = y * z.w + x;
      if (prev[next] !== -1 || !canStep(z, p, x, y, exit)) continue;
      prev[next] = id;
      queue[tail++] = next;
    }
  }
  return null;
}

export function route(from: Place, to: Place): Exit[] {
  const queue: { at: Place; via: Exit[] }[] = [{ at: from, via: [] }];
  const seen = new Set([from]);
  for (const { at, via } of queue) {
    if (at === to) return via;
    for (const e of world[at].exits) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      queue.push({ at: e.to, via: [...via, e] });
    }
  }
  throw new Error("校道未连通");
}
