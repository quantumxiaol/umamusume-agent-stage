import type { Profile, Progress } from "./life";
import { isStudent } from "./roles";

export const looks = { trainer: "经典 · T", "trainer-man": "形象 A · 男训练员", "trainer-woman": "形象 B · 女训练员" };
export type Look = keyof typeof looks;
export const ranks = ["见习训练员", "正规训练员", "资深训练员", "特级训练员"] as const;
export const criteria = [
  "学识 10 · 指导 5 次 · 体能 3",
  "学识 25 · 指导 15 次 · 体能 8 · 3 名学生好感达 40",
  "学识 45 · 指导 30 次 · 破纪录或校内赛达标共 5 次 · 8 名学生好感达 60",
];
export type Trainer = {
  name: string; policy: string; look: Look;
  records: number; qualified: number; days: number; notified: number;
};

export function profile(p: Profile): Trainer {
  return p.trainerProfile ?? {
    name: "训练员", policy: "", look: "trainer", records: 0, qualified: 0, days: 0, notified: 0,
  };
}
export function validTrainer(p: Profile) {
  const t = p.trainerProfile;
  return t && p.player === "trainer" && typeof t.name === "string" && !!t.name.trim() &&
    [...t.name].length <= 12 && typeof t.policy === "string" && [...t.policy].length <= 60 &&
    typeof t.look === "string" && Object.hasOwn(looks, t.look) && t.notified <= 3 &&
    [t.records, t.qualified, t.days, t.notified].every((n) => Number.isSafeInteger(n) && n >= 0);
}
export function editTrainer(a: Progress, name: string, policy: string, look: string) {
  const card = { ...profile(a), name: name.trim() || "训练员", policy: policy.trim(), look: look as Look };
  if (!validTrainer({ ...a, trainerProfile: card })) return false;
  a.trainerProfile = card;
  return true;
}

export const coached = (p: Profile) => Object.entries(p.partners)
  .reduce((n, [id, count]) => n + (isStudent(id) ? count : 0), 0);

export function rank(p: Profile) {
  if (p.player !== "trainer") return 0;
  const n = coached(p);
  const friends = (threshold: number) => Object.entries(p.hearts)
    .filter(([id, value]) => isStudent(id) && value >= threshold).length;
  const t = profile(p);
  if (p.knowledge >= 45 && n >= 30 && t.records + t.qualified >= 5 && friends(60) >= 8) return 3;
  if (p.knowledge >= 25 && n >= 15 && p.fitness >= 8 && friends(40) >= 3) return 2;
  return Number(p.knowledge >= 10 && n >= 5 && p.fitness >= 3);
}

export function jog(a: Progress) {
  if (a.player !== "trainer" || !["training_ground", "riverbank"].includes(a.place)) return "请到训练场或河堤。";
  if (a.done.includes("jog")) return "今天已经慢跑过了。";
  if (a.stamina < 15 || a.minute + 25 >= 1440) return "慢跑需要 15 点体力和 25 分钟。";
  a.minute += 25;
  a.stamina -= 15;
  a.fitness++;
  a.done.push("jog");
  return "慢跑 25 分钟 · 体力 −15 · 自身体能 +1";
}

export function salute(a: Progress, id: string) {
  if (a.player !== "trainer" || !isStudent(id)) return "";
  const coachedYesterday = a.team.history.some((r) => r.day === a.day - 1 && r.id === id);
  if (!coachedYesterday && (a.hearts[id] ?? 0) < 40) return "";
  const t = profile(a), level = rank(a);
  const name = t.name === "训练员" && level ? ranks[level] : t.name;
  if (coachedYesterday) return name + "，谢谢昨天的指导！";
  return (a.minute < 660 ? "早上好" : a.minute < 1080 ? "你好" : "晚上好") + "，" + name + "！";
}
