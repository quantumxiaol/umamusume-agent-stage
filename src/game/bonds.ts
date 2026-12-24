import type { Profile } from "./life";
import { isStudent, type StudentId } from "./roles";

export const milestones = [5, 50, 80, 100] as const;
// Story 2 spans the visit and the reply. Collecting the album unlocks 3 and 4 together.
export const storyActions = ["翻开故事 1", "前往寻访", "查看回应", "收藏纪念册"] as const;
export const storyNotes = [storyActions[0], "故事 2 · 选择", "故事 2 · 回顾选择", storyActions[3]] as const;
export type Choice = 0 | 1 | 2;
export const isChoice = (value: unknown): value is Choice => value === 0 || value === 1 || value === 2;
// Choices in the original 2.7 preview belonged to unrelated stories. Keep
// their dates, but let the player choose again instead of misattributing them.
export type Bookmark = { days: number[]; choice?: Choice; event?: "newYear" };
export type Album = Partial<Record<StudentId, Bookmark>>;

export function chapterIndex(a: Profile, id: StudentId) {
  return a.stories?.[id]?.days.length ?? 0;
}

export function collection(a: Profile) {
  return Object.values(a.stories ?? {}).filter((record) => record.days.length === milestones.length).length;
}

// Absence is the V2.6 save format. A damaged bookmark cannot discard another
// character's progress, or inject dialogue/HTML into a story.
export function readAlbum(a: Profile, day: number) {
  const entries = a.stories;
  if (entries === undefined) return;
  delete a.stories;
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) return;
  for (const [id, record] of Object.entries(entries)) {
    if (!isStudent(id) || id === a.player || !record || typeof record !== "object") continue;
    const { days, choice, event } = record;
    if (
      !Array.isArray(days) || days.length < 1 || days.length > milestones.length ||
      !days.every((d, i) => Number.isSafeInteger(d) && d > 0 && d <= day && (!i || d >= days[i - 1]!)) ||
      (event !== undefined && event !== "newYear") ||
      (days.length === 1 ? choice !== undefined || event !== undefined :
        !isChoice(choice) || (event === undefined && choice === 2)) ||
      !((a.hearts[id] ?? 0) >= milestones[days.length - 1]!)
    ) continue;
    (a.stories ??= {})[id] = { days, ...(choice !== undefined ? { choice } : {}), ...(event ? { event } : {}) };
  }
}

declare const __BOND_INDEX__: Record<StudentId, [string, string, string, string]>;

export function storyContext(a: Profile, id: string) {
  if (!isStudent(id)) return "";
  const mark = a.stories?.[id];
  if (!mark) return "";
  const [title, ...choices] = __BOND_INDEX__[id];
  let text = "已一起读过《" + title + "》的故事 1。";
  if (mark.event && mark.choice !== undefined) {
    text += mark.days.length === 2 ? "玩家独自寻访，尚未分享故事 2 的选择。" :
      "一起读过故事 2 的回应，训练员当时选择了" + JSON.stringify(choices[mark.choice]) + "。";
  }
  if (mark.days.length === 4) text += "已收藏纪念册，解锁了故事 3 和故事 4。";
  return text;
}

export function storyLabel(a: Profile, id: StudentId) {
  const index = chapterIndex(a, id);
  const goal = milestones[index];
  const next = index >= 2 && !a.stories?.[id]?.event ? "补选回答" :
    goal === undefined ? "★ 已收藏" :
    (a.hearts[id] ?? 0) < goal ? "♥ " + goal + " 解锁" : storyActions[index];
  return "羁绊故事 · " + next;
}
