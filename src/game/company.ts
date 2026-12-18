import { appointments, isStudent, slotFor } from "./invitations";
import type { Progress } from "./life";
import { free, isExit, path } from "./navigation";
import { agenda } from "./schedule";
import { dist, point, round, world, type Facing, type Point, type Zone } from "./world";

export type Companion = Point & {
  id: string;
  joined: number;
  until: number;
  facing: Facing;
  moving: boolean;
  distance: number;
};
export const maxCompany = 3;

export function companyIntent(text: string) {
  if (/结束同行|不用跟|不必跟|别跟|不要跟|停止跟|先回去|就到这[里儿]|各走各的|解散/.test(text)) return "stop";
  if (
    !/明天|后天|改天|周[一二三四五六日天末]|下周|等会|不要|不用|不想|取消|[一二两三四五六七八九十\d][点时]|\d[:：]\d/.test(
      text,
    ) &&
    /跟(?:着)?我(?:走|来|去|一起|吧|[，。！？,!?]|$)|和我一起走|我带你去|陪我走|随我来|一起同行|结伴同行/.test(
      text,
    )
  )
    return "follow";
}

// A temporary walk can use free time, never a class, an accepted date or curfew.
// Consider the player's appointments too, including when another save owns the date.
export function freeUntil(a: Progress, id: string) {
  let until = 1440;
  const reserve = (start: number, end: number) => {
    if (end > a.minute) until = Math.min(until, start);
  };
  for (const p of [a, ...Object.values(a.lives)]) {
    if (p.outing && [p.player, p.outing].some((who) => who === id || who === a.player)) return 0;
    for (const b of appointments(p, a.day)) {
      if (b.day !== a.day || ![p.player, b.id].some((who) => who === id || who === a.player)) continue;
      const { start, end } = slotFor(b);
      reserve(start, end);
    }
  }
  const slots = agenda(id, a.day, a.town.walks, a.town.life);
  const stroll = a.town.walks.some((pair) => pair.includes(id)) ? slots.at(-2) : undefined;
  for (const s of slots) {
    if (s.fixed || s === stroll) reserve(s.at, s.leave + 1);
  }
  return until;
}

export function readCompany(a: Progress, raw: unknown): Companion[] {
  const group: Companion[] = [];
  if (!Array.isArray(raw)) return group;
  const z = world[a.place];
  for (const m of raw) {
    if (
      !m ||
      !isStudent(m.id) ||
      m.id === a.player ||
      group.some((c) => c.id === m.id) ||
      !Number.isFinite(m.joined) ||
      m.joined < 0 ||
      m.joined > a.minute ||
      !Number.isInteger(m.distance) ||
      m.distance < 1 ||
      m.distance > 4 ||
      !["up", "down", "left", "right"].includes(m.facing) ||
      !Number.isFinite(m.x) ||
      !Number.isFinite(m.y) ||
      !free(z, m.x, m.y) ||
      z.exits.some((e) => isExit(e, m))
    )
      continue;
    const until = freeUntil(a, m.id);
    if (until <= a.minute || !Number.isInteger(m.until) || m.until <= a.minute) continue;
    const { x, y, id, joined, distance, facing } = m;
    group.push({ x, y, id, joined, distance, facing, moving: false, until });
    if (group.length === maxCompany) break;
  }
  return group;
}

// Walk on the same navigation grid as the player. Only feet and membership
// persist. Rebuild a short route after reloading, a conversation or a portal.
export class Formation {
  private trails = new Map<string, Point[]>();
  private standing = false;
  clear() {
    this.standing = false;
    this.trails.clear();
  }

  arrive(a: Progress) {
    this.clear();
    const zone = world[a.place],
      occupied = [a.pos];
    for (const member of a.companions) {
      const space = (gap: number) =>
        path(
          zone,
          a.pos,
          a.pos,
          8,
          undefined,
          (p) => occupied.every((q) => dist(q, p) >= gap) && !zone.exits.some((e) => isExit(e, p)),
        );
      const tile = (space(2) ?? space(1))?.at(-1) ?? a.pos;
      Object.assign(member, { x: tile.x, y: tile.y, moving: false, facing: a.facing });
      occupied.push(member);
    }
  }
  march(a: Progress, dt: number, moving: boolean, others: Point[]) {
    // On stopping, spread out beside the player. Sprites are much taller than
    // their footprint, so reserve extra vertical space and avoid bystanders.
    const zone = world[a.place];
    if (moving && this.standing) this.clear();
    if (!moving && !this.standing) {
      this.standing = true;
      const occupied = [a.pos, ...others];
      for (const member of a.companions) {
        const space = (vertical: number, clearView = false) =>
          path(
            zone,
            a.pos,
            a.pos,
            5,
            undefined,
            (p) =>
              (!clearView ||
                !zone.props.some(
                  (item) => item.y > p.y && item.y - p.y <= 4 && Math.abs(item.x - p.x) < item.width / 2 + 1,
                )) &&
              occupied.every((q) => Math.abs(p.x - q.x) >= 2 || Math.abs(p.y - q.y) >= vertical) &&
              !zone.exits.some((e) => isExit(e, p)),
          );
        const goal = (space(4.5, true) ?? space(4.5) ?? space(2))?.at(-1) ?? round(a.pos);
        occupied.push(goal);
        this.trails.set(member.id, path(zone, member, goal) ?? []);
      }
    }
    let leader = a.pos;
    for (const member of a.companions) {
      if (this.standing) {
        this.move(zone, member, this.trails.get(member.id)!, dt * 8);
        if (!member.moving)
          member.facing = member.x < a.pos.x ? "right" : member.x > a.pos.x ? "left" : a.facing;
      } else this.follow(zone, member, leader, dt);
      leader = member;
    }
  }
  private follow(zone: Zone, member: Companion, leader: Point, dt: number) {
    let trail = this.trails.get(member.id);
    const goal = round(leader);
    if (!trail) {
      trail = path(zone, member, goal) ?? [];
      this.trails.set(member.id, trail);
    }
    const tail = trail.at(-1) ?? round(member);
    if (dist(tail, goal) > 0) {
      // Rounding while sliding along a wall can skip a corner. Path the
      // missing link rather than cutting through the wall.
      const extra = path(zone, tail, goal);
      if (extra) trail.push(...extra);
    }
    let length = 0,
      prev: Point = member;
    for (const step of trail) {
      length += dist(prev, step);
      prev = step;
    }
    this.move(zone, member, trail, Math.min(dt * 11, length - member.distance));
  }
  private move(zone: Zone, member: Companion, trail: Point[], budget: number) {
    member.moving = false;
    while (trail.length && budget > 0.0001) {
      const step = trail[0]!,
        d = dist(member, step);
      if (d < 0.0001) {
        trail.shift();
        continue;
      }
      const dx = step.x - member.x,
        dy = step.y - member.y,
        n = Math.min(budget, d);
      member.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      const next = point(member.x + (dx * n) / d, member.y + (dy * n) / d);
      if (!free(zone, next.x, next.y) || zone.exits.some((e) => isExit(e, next))) {
        trail.length = 0;
        break;
      }
      Object.assign(member, next);
      member.moving = true;
      budget -= n;
      if (n === d) trail.shift();
    }
  }
}
