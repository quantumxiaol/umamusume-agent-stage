import { queueLetter } from "./letters";
import { addNote } from "./vignettes";
import { profile } from "./trainer";
import { eligible, finishRace, raceGoal, weeklyGoal } from "./calendar";
import { rememberMoment } from "./community";
import { isStudent, reserved } from "./invitations";
import { complete, roster, shareBond, studentSlot, type Progress } from "./life";
import { dist, lane, point, riverCourse, type Facing, type Point } from "./world";

export const drills = {
  pace: "匀速耐力",
  sprint: "末段冲刺",
  bend: "弯道节奏",
  race: "校内赛",
  tokyo: "东京草地赛",
  river: "河堤折返",
} as const;
export type Drill = keyof typeof drills;
type Report = { id: string; day: number; drill: Drill; seconds: number; cues: number };
export type Team = { lead: string | null; history: Report[] };
export function readTeam(t?: Team): Team {
  return {
    lead: t?.lead && isStudent(t.lead) ? t.lead : null,
    history: Array.isArray(t?.history)
      ? t.history
          .filter(
            (r) =>
              r &&
              isStudent(r.id) &&
              Number.isSafeInteger(r.day) &&
              r.day > 0 &&
              typeof r.drill === "string" &&
              Object.hasOwn(drills, r.drill) &&
              Number.isFinite(r.seconds) &&
              r.seconds > 0 &&
              Number.isInteger(r.cues) &&
              r.cues >= 0 &&
              r.cues <= 6,
          )
          .slice(-24)
      : [],
  };
}

// One continuous path, independent of the trainer's input and the display frame rate.
const track = lane();
const river = [point(54, 20), ...riverCourse];
export class Coaching {
  seconds = 0;
  index = 0;
  cues = 0;
  lastCue = -1;
  follow = true;
  pos: Point;
  facing: Facing;
  readonly course: Point[];
  readonly count: number;
  readonly cost: number;
  constructor(
    readonly id: string,
    readonly drill: Drill,
    private fitness: number,
  ) {
    const riverside = drill === "river";
    this.course = riverside ? river : [...track, track[0]!];
    this.pos = { ...this.course[0]! };
    this.count = riverside ? 3 : 6;
    this.cost = riverside ? 20 : 15;
    this.facing = riverside ? "left" : "right";
  }
  get progress() {
    return this.index / (this.course.length - 1);
  }
  get section() {
    return Math.min(this.count - 1, Math.floor(this.progress * this.count));
  }
  cue() {
    if (this.lastCue === this.section) return;
    this.lastCue = this.section;
    this.cues++;
  }
  advance(dt: number) {
    while (dt > 0 && this.index + 1 < this.course.length) {
      const p = this.course[this.index + 1]!;
      const d = dist(this.pos, p);
      const dx = p.x - this.pos.x,
        dy = p.y - this.pos.y;
      this.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
      const turn = p.x < 46 || p.x > 114;
      const pace =
        this.drill === "sprint"
          ? this.progress > 0.7
            ? 10.5
            : 7.3
          : this.drill === "bend"
            ? turn
              ? 8.8
              : 7.6
            : this.drill === "pace"
              ? 7.7
              : 8.2;
      const speed = pace + Math.min(this.fitness * 0.08, 1.8) + (this.lastCue === this.section ? 0.8 : 0);
      const elapsed = Math.min(dt, d / speed);
      this.seconds += elapsed;
      dt -= elapsed;
      if (elapsed >= d / speed) {
        this.pos = { ...p };
        this.index++;
      } else {
        this.pos.x += (dx * speed * elapsed) / d;
        this.pos.y += (dy * speed * elapsed) / d;
      }
    }
    return this.index + 1 === this.course.length;
  }
}

export function coachBlock(a: Progress, id: string, drill: Drill) {
  if (a.player !== "trainer" || !isStudent(id)) return "请先在手帐选择担当。";
  if (reserved(a, id, a.day)) return "她已经有其他约定。";
  if (a.minute >= 1370) return "今天太晚了，明天再来训练吧。";
  if (drill === "race" && !eligible(a)) return "请先为担当报名校内赛。";
  if (drill === "river" && (a.done.includes("river") || (a.outing && !a.done.includes("shared"))))
    return "请先完成野餐，每天只能指导一次折返跑。";
  if ((a.lives[id]?.stamina ?? 100) < (drill === "river" ? 20 : 15))
    return roster[id] + "的体力不足，先休息吧。";
}

export function settleCoaching(a: Progress, run: Coaching) {
  const { id, drill, seconds, cues } = run;
  const athlete = studentSlot(a, id);
  const river = drill === "river";
  const tokyo = drill === "tokyo";
  const best = tokyo ? athlete.tokyoBest : athlete.record;
  const record = !river && (!best || seconds < best);
  const gain = river || drill === "pace" ? 2 : 1;
  athlete.stamina -= run.cost;
  athlete.fitness += gain;
  if (drill === "bend") athlete.knowledge++;
  if (record && tokyo) athlete.tokyoBest = seconds;
  if (record && !tokyo) athlete.record = seconds;
  const before = a.coins;
  let result = "";
  if (river) {
    a.done.push("river");
    if (a.outing === id) {
      a.done.push("outing");
      a.outing = null;
    }
  } else if (tokyo) {
    if (!a.done.includes("tokyo")) {
      a.coins += seconds <= 45 ? 240 : 100;
      a.done.push("tokyo");
    }
  } else {
    a.week.laps++;
    a.coins += 60;
    complete(a, "practice");
    weeklyGoal(a);
    if (drill === "race") result = finishRace(a, seconds);
    if (a.plan?.id === id && a.plan.state === "ready") a.plan.state = record ? "record" : "finished";
  }
  const t = (a.trainerProfile ??= profile(a));
  if (record) {
    t.records++;
    queueLetter(a, a.day, id, "record");
  }
  if (drill === "race" && seconds <= raceGoal(a.day)) {
    t.qualified++;
    queueLetter(a, a.day, id, "race");
  }
  a.knowledge++;
  a.partners[id] = (a.partners[id] ?? 0) + 1;
  athlete.partners[a.player] = (athlete.partners[a.player] ?? 0) + 1;
  shareBond(a, id, river ? 8 : 10, 5);
  const line = drills[drill] + " · " + seconds.toFixed(2) + " 秒";
  if (a.team.history.some(r => r.day === a.day && r.id !== id)) addNote(a, a.day, "coach", id);
  a.team.history.push({ id, day: a.day, drill, seconds, cues });
  a.team.history = a.team.history.slice(-24);
  rememberMoment(a, "coaching", id, line);
  return (
    roster[id] +
    " · " +
    line +
    (record ? " · 个人新纪录" : "") +
    "。场边指令 " +
    cues +
    "/" +
    run.count +
    " 次。学员体能 +" +
    gain +
    (drill === "bend" ? "、学识 +1" : "") +
    "，体力 −" +
    run.cost +
    "。训练员学识 +1，金币 +" +
    (a.coins - before) +
    "。" +
    result
  );
}
