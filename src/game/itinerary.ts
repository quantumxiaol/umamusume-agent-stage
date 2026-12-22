import { clock, roster, type Progress, type Profile } from "./life";
import { displayName } from "./trainer";
import { activePlan } from "./friendship";
import { activities, appointments, slotFor, practiceTime, expired } from "./invitations";
import { agenda, scheduled, studentAt, type Posture } from "./schedule";
import { free, isExit } from "./navigation";
import { point, world } from "./world";
import type { Campus } from "./simulation";

// Both the directory and "next stop" use the schedule after player invitations.
export function itinerary(a: Progress, id: string) {
  const peer = a.town.walks.find((pair) => pair.includes(id))?.find((p) => p !== id);
  const base = agenda(id, a.day, a.town.walks, a.town.life);
  let slots = base.map((s) =>
    peer && s === base.at(-2) && !s.period ? { ...s, label: "约" + roster[peer] + "散步" } : s,
  );
  for (const p of [a, ...Object.values(a.lives)]) {
    for (const event of appointments(p, a.day)) {
      if (event.day !== a.day || (event.id !== id && p.player !== id)) continue;
      const { start, end, place, pos, title } = slotFor(event);
      const partner = p.player === id ? event.id : p.player;
      slots = slots.flatMap((s) =>
        s.leave < start || s.at >= end
          ? [s]
          : [
              ...(s.at < start ? [{ ...s, leave: start - 1 }] : []),
              ...(s.leave >= end ? [{ ...s, at: end }] : []),
            ],
      );
      slots.push({ at: start, leave: end - 1, place, pos, label: "和" + displayName(a, partner) + " · " + title });
    }
  }
  return slots.sort((x, y) => x.at - y.at);
}

// Resolve appointments before sampling the base timetable, including commitments
// owned by a parked save. Spectating never borrows the active player's coordinates.
export function position(g: Campus, id: string, profiles: Profile[]): Posture {
  const a = g.a;
  const run = g.coaching;
  if (run?.id === id)
    return { place: a.place, pos: run.pos, facing: run.facing, moving: true, label: "训练员指导中" };
  const member = g.companion(id);
  if (member)
    return {
      place: a.place,
      pos: point(member.x, member.y),
      facing: member.facing,
      moving: member.moving,
      label: "和" + displayName(a) + "同行至 " + clock(member.until),
    };
  const state = studentAt(id, a.minute, a.day, a.town.walks, a.town.life);
  for (const p of profiles) {
    const practice = activePlan(p);
    if (
      practice &&
      (practice.id === id || p.player === id) &&
      a.minute >= practiceTime(practice).start &&
      a.minute < practiceTime(practice).end
    ) {
      const pos =
        scheduled.includes(id) && state.place === "training_ground" && !state.moving
          ? state.pos
          : point(p.player === id ? 84 : 80, 78);
      return { place: "training_ground", pos, moving: false, facing: "down", label: "约好在看台合练" };
    }
    if (p.player !== id && p.outing !== id && !p.bookings.some((b) => b.id === id)) continue;
    const date = p.bookings.find((b) => b.day === a.day && a.minute >= slotFor(b).start && !expired(a, b));
    if (
      (date?.together && (date.id === id || p.player === id)) ||
      (!date && p.outing && (p.outing === id || p.player === id))
    ) {
      const home = date?.kind === "home";
      const shopping = date?.kind === "shopping";
      const areas = shopping ? ["shopping_street", "bakery_shop"] : ["station", "park", "riverbank"];
      const label = home ? activities.home.title : shopping ? activities.shopping.title : "周末同行";
      if (home || areas.includes(p.place)) {
        const { x, y } = p.pos;
        const zone = world[p.place];
        const pos =
          id === p.player
            ? p.pos
            : ([
                point(x - 1.65, y + 0.4),
                point(x + 1.65, y + 0.4),
                point(x, y + 1.5),
                point(x, y - 1.5),
              ].find((t) => free(zone, t.x, t.y) && !zone.exits.some((e) => isExit(e, t))) ?? p.pos);
        return { place: p.place, pos, facing: p.facing, moving: p === a && g.moving, label };
      }
      if (!shopping)
        return { place: "station", pos: point(38, 25), facing: p.facing, moving: false, label };
    }
    if (date && (date.id === id || p.player === id)) {
      const slot = slotFor(date);
      return {
        place: slot.place,
        pos: point(slot.pos.x + (id === p.player ? 2 : 0), slot.pos.y),
        facing: "down",
        moving: false,
        label: slot.title,
      };
    }
  }
  const peer = a.town.walks.find((pair) => pair.includes(id))?.find((w) => w !== id);
  if (peer && !state.moving && (peer !== a.player || g.observing)) {
    const walking = (who: string) => {
      const slot = agenda(who, a.day, a.town.walks, a.town.life).at(-2)!;
      return !slot.period && slot.place === state.place && slot.at <= a.minute && a.minute <= slot.leave;
    };
    if (walking(id) && walking(peer)) state.label = "和" + roster[peer] + "散步";
  }
  if (g.speed === 0) state.moving = false;
  return state;
}
