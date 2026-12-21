import { clock, weekend } from "./calendar";
import type { Profile, Progress } from "./life";
import { meetEnd, meetStart, scheduled, studentAt } from "./schedule";
import { isStudent, isStaff } from "./roles";
import { point, type Place } from "./world";
import { homeOf, interests } from "./residents";

function event(
  title: string,
  location: string,
  place: Place,
  x: number,
  y: number,
  start: number,
  end: number,
  note: string,
) {
  return { title, location, place, pos: point(x, y), start, end, note };
}

export const activities = {
  practice: {
    title: "放学后合练",
    location: "训练场看台",
    place: "training_ground",
    start: meetStart,
    end: meetEnd,
    pos: point(80, 78),
    note: "学员消耗 15 体力，训练员负责场边指导",
  },
  picnic: {
    title: "周末野餐",
    location: "滑梯公园花亭",
    place: "park",
    start: 600,
    end: 900,
    pos: point(45, 25),
    note: "分享时需要 1 份训练便当",
  },
  shopping: {
    title: "一起逛街",
    location: "商店街 · 晴见花铺",
    place: "shopping_street",
    start: 960,
    end: 1200,
    pos: point(32, 23),
    note: "从花铺逛到咖啡小站，无需消费",
  },
  meal: event("食堂用餐", "学园食堂 · 窗口", "cafeteria", 21, 19, 720, 810, "25 分钟 · 35 金 · 恢复体力"),
  coffee: event(
    "喝咖啡",
    "商店街 · 咖啡小站",
    "shopping_street",
    47,
    22,
    990,
    1080,
    "20 分钟 · 20 金 · 恢复体力",
  ),
  study: event("图书馆自习", "图书馆 · 阅览席", "library", 27, 24, 900, 1020, "35 分钟 · 学识 +2"),
  research: event("研究比赛", "图书馆 · 年鉴展板", "library", 27, 17, 810, 900, "40 分钟 · 学识 +2"),
  swim: event("游泳训练", "游泳馆 · 泳池边", "pool", 27, 30, 930, 1050, "30 分钟 · 学员体力 −12 · 体能 +2"),
  strength: event(
    "力量训练",
    "体育馆 · 杠铃区",
    "gym",
    18,
    21,
    900,
    1020,
    "30 分钟 · 学员体力 −18 · 体能 +2",
  ),
  interview: event(
    "办公室面谈",
    "训练员办公室 · 书桌",
    "office",
    27,
    20,
    870,
    930,
    "20 分钟 · 讨论个人训练目标",
  ),
  review: event("赛后复盘", "社团活动室 · 战术板", "clubroom", 27, 19, 1080, 1170, "30 分钟 · 学识 +1"),
  prayer: event("神社参拜", "府中神社 · 拜殿前", "shrine", 33, 28, 1020, 1140, "15 分钟 · 共同祈愿"),
  spectate: event("观看比赛", "东京赛场 · 看台", "racecourse", 80, 78, 780, 960, "45 分钟 · 观察选手配速"),
  stroll: event("结伴散步", "三女神广场 · 喷泉南", "goddess_plaza", 40, 40, 1110, 1230, "20 分钟 · 放松身心"),
  visit: event("寝室做客", "对方的寝室", "dormitory", 48, 28, 1200, 1320, "20 分钟 · 聊聊今天的见闻"),
  home: event("结伴回寮", "学园正门", "academy_gate", 32, 76, 1120, 1260, "一起走回学生宿舍区"),
} as const;

export type Activity = keyof typeof activities;
export type TimeSlot = { start?: number; end?: number };
export type Appointment = TimeSlot & { kind: Activity; id: string; day: number; place?: Place };
export type Invitation = Appointment & { operation?: "move" | "cancel"; previous?: string };
export type Booking = Appointment & { together: boolean };
export { isStudent };
export function canParticipate(player: string, kind: Activity) {
  if (kind === "interview") return player === "trainer";
  // The weekend picnic includes the river run. Staff can attend the other outings.
  return !isStaff(player) || !["practice", "swim", "strength", "picnic", "home", "visit"].includes(kind);
}
export const isActivity = (key: unknown): key is Activity =>
  typeof key === "string" && Object.hasOwn(activities, key);
export const promisedPractice = (a: Profile) =>
  a.plan && (a.plan.state === "accepted" || a.plan.state === "ready") ? a.plan : null;

