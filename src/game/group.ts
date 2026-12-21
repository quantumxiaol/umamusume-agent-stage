import { freeUntil } from "./company";
import { attend } from "./pastimes";
import { advanceCommunity, rememberMoment } from "./community";
import { scenes } from "./dates";
import { activities, canParticipate } from "./invitations";
import { clock, roster, studentSlot, type Progress } from "./life";
import { dist } from "./world";

export const groupActivities = [
  "meal",
  "coffee",
  "study",
  "research",
  "stroll",
  "prayer",
  "review",
  "spectate",
  "swim",
  "strength",
] as const;
export type GroupActivity = (typeof groupActivities)[number];
export const isGroupActivity = (kind: unknown): kind is GroupActivity =>
  groupActivities.some((k) => k === kind);
export function groupDetails(a: Progress, kind: GroupActivity) {
  const scene = scenes[kind]!;
  const cost = (scene.price ?? 0) * (1 + a.companions.length);
  const trainee = (scene.energy ?? 0) < 0 && a.player === "trainer";
  const effects = scene.study
    ? "学识 +" + scene.study
    : trainee
      ? "指导 · 学员体力 " + scene.energy
      : scene.energy
        ? "体力 " + (scene.energy > 0 ? "+" : "") + scene.energy
        : "共同许愿";
  return {
    scene,
    cost,
    trainee,
    note: scene.minutes + " 分钟 · " + (cost ? "请客共 " + cost + " 金 · " : "") + effects,
  };
}

export function groupBlock(a: Progress, kind: GroupActivity) {
  if (!canParticipate(a.player, kind)) return "教职员不参加训练。";
  if (!a.companions.length) return "请先邀请一位同伴。";
  if (a.done.includes("group:" + kind)) return "今天已经一起参加过这项活动了。";
  const { scene, cost, trainee } = groupDetails(a, kind);
  if (cost > a.coins) return "还差 " + (cost - a.coins) + " 金。";
  if (!trainee && a.stamina + (scene.energy ?? 0) < 0) return "体力不足，先休息一会儿吧。";
  for (const { id } of a.companions) {
    const end = freeUntil(a, id);
    if (a.minute + scene.minutes > end) return roster[id] + " 在 " + clock(end) + " 有安排，来不及完成活动。";
    if ((a.lives[id]?.stamina ?? 100) + (scene.energy ?? 0) < 0)
      return roster[id] + " 体力不足，先休息一会儿吧。";
  }
}

export function groupActivity(a: Progress, kind: GroupActivity) {
  const place = activities[kind];
  if (a.place !== place.place || dist(a.pos, place.pos) > 2) return "还没到集合地点。";
  const error = groupBlock(a, kind);
  if (error) return error;
  const { scene, cost } = groupDetails(a, kind);
  a.coins -= cost;
  a.minute += scene.minutes;
  advanceCommunity(a);
  a.done.push("group:" + kind);
  const ids = a.companions.map((m) => m.id);
  for (const id of [a.player, ...ids]) {
    attend(a.town.life, id, kind);
    const p = id === a.player ? a : studentSlot(a, id);
    const energy = scene.energy ?? 0;
    if (energy < 0 && id === "trainer") p.knowledge++;
    else {
      p.stamina = Math.min(100, p.stamina + energy);
      if (energy < 0) p.fitness += 2;
      p.knowledge += scene.study ?? 0;
    }
    if (id !== a.player) {
      a.hearts[id] = Math.min(100, (a.hearts[id] ?? 0) + 4);
      p.hearts[a.player] = Math.min(100, (p.hearts[a.player] ?? 0) + 4);
      const peers = ids.filter((other) => other !== id);
      rememberMoment(
        a,
        "activity",
        id,
        place.title +
          (peers.length ? "（同行还有" + peers.map((other) => roster[other]).join("、") + "）" : ""),
      );
    }
  }
  return place.title + " · 同伴好感各 +4 · 已存入共同回忆";
}
