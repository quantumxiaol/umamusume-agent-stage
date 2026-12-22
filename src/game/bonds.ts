import type { Profile } from "./life";
import { isStudent, type StudentId } from "./roles";

export const milestones = [5, 50, 80, 100] as const;
export type Choice = 0 | 1;
export type Bookmark = { days: number[]; choice?: Choice };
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
    const { days, choice } = record;
    if (
      !Array.isArray(days) || days.length < 1 || days.length > milestones.length ||
      !days.every((d, i) => Number.isSafeInteger(d) && d > 0 && d <= day && (!i || d >= days[i - 1]!)) ||
      (days.length === 1 ? choice !== undefined : choice !== 0 && choice !== 1) ||
      !((a.hearts[id] ?? 0) >= milestones[days.length - 1]!)
    ) continue;
    (a.stories ??= {})[id] = choice === undefined ? { days } : { days, choice };
  }
}
