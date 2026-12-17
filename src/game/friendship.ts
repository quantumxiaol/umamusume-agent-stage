import type { Profile, Progress } from "./life";
import { practiceTime, type TimeSlot, canPractice, isStudent, promisedPractice } from "./invitations";
import { scheduled } from "./schedule";

export type DatePlan = TimeSlot & {
  id: string;
  state: "accepted" | "ready" | "record" | "finished" | "declined";
};
export type Memory = { id: string; result: "record" | "finished" | "missed"; day: number };

export function validSocial(a: Progress) {
  const p = a.plan,
    m = a.memory;
  return (
    (!p ||
      (isStudent(p.id) &&
        p.id !== a.player &&
        ((p.start === undefined && p.end === undefined) ||
          (Number.isInteger(p.start) &&
            Number.isInteger(p.end) &&
            p.start! >= 420 &&
            p.end! <= 1439 &&
            p.end! - p.start! >= 30)) &&
        ["accepted", "ready", "record", "finished", "declined"].includes(p.state))) &&
    (!m ||
      (isStudent(m.id) &&
        ["record", "finished", "missed"].includes(m.result) &&
        Number.isInteger(m.day) &&
        m.day > 0 &&
        m.day < a.day))
  );
}
export function inviting(a: Progress, id: string) {
  return scheduled.includes(id) && canPractice(a, id);
}
export const activePlan = promisedPractice;
export function remember(a: Profile, day: number) {
  const p = a.plan;
  if (p && p.state !== "declined") {
    a.memory = {
      id: p.id,
      day,
      result: p.state === "record" || p.state === "finished" ? p.state : "missed",
    };
  }
  a.plan = null;
}
export function recollection(a: Progress, id: string) {
  const m = a.memory;
  if (!m || m.id !== id || m.day !== a.day - 1) return "";
  if (a.player === "trainer")
    return m.result === "missed"
      ? "昨天没能等到您，今天再约吧。"
      : m.result === "record"
        ? "昨天在您的指导下刷新了纪录！"
        : "昨天您在场边提醒的配速，我记住了。";
  return {
    record: "昨天最后那段冲刺很漂亮，新的纪录要好好记下来。",
    finished: "昨天一起听着脚步声跑，连逆风的弯道都轻松了些。",
    missed: "昨天没能一起跑，没关系，我们可以再约。",
  }[m.result];
}
export function rendezvous(a: Progress, id: string) {
  return (
    activePlan(a)?.id === id &&
    a.minute >= practiceTime(a.plan).start &&
    a.minute < practiceTime(a.plan).end &&
    a.place === "training_ground" &&
    id !== a.player
  );
}