export function practiceTime(p: TimeSlot | null) {
  return { start: p?.start ?? meetStart, end: p?.end ?? meetEnd };
}
export const allKinds = Object.keys(activities) as Activity[];
const legacy: Activity[] = ["practice", "shopping", "picnic"];
export function slotFor(b: Appointment) {
  const base = activities[b.kind];
  const slot = { ...base, start: b.start ?? base.start, end: b.end ?? base.end };
  if (b.kind === "visit") {
    const home = homeOf(b.id);
    return { ...slot, place: home.place, location: home.label, pos: point(18, 23) };
  }
  if (b.kind === "stroll" && b.place === "park")
    return { ...slot, place: b.place, location: "滑梯公园 · 花亭", pos: point(45, 25) };
  if (b.kind === "stroll" && b.place === "riverbank")
    return { ...slot, place: b.place, location: "河堤步道", pos: point(54, 19) };
  if (b.kind === "coffee" && b.place === "bakery_shop")
    return { ...slot, place: b.place, location: "面包屋 · 窗边茶座", pos: point(17, 25) };
  return slot;
}
export const operationLabel = (b: Invitation) =>
  b.operation === "cancel" ? "取消" : b.operation === "move" ? "改约" : "邀约";
export function when(day: number, invitation: Invitation) {
  const slot = slotFor(invitation);
  const date =
    day === invitation.day ? "今天" : day + 1 === invitation.day ? "明天" : "春 " + invitation.day + " 日";
  return (
    date +
    "（周" +
    "一二三四五六日"[(invitation.day - 1) % 7] +
    "）" +
    clock(slot.start) +
    "–" +
    clock(slot.end)
  );
}
export function summary(day: number, invitation: Invitation) {
  const slot = slotFor(invitation);
  return (
    (invitation.operation ? operationLabel(invitation) + " · " : "") +
    slot.title +
    " · " +
    when(day, invitation) +
    " · " +
    slot.location
  );
}
export function expired(a: Progress, b: Invitation) {
  return b.day < a.day || (b.day === a.day && a.minute >= slotFor(b).end);
}
export function bookingToday(a: Progress) {
  return a.bookings.find((b) => b.day === a.day && !expired(a, b));
}
export function meetingNow(a: Progress) {
  return a.bookings.find((b) => b.day === a.day && a.minute >= slotFor(b).start && !expired(a, b)) ?? null;
}
export function appointments(p: Profile, day: number): Appointment[] {
  const plan = promisedPractice(p);
  return plan ? [{ kind: "practice", day, id: plan.id, ...practiceTime(plan) }, ...p.bookings] : p.bookings;
}
export function nextAppointment(a: Progress) {
  return appointments(a, a.day)
    .filter((b) => b.day === a.day && !expired(a, b))
    .sort(order)[0];
}
function order(x: Appointment, y: Appointment) {
  return x.day - y.day || slotFor(x).start - slotFor(y).start;
}
function overlaps(b: Appointment, other: Appointment) {
  if (b.day !== other.day) return false;
  const x = slotFor(b),
    y = slotFor(other);
  return x.start < y.end && y.start < x.end;
}
function validSlot(b: Appointment, day: number) {
  if (
    !b ||
    !isActivity(b.kind) ||
    !isStudent(b.id) ||
    !Number.isSafeInteger(b.day) ||
    b.day < day ||
    b.day > day + 7
  )
    return false;
  const { start, end, place } = slotFor(b);
  return (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    start >= 420 &&
    end <= 1439 &&
    end - start >= 30 &&
    (b.place === undefined || place === b.place) &&
    (b.kind !== "picnic" || weekend(b.day))
  );
}
export function validBookings(a: Progress) {
  if (!Array.isArray(a.bookings) || a.bookings.length > allKinds.length) return false;
  // Keep today's missed practice for tomorrow's recollection without blocking a new date.
  const dates = a.plan && a.minute >= practiceTime(a.plan).end ? a.bookings : appointments(a, a.day);
  return (
    a.bookings.every(
      (b) =>
        validSlot(b, a.day) &&
        canParticipate(a.player, b.kind) &&
        b.id !== a.player &&
        typeof b.together === "boolean" &&
        (!b.together ||
          ((b.kind === "shopping" || b.kind === "home") &&
            b.day === a.day &&
            a.minute >= slotFor(b).start)) &&
        (b.kind !== "practice" || b.day > a.day),
    ) && dates.every((b, i) => !dates.slice(i + 1).some((o) => o.kind === b.kind || overlaps(b, o)))
  );
}
export function reserved(a: Progress, id: string, day: number, slot?: Appointment) {
  return Object.values(a.lives).some(
    (p) =>
      (day === a.day && !!p.outing && (id === p.player || p.outing === id)) ||
      appointments(p, a.day).some(
        (b) =>
          b.day === day && (b.id === id || p.player === id) && !expired(a, b) && (!slot || overlaps(slot, b)),
      ),
  );
}
export function busyStudents(a: Progress, minute: number) {
  const busy = new Set<string>();
  for (const c of a.companions) if (c.joined <= minute && minute < c.until) busy.add(c.id);
  for (const p of [a, ...Object.values(a.lives)]) {
    if (p.outing) busy.add(p.player).add(p.outing);
    for (const b of appointments(p, a.day)) {
      if (b.day !== a.day) continue;
      const slot = slotFor(b);
      if (minute >= slot.start && minute < slot.end) busy.add(p.player).add(b.id);
    }
  }
  return busy;
}
export function fingerprint(b: Appointment) {
  const slot = slotFor(b);
  return [b.kind, b.id, b.day, slot.start, slot.end, slot.place].join("/");
}
export function canSchedule(a: Progress, b: Invitation) {
  if (!validSlot(b, a.day) || b.id === a.player || a.riverStep >= 0) return false;
  const dates = appointments(a, a.day).filter((o) => !expired(a, o));
  const previous = dates.find((o) => o.id === b.id && fingerprint(o) === b.previous);
  if (b.operation && !previous) return false;
  if (b.operation && a.bookings.some((d) => d.together && fingerprint(d) === b.previous)) return false;
  if (b.operation === "cancel") return fingerprint(b) === b.previous;
  if (b.operation === "move" && fingerprint(b) === b.previous) return false;
  const slot = slotFor(b);
  if (!canParticipate(a.player, b.kind)) return false;
  if (b.kind === "practice" && b.day === a.day && a.plan && previous?.kind !== "practice") return false;
  if (b.day === a.day) {
    if (a.outing || a.minute >= slot.end - 30 || (b.start !== undefined && b.start <= a.minute)) return false;
    if (b.kind === "practice" && !previous && a.minute >= slot.start - 30) return false;
    if (
      a.done.includes("date:" + b.kind) ||
      (a.done.includes(b.kind) && ["shopping", "picnic", "swim", "strength"].includes(b.kind))
    )
      return false;
    if (b.kind === "picnic" && a.done.includes("river")) return false;
  }
  if (
    reserved(a, b.id, b.day, b) ||
    dates.some((o) => o !== previous && (o.kind === b.kind || overlaps(b, o)))
  )
    return false;
  if (b.kind === "swim" || b.kind === "strength" || b.kind === "practice") {
    const need = b.kind === "strength" ? 18 : b.kind === "swim" ? 12 : 15;
    if (
      b.day === a.day &&
      ((a.lives[b.id]?.stamina ?? 100) < need || (a.player !== "trainer" && a.stamina < need))
    )
      return false;
  }
  return true;
}
export function canPractice(a: Progress, id: string) {
  return (
    canSchedule(a, { kind: "practice", day: a.day, id }) &&
    (!scheduled.includes(id) || !studentAt(id, a.minute, a.day, a.town.walks, a.town.life).moving)
  );
}
export function availableInvitations(a: Progress, id: string): Invitation[] {
  const result: Invitation[] = [];
  for (const kind of legacy) {
    if (kind === "practice" && !canPractice(a, id)) continue;
    for (let day = a.day; day <= a.day + (kind === "picnic" ? 7 : 0); day++) {
      const offer = { kind, id, day };
      if (canSchedule(a, offer)) {
        result.push(offer);
        break;
      }
    }
  }
  return result;
}
export function acceptInvitation(a: Progress, offer: Invitation) {
  if (!canSchedule(a, offer)) return false;
  if (offer.operation) {
    const old = appointments(a, a.day).find((o) => fingerprint(o) === offer.previous)!;
    if (offer.operation === "cancel") return !!cancelInvitation(a, old.kind);
    remove(a, old);
  }
  const { id, day, kind, start, end, place } = offer;
  const times = start !== undefined && end !== undefined ? { start, end } : {};
  a.done = a.done.filter((k) => k !== cancellation(kind, id));
  a.bookings = a.bookings.filter((b) => !expired(a, b));
  if (kind === "practice" && day === a.day) a.plan = { id, state: "accepted", ...times };
  else {
    a.bookings.push({ kind, id, day, together: false, ...times, ...(place ? { place } : {}) });
    a.bookings.sort(order);
  }
  return true;
}
function remove(a: Progress, b: Appointment) {
  if (b.kind === "practice" && b.day === a.day) a.plan = null;
  else a.bookings = a.bookings.filter((o) => o !== b);
}
// A cancellation can follow an acceptance before the next conversation turn.
const cancellation = (kind: string, id: string) => "cancelled:" + kind + ":" + id;
export function cancelledActivities(a: Progress, id: string) {
  return Object.entries(activities)
    .filter(([kind]) => a.done.includes(cancellation(kind, id)))
    .map(([, slot]) => slot.title);
}
export function pendingInvitation(a: Progress, kind: Activity) {
  return appointments(a, a.day).find((o) => o.kind === kind && !expired(a, o));
}
export function cancelInvitation(a: Progress, kind: Activity) {
  const b = pendingInvitation(a, kind);
  if (!b) return;
  remove(a, b);
  a.done.push(cancellation(kind, b.id));
  return b.id;
}
export function preference(id: string, kind: Activity) {
  return (
    (interests[id as keyof typeof interests] as readonly string[] | undefined)?.includes(
      activities[kind].place,
    ) ?? false
  );
}
