import { freeTime } from "../game/autonomy";
import { liveMeeting } from "../game/community";
import { isRoom, occupants } from "../game/dorms";
import { residents } from "../game/residents";
import type { Campus } from "../game/simulation";
import { bedside, dist, world, type Facing, type Place, type Point } from "../game/world";
import type { Motion } from "./animation";

// Offset the 12-second idle cycle so classmates with equally long names don't
// all blink, turn a page or twitch their ears at exactly the same instant.
const offsets = new Map(residents.map((id, i) => [id, (12 * i) / residents.length]));
export function motionTime(id: string, seconds: number) {
  return seconds + (offsets.get(id) ?? 0);
}

export function bedPosition(room: Place, id: string, pos: Point) {
  if (!isRoom(room)) return;
  const side = occupants(room).findIndex((student) => student === id);
  if (side < 0 || dist(pos, bedside(side)) > 0.8) return;
  const bed = world[room].props.find((p) => p.kind === (side === 0 ? "bedLeft" : "bedRight"));
  if (bed) return { x: bed.x, y: bed.y - 4 };
}

// This only samples the simulation. A pose never advances the clock, allocates
// a bed, moves a walker or writes an extra event into the character's diary.
export function posture(
  game: Campus,
  place: Place,
  id: string,
  pos: Point,
  face: Facing,
  moving: boolean,
  player: boolean,
  t: number,
): Motion | undefined {
  const a = game.a;
  if (moving) {
    const running = player ? game.sprint : game.coaching?.id === id || game.lap?.partner === id;
    return running ? "run" : undefined;
  }
  const latest = a.town.books[id]?.events.at(-1);
  if (
    latest &&
    latest.place === place &&
    latest.day === a.day &&
    a.minute >= latest.minute &&
    a.minute - latest.minute < 4
  ) {
    switch (latest.kind) {
      case "activity":
        if (place === "library" || place === "clubroom") return "read";
        if (place === "cafeteria" || place === "bakery_shop") return "eat";
        break;
      case "gift":
        return "happy";
      case "missed":
        return "sad";
      case "lot":
        return "surprised";
      case "practice":
      case "coaching":
        return "happy";
      case "meal":
      case "picnic":
        return "eat";
      case "lesson":
      case "research":
        return "read";
    }
  }
  if (!player) {
    if (game.stageFocus?.id === id || (typeof game.page === "object" && game.page?.contact?.id === id))
      return "talk";
    const m = liveMeeting(a, id);
    if (m && m.place === place && m.pair[(a.minute - m.minute) % 8 < 4 ? 0 : 1] === id) return "talk";
    if (!game.companion(id)) {
      if (a.minute >= 1360 && bedPosition(place, id, pos)) return "sleep";
      const plan = freeTime(a, id);
      if (plan?.active && plan.slot.place === place && dist(pos, plan.slot.pos) < 1) {
        switch (plan.choice.kind) {
          case "study":
          case "tactics":
            return "read";
          case "meal":
          case "bread":
          case "bento":
          case "sandwich":
            return "eat";
          case "rest":
          case "fountain":
          case "park":
            return "sit";
        }
      }
      if (place === "library" || place === "classroom") return "read";
      if (place === "cafeteria") return "eat";
    }
  }
  // Never turn a player around just to blink or twitch an ear.
  if (face !== "down") return;
  const mood = a.town.life.needs[id]?.mood;
  if (t % 12 < 1.25 && mood !== undefined) {
    if (mood < 25) return "angry";
    if (mood < 48) return "sad";
    if (mood >= 92) return "happy";
  }
  if (t % 4 < 0.3) return "blink";
  if (t % 12 >= 6 && t % 12 < 6.65) return "ear_twitch";
  if (t % 12 >= 9 && t % 12 < 11) return "tail_sway";
}
