import type { Progress } from "./life";
import { meetEnd, meetStart, scheduled, studentAt } from "./schedule";

export type DatePlan = { id: string; state: "accepted" | "ready" | "record" | "finished" | "declined" };
export type Memory = { id: string; result: "record" | "finished" | "missed"; day: number };

export function validSocial(a: Progress) {
  const p = a.plan,
    m = a.memory;
  return (
    (!p ||
      (scheduled.includes(p.id) &&
        ["accepted", "ready", "record", "finished", "declined"].includes(p.state))) &&
    (!m ||
      (scheduled.includes(m.id) &&
        ["record", "finished", "missed"].includes(m.result) &&
        Number.isInteger(m.day) &&
        m.day > 0 &&
        m.day < a.day))
  );
}
export function inviting(a: Progress, id: string) {
  return (
    !a.outing &&
    !a.plan &&
    a.minute < 870 &&
    id !== a.player &&
    scheduled.includes(id) &&
    !studentAt(id, a.minute).moving
  );
}
export function activePlan(a: Progress) {
  return a.plan && (a.plan.state === "accepted" || a.plan.state === "ready") ? a.plan : null;
}
export function remember(a: Progress) {
  const p = a.plan;
  if (p && p.state !== "declined") {
    a.memory = {
      id: p.id,
      day: a.day,
      result: p.state === "record" || p.state === "finished" ? p.state : "missed",
    };
  }
  a.plan = null;
}
export function recollection(a: Progress, id: string) {
  const m = a.memory;
  if (!m || m.id !== id || m.day !== a.day - 1) return "";
  return {
    record: "昨天最后那段冲刺很漂亮，新的纪录要好好记下来。",
    finished: "昨天一起听着脚步声跑，连逆风的弯道都轻松了些。",
    missed: "昨天没能一起跑，没关系，我们可以再约。",
  }[m.result];
}
export function rendezvous(a: Progress, id: string) {
  return (
    activePlan(a)?.id === id &&
    a.minute >= meetStart &&
    a.minute < meetEnd &&
    a.place === "training_ground" &&
    id !== a.player
  );
}
