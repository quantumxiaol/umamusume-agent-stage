import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { planInvitations } from "../src/game/planner";
import {
  activities,
  acceptInvitation,
  bookingToday,
  slotFor,
  type Activity,
  type Invitation,
} from "../src/game/invitations";
import { free, path } from "../src/game/navigation";
import { world } from "../src/game/world";
import { scenes } from "../src/game/dates";
import { choose, reload, talk, walk } from "./helpers";
const id = "silence-suzuka";
const one = (g: Campus, phrase: string) => {
  const list = planInvitations(g.a, id, phrase);
  expect(list, phrase).toHaveLength(1);
  return list[0]!;
};
const accept = (g: Campus, offer: Invitation) => expect(acceptInvitation(g.a, offer)).toBe(true);

it.each([
  ["中午 11:00 吃饭", 1, 660],
  ["明天中午十一点半去食堂吃饭", 2, 690],
  ["中午十二点吃饭", 1, 720],
  ["中午一点吃饭", 1, 780],
  ["中午 1：30 吃饭", 1, 810],
  ["晚上十一点吃饭", 1, 1380],
] as const)("keeps the requested meal time for %s", (text, day, start) => {
  const g = new Campus();
  const invite = one(g, text);
  expect(invite).toMatchObject({ kind: "meal", day, start });
  accept(g, invite);
  expect(reload(g).a.bookings[0]).toMatchObject({ day, start });
});

it("parses Chinese dates, disjoint plans and atomic edits with a stale approval guard", () => {
  let g = new Campus();
  const lunch = one(g, "明天中午十二点半去食堂吃午饭吧");
  expect(lunch).toMatchObject({ kind: "meal", start: 750, day: 2 });
  accept(g, lunch);
  accept(g, one(g, "明天下午三点到图书馆自习吧"));
  const early = one(g, "自习改到明天下午四点一刻");
  expect(early.start).toBe(975);
  expect(planInvitations(g.a, id, "明天12:45喝咖啡")).toEqual([]);
  expect(planInvitations(g.a, id, "取消约定")).toEqual([]);
  expect(planInvitations(g.a, id, "自习改成明天12:30")).toEqual([]);
  expect(g.a.bookings[1]!.start).toBe(900);
  accept(g, early);
  expect(acceptInvitation(g.a, early)).toBe(false);
  g = reload(g);
  g.nextDay();
  expect(g.a.bookings.map((b) => b.start)).toEqual([750, 975]);
  expect(g.today(id).filter((s) => s.label.includes("训练员"))).toHaveLength(2);
  expect(g.today(id).filter((s) => s.at <= 985 && s.leave >= 985)).toHaveLength(1);
  g.waitUntil(750);
  expect(g.where(id).place).toBe("cafeteria");
  expect(bookingToday(g.a)?.kind).toBe("meal");
  g.waitUntil(850);
  expect(bookingToday(g.a)?.kind).toBe("study");
  accept(g, one(g, "取消自习"));
  expect(bookingToday(g.a)).toBeUndefined();
});
it("reschedules a run into tomorrow and converts it into a timed meeting on wakeup", () => {
  let g = new Campus();
  accept(g, one(g, "放学后去训练场吧"));
  accept(g, one(g, "改成明天下午四点"));
  expect(g.a.plan).toBeNull();
  expect(reload(g).a.bookings[0]).toMatchObject({ kind: "practice", start: 960 });
  g.nextDay();
  g = reload(g);
  expect(g.a.plan).toMatchObject({ id, state: "accepted", start: 960 });
  expect(g.a.bookings).toHaveLength(0);
  g.waitUntil(965);
  expect(g.where(id).place).toBe("training_ground");
  accept(g, one(g, "训练改成游泳"));
  expect(g.a.plan).toBeNull();
  expect(g.a.bookings[0]?.kind).toBe("swim");
});
it("reserves a partner across identities and respects fatigue, date and venue constraints", () => {
  const g = new Campus();
  const offer = one(g, "周六下午三点半在河堤散步怎么样？");
  expect(slotFor(offer)).toMatchObject({ place: "riverbank", start: 930 });
  accept(g, offer);
  g.change("special-week");
  expect(planInvitations(g.a, id, "周六15:45去游泳")).toEqual([]);
  expect(planInvitations(g.a, id, "周六16:45去游泳")).toHaveLength(1);
  expect(planInvitations(g.a, id, "周一野餐")).toHaveLength(0);
  expect(planInvitations(g.a, id, "明天25:30吃饭")).toHaveLength(0);
  expect(planInvitations(g.a, id, "到办公室面谈")).toHaveLength(0);
  g.change("rice-shower");
  g.a.stamina = 1;
  g.change("trainer");
  expect(planInvitations(g.a, "rice-shower", "下午三点力量训练")).toHaveLength(0);
  expect(planInvitations(g.a, "rice-shower", "明天下午三点力量训练")).toHaveLength(1);
});
it.each(Object.keys(scenes) as Activity[])(
  "walks to %s, meets a partner and records one shared event",
  (kind) => {
    const g = new Campus();
    const b = { id, kind, day: 1 };
    const s = slotFor(b);
    expect(free(world[s.place], s.pos.x, s.pos.y), kind).toBe(true);
    expect(path(world[s.place], world[s.place].start, s.pos)).not.toBeNull();
    accept(g, b);
    g.waitUntil(activities[kind].start);
    g.travel(s.place, s.pos);
    walk(g);
    expect(g.a.place).toBe(s.place);
    talk(g, id);
    choose(g, scenes[kind]!.action);
    walk(g);
    expect(g.a.bookings).toHaveLength(0);
    expect(g.a.done).toContain("date:" + kind);
    expect(reload(g).a.town.books[id]?.events.at(-1)).toMatchObject({ other: "trainer", kind: "activity" });
  },
);
it("retains an appointment without giving a reward if the meal cannot be paid for", () => {
  const g = new Campus();
  accept(g, one(g, "一起去食堂吃饭"));
  g.waitUntil(720);
  g.travel("cafeteria", activities.meal.pos);
  walk(g);
  talk(g, id);
  g.a.coins = 1;
  choose(g, "一起用餐");
  expect(g.a.coins).toBe(1);
  expect(g.a.bookings).toHaveLength(1);
});
it("parses weekday numerals next to a time and keeps a new practice after a missed day", () => {
  let g = new Campus();
  expect(one(g, "周三三点去图书馆自习")).toMatchObject({ day: 3, start: 900 });
  expect(one(g, "星期五下午3:30喝咖啡")).toMatchObject({ day: 5, start: 930 });
  accept(g, one(g, "今天去训练场合练"));
  g.waitUntil(1110);
  accept(g, one(g, "明天下午三点再去跑步"));
  g = reload(g);
  expect(g.a.bookings[0]).toMatchObject({ kind: "practice", day: 2 });
  accept(g, one(g, "取消明天的合练"));
  expect(g.a.bookings).toHaveLength(0);
  expect(g.a.plan?.state).toBe("accepted");
  g.nextDay();
  expect(g.a.memory?.result).toBe("missed");
});
