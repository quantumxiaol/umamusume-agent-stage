import type { Profile, Progress } from "./life";
import { isLook, isStudent, roster, type Look } from "./roles";

export const genders = { unspecified: "未填写", male: "男", female: "女" };
export const ages = {
  unspecified: "未填写", "18-24": "18–24 岁", "25-29": "25–29 岁",
  "30-39": "30–39 岁", "40-49": "40–49 岁", "50+": "50 岁及以上",
};
export const bioLimit = 120;
export const ranks = ["见习训练员", "正规训练员", "资深训练员", "特级训练员"] as const;
export const criteria = [
  "学识 10 · 指导 5 次 · 体能 3",
  "学识 25 · 指导 15 次 · 体能 8 · 3 名学生好感达 40",
  "学识 45 · 指导 30 次 · 体能 8 · 破纪录或校内赛达标共 5 次 · 8 名学生好感达 60",
];
export type Trainer = {
  name: string; gender: keyof typeof genders; ageGroup: keyof typeof ages; look: Look; bio: string;
  records: number; qualified: number; days: number; notified: number;
};

export function profile(p: Profile): Trainer {
  return p.trainerProfile ?? {
    name: "训练员", gender: "unspecified", ageGroup: "unspecified", look: "trainer", bio: "",
    records: 0, qualified: 0, days: 0, notified: 0,
  };
}

export function displayName(a: Progress, id = a.player) {
  if (id !== "trainer") return roster[id]!;
  const slot = a.player === id ? a : a.lives[id];
  return slot?.trainerProfile?.name ?? roster.trainer!;
}

// V2 had no gender or age fields. Leave both unspecified regardless of the saved appearance.
type LegacyTrainer = Omit<Trainer, "gender" | "ageGroup" | "bio"> & { policy: string };
export function migrateTrainer(p: { player: string; trainerProfile?: Trainer | LegacyTrainer }) {
  const old = p.trainerProfile;
  if (p.player !== "trainer" || !old || typeof old !== "object" || !("policy" in old) ||
      typeof old.policy !== "string" || [...old.policy].length > 60 ||
      "gender" in old || "ageGroup" in old || "bio" in old) return;
  const { policy, ...fields } = old;
  p.trainerProfile = { ...fields, gender: "unspecified", ageGroup: "unspecified", bio: policy };
}

const singleLine = (name: string) => name.replace(/[\r\n\t\u2028\u2029]/g, " ").trim();

export function readTrainer(p: Profile) {
  migrateTrainer(p);
  // Old automatic saves may have pasted whitespace. Preserve the career
  // counters. Manual imports still require an unchanged round trip.
  const t = p.trainerProfile;
  if (typeof t?.name === "string") t.name = singleLine(t.name);
  if (!validTrainer(p)) delete p.trainerProfile;
}

export function validTrainer(p: Profile) {
  const t = p.trainerProfile;
  return t && p.player === "trainer" && typeof t.name === "string" && !!t.name &&
    t.name === singleLine(t.name) && [...t.name].length <= 12 &&
    typeof t.bio === "string" && [...t.bio].length <= bioLimit &&
    typeof t.gender === "string" && Object.hasOwn(genders, t.gender) &&
    typeof t.ageGroup === "string" && Object.hasOwn(ages, t.ageGroup) &&
    !("policy" in t) &&
    isLook(t.look) && t.notified <= 3 &&
    [t.records, t.qualified, t.days, t.notified].every((n) => Number.isSafeInteger(n) && n >= 0);
}
type CardFields = Record<"name" | "gender" | "ageGroup" | "look" | "bio", string>;
export function editTrainer(a: Progress, fields: CardFields) {
  const card: Trainer = {
    ...profile(a), name: fields.name.trim() || "训练员", bio: fields.bio.trim(),
    gender: fields.gender as Trainer["gender"], ageGroup: fields.ageGroup as Trainer["ageGroup"],
    look: fields.look as Look,
  };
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
  if (p.knowledge < 10 || n < 5 || p.fitness < 3) return 0;
  if (p.knowledge < 25 || n < 15 || p.fitness < 8 || friends(40) < 3) return 1;
  const t = profile(p);
  return p.knowledge >= 45 && n >= 30 && t.records + t.qualified >= 5 && friends(60) >= 8 ? 3 : 2;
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
