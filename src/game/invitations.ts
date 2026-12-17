import { clock, weekend } from "./calendar";
import type { Profile, Progress } from "./life";
import { meetEnd, meetStart, scheduled, studentAt } from "./schedule";
import students from "./students.json";
import { point } from "./world";

export const activities = {
  practice: {
    title: "放学后合练", location: "训练场看台", place: "training_ground",
    start: meetStart, end: meetEnd, pos: point(80, 78), note: "起跑时消耗 15 体力",
  },
  picnic: {
    title: "周末野餐", location: "滑梯公园花亭", place: "park",
    start: 600, end: 900, pos: point(45, 25), note: "分享时需要 1 份训练便当",
  },
  shopping: {
    title: "一起逛街", location: "商店街 · 晴见花铺", place: "shopping_street",
    start: 960, end: 1200, pos: point(32, 23), note: "从花铺逛到咖啡小站，无需消费",
  },
} as const;

export type Activity = keyof typeof activities;
export type Invitation = { kind: Activity; id: string; day: number };
export type Booking = { kind: "picnic" | "shopping"; id: string; day: number; together: boolean };
export const isStudent = (id: string) => typeof id === "string" && Object.hasOwn(students, id);
export const isActivity = (key: unknown): key is Activity =>
  typeof key === "string" && Object.hasOwn(activities, key);
export const promisedPractice = (a: Profile) =>
  a.plan && (a.plan.state === "accepted" || a.plan.state === "ready") ? a.plan : null;

export function when(day: number, invitation: Invitation) {
  const slot = activities[invitation.kind];
  const date = day === invitation.day ? "今天" : day + 1 === invitation.day ? "明天" : "春 " + invitation.day + " 日";
  return date + "（周" + "一二三四五六日"[(invitation.day - 1) % 7] + "）" + clock(slot.start) + "–" + clock(slot.end);
}
export function summary(day: number, invitation: Invitation) {
  const slot = activities[invitation.kind];
  return slot.title + " · " + when(day, invitation) + " · " + slot.location;
}

export function expired(a: Progress, b: Invitation) {
  return b.day < a.day || (b.day === a.day && a.minute >= activities[b.kind].end);
}

export function bookingToday(a: Progress) {
  return a.bookings.find((b) => b.day === a.day && !expired(a, b));
}

export function meetingNow(a: Progress) {
  const b = bookingToday(a);
  return b && a.minute >= activities[b.kind].start ? b : null;
}

export function validBookings(a: Progress) {
  const dates = a.bookings;
  if (!Array.isArray(dates) || dates.length > 2 ||
      new Set(dates.map((b) => b.kind)).size !== dates.length ||
      new Set(dates.map((b) => b.day)).size !== dates.length) return false;
  return dates.every((b) =>
    (b.kind === "picnic" || b.kind === "shopping") &&
    isStudent(b.id) && typeof b.together === "boolean" &&
    Number.isInteger(b.day) && b.day >= a.day && b.day <= a.day + 7 &&
    (b.kind === "picnic" ? weekend(b.day) && !b.together :
      b.day === a.day && (!b.together || a.minute >= activities.shopping.start)) &&
    (expired(a, b) || (b.id !== a.player && (b.day !== a.day || (!promisedPractice(a) && !a.outing))))
  );
}

// A parked player keeps their commitments. Neither participant can be double booked.
export function reserved(a: Progress, id: string, day: number) {
  return Object.values(a.lives).some((p) => {
    const involved = (other?: string | null) => !!other && (id === other || id === p.player);
    return (
      (day === a.day && (involved(p.outing) || (a.minute < meetEnd && involved(promisedPractice(p)?.id)))) ||
      p.bookings.some((b) => b.day === day && !expired(a, b) && involved(b.id))
    );
  });
}
// Sample the original meeting time even when sleep or fast forward skipped over it.
export function busyStudents(a: Progress, minute: number) {
  const busy = new Set<string>();
  for (const p of [a, ...Object.values(a.lives)]) {
    const practice = promisedPractice(p);
    const date = p.bookings.find(
      (b) => b.day === a.day && minute >= activities[b.kind].start && minute < activities[b.kind].end,
    );
    const buddy =
      p.outing ?? date?.id ?? (minute >= meetStart && minute < meetEnd ? practice?.id : undefined);
    if (buddy) busy.add(buddy).add(p.player);
  }
  return busy;
}

export function canPractice(a: Progress, id: string) {
  return (
    isStudent(id) &&
    id !== a.player &&
    !a.plan &&
    !a.outing &&
    !bookingToday(a) &&
    a.riverStep < 0 &&
    a.minute < 870 &&
    !reserved(a, id, a.day) &&
    (!scheduled.includes(id) || !studentAt(id, a.minute).moving)
  );
}

// The director can refer to a kind, but never supplies a date, partner or reward.
export function availableInvitations(a: Progress, id: string): Invitation[] {
  if (!isStudent(id) || a.player === id || a.riverStep >= 0) return [];
  const options: Invitation[] = [];
  const busy = !!(a.outing || promisedPractice(a) || bookingToday(a));
  if (canPractice(a, id)) options.push({ kind: "practice", day: a.day, id });
  if (
    !busy &&
    !reserved(a, id, a.day) &&
    !a.done.includes("shopping") &&
    a.minute < activities.shopping.end - 30
  )
    options.push({ kind: "shopping", day: a.day, id });
  if (a.bookings.some((b) => b.kind === "picnic" && !expired(a, b))) return options;
  let day = a.day;
  if (busy || a.minute >= activities.picnic.end - 30 || a.done.includes("picnic") || a.done.includes("river"))
    day++;
  while (day <= a.day + 7 && (!weekend(day) || reserved(a, id, day))) day++;
  if (day <= a.day + 7) options.push({ kind: "picnic", day, id });
  return options;
}

export function acceptInvitation(a: Progress, offer: Invitation) {
  const valid = availableInvitations(a, offer.id).some((o) => o.kind === offer.kind && o.day === offer.day);
  if (!valid) return false;
  a.done = a.done.filter((key) => key !== cancellation(offer.kind, offer.id));
  if (offer.kind === "practice") a.plan = { id: offer.id, state: "accepted" };
  else {
    a.bookings = a.bookings.filter((b) => !expired(a, b));
    a.bookings.push({ id: offer.id, day: offer.day, kind: offer.kind, together: false });
    a.bookings.sort((x, y) => x.day - y.day);
  }
  return true;
}

// A cancellation can follow an acceptance before the next conversation turn.
const cancellation = (kind: string, id: string) => "cancelled:" + kind + ":" + id;
export function cancelledActivities(a: Progress, id: string) {
  return Object.entries(activities)
    .filter(([kind]) => a.done.includes(cancellation(kind, id)))
    .map(([, slot]) => slot.title);
}
export function cancelInvitation(a: Progress, kind: Activity) {
  const b = kind === "practice" ? promisedPractice(a) : a.bookings.find((b) => b.kind === kind);
  if (!b) return;
  if (kind === "practice") a.plan = null;
  else a.bookings = a.bookings.filter((other) => other !== b);
  a.done.push(cancellation(kind, b.id));
  return b.id;
}
