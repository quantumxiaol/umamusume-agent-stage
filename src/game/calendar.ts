import type { Progress } from "./life";

export function clock(minute: number) {
  return [Math.floor(minute / 60) % 24, Math.floor(minute % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export interface Week {
  enrolled: boolean;
  lessons: number;
  laps: number;
  bonus: boolean;
  result: number | null;
}
export const newWeek = (): Week => ({ enrolled: false, lessons: 0, laps: 0, bonus: false, result: null });
export const weekNumber = (day: number) => Math.ceil(day / 7);
export const weekend = (day: number) => (day - 1) % 7 >= 5;
export const raceGoal = (day: number) => Math.max(34, 44 - (weekNumber(day) - 1));
export const eligible = (a: Progress) => weekend(a.day) && a.week.enrolled && a.week.result === null;

export function validWeek(w: Week) {
  return (
    w &&
    typeof w.enrolled === "boolean" &&
    typeof w.bonus === "boolean" &&
    [w.laps, w.lessons].every((n) => Number.isInteger(n) && n >= 0) &&
    (w.result === null || (Number.isFinite(w.result) && w.result > 0 && w.enrolled))
  );
}
export function recap(w: Week, day: number) {
  const result =
    w.result !== null
      ? w.result.toFixed(1) + " 秒 · " + (w.result <= raceGoal(day) ? "达标" : "完赛")
      : w.enrolled
        ? "未参赛"
        : "未报名";
  return "听课 " + w.lessons + " 次 · 跑圈 " + w.laps + " 次 · 校内赛 " + result;
}
export function weeklyGoal(a: Progress) {
  if (a.week.lessons < 2 || a.week.laps < 2 || a.week.bonus) return "";
  a.week.bonus = true;
  a.coins += 120;
  return "　周目标达成 · 金币 +120";
}
export function finishRace(a: Progress, seconds: number) {
  if (!eligible(a)) throw Error("No active entry");
  a.week.result = seconds;
  const prize = seconds <= raceGoal(a.day) ? 250 : 100;
  a.coins += prize;
  return (
    "校内赛奖金 +" +
    prize +
    " 金。" +
    recap(a.week, a.day) +
    "。下周目标 " +
    raceGoal(a.day + 7) +
    " 秒，周一重新开放报名。"
  );
}
