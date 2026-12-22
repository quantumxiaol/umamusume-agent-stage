import { letterEcho } from "./letters";
import { mealNote, noticeNote } from "./vignettes";
import { freeTime, openInvite } from "./autonomy";
import { adjust, visitMinutes } from "./pastimes";
import { finishDate, scenes } from "./dates";
import { advanceCommunity, greeting, rememberMoment } from "./community";
import { springLine } from "./voices";
import { isStaff, isStudent } from "./roles";
import { meetStaff } from "./staff";
import { bond, clock, complete, roster, shareBond } from "./life";
import { activePlan, inviting, recollection, rendezvous } from "./friendship";
import { acceptInvitation, slotFor, practiceTime, bookingToday, meetingNow, summary } from "./invitations";
import { dist, point } from "./world";
import type { Campus, Walker } from "./simulation";

function shareFreeTime(g: Campus, id: string) {
  const a = g.a,
    offer = openInvite(a),
    w = g.walkers.find((w) => w.id === id);
  if (
    g.lap ||
    g.observing ||
    g.coaching ||
    !w ||
    !offer?.active ||
    offer.id !== id ||
    dist(a.pos, w) > 2.5 ||
    a.place !== offer.slot.place
  )
    return g.finish("这次没赶上，下次再一起吧。");
  const { choice, activity } = offer;
  if (a.coins < activity.price) return g.finish("金币不足，稍后还可以来找她。");
  choice.reply = "joined";
  a.coins -= activity.price;
  mealNote(a, activity.price, [id]);
  a.minute += visitMinutes;
  advanceCommunity(a, a.minute, false, { visiting: id });
  shareBond(a, id, 4);
  if (choice.kind === "study" || choice.kind === "tactics") a.knowledge++;
  else a.stamina = Math.min(100, a.stamina + (activity.price ? 20 : 10));
  const needs = a.town.life.needs[a.player];
  if (needs) adjust(needs, ...activity.effect);
  // The host receives the activity's effects once at the usual checkpoint.
  adjust(a.town.life.needs[id]!, 0, 0, 6);
  rememberMoment(a, "activity", id, "应邀一起" + activity.title);
  g.populate();
  g.finish("和" + roster[id] + "一起" + activity.title + " · 好感 +4");
  g.onSound("reward");
}

export function meetWalker(g: Campus, target: Walker) {
  const a = g.a;
  const trainer = a.player === "trainer";
  const close = () => g.open(null);
  const id = target.id;
  if (!a.done.includes("talk:" + id)) rememberMoment(a, "greeting", id);
  const bonus = bond(a, id);
  const visitor = [letterEcho(a, id), noticeNote(a, id)].filter(Boolean).join("　");
  if (isStaff(id)) {
    const visit = meetStaff(g, target, id);
    if (visitor) visit.prelude = visitor;
    if (bonus) visit.body += "　好感 +" + bonus;
    if (g.lap) delete visit.contact;
    return g.open(visit);
  }
  if (!isStudent(id)) return;
  const reward = complete(a, "talk");
  const actions = [{ label: "回头见", run: close }];
  if (!g.lap)
    actions.unshift({
      label: "当面邀约",
      run: () => {
        g.meetingPartner = id;
        g.open("planner");
      },
    });
  if (!g.lap)
    actions.splice(1, 0, {
      label: g.companion(id) ? "结束同行" : "邀请同行",
      run: () => g.inviteAlong(id),
    });
  if (a.bag.rose && !a.done.includes("gift:" + id) && (a.hearts[id] ?? 0) < 100)
    actions.unshift({
      label: "送一枝玫瑰",
      run: () => {
        const gained = bond(a, id, true);
        if (gained) rememberMoment(a, "gift", id);
        g.finish("已送出粉玫瑰 · " + roster[id] + " 好感 +" + gained);
        g.onSound("reward");
      },
    });
  // Appointments and active offers retain their original actions and priority.
  const gift = a.done.includes("gift:" + id);
  let line = gift ? "今天已送出粉玫瑰" : "";
  const date = meetingNow(a),
    today = bookingToday(a);
  if (a.outing === id && !date && !rendezvous(a, id)) {
    line = a.done.includes("shared")
      ? trainer
        ? "河堤步道 · 在场边计时"
        : "河堤步道 · 结伴折返跑"
      : "野餐 · 带上便当，前往滑梯公园的花亭";
  } else if (date?.id === id) {
    const scene = scenes[date.kind];
    if (scene) {
      const slot = slotFor(date);
      line = slot.title + " · " + slot.note;
      actions.unshift({
        label: scene.action,
        run: () => {
          if (date.kind === "home") {
            date.together = true;
            g.travel("dormitory");
            return;
          }
          const result = finishDate(a, date);
          g.populate();
          g.finish(result);
        },
      });
    } else if (date.kind === "shopping") {
      line = date.together ? "逛街 · 下一站是咖啡小站" : "逛街 · 从花店沿街走到咖啡小站";
      actions.unshift({
        label: date.together ? "去咖啡小站" : "一起逛逛",
        run: () => {
          date.together = true;
          g.travel("shopping_street", point(47, 22));
        },
      });
    } else {
      line = a.bag.bento ? "野餐 · 到花亭分享便当" : "野餐 · 先去麦穗面包屋准备便当";
      actions.unshift({
        label: a.bag.bento ? "去花亭" : "去做便当",
        run: () => {
          if (!a.bag.bento) return g.travel("bakery_shop");
          g.open(null);
          const gazebo = g.zone.sites.find((s) => s.event === "picnic")!;
          g.moveTo(gazebo, gazebo);
        },
      });
    }
  } else if (today?.id === id && !rendezvous(a, id)) {
    line = "约定 · " + summary(a.day, today);
  } else if (!g.lap && inviting(a, id)) {
    const count = a.partners[id] ?? 0;
    const { start, end } = practiceTime(null);
    line = (trainer ? "场边指导" : "合练邀约") + " · " + clock(start) + "–" + clock(end) +
      " · 训练场看台" + (count && !trainer ? "　已合练 " + count + " 次" : "");
    actions.unshift(
      {
        label: trainer ? "我来指导训练" : "一起跑吧",
        run: () => {
          if (!acceptInvitation(a, { kind: "practice", id, day: a.day }))
            return g.finish("日程有变，今天无法合练。");
          g.finish("约定已记入手帐 · 按 J 查看或快进");
        },
      },
      {
        label: "今天另有安排",
        run: () => {
          a.plan = { id, state: "declined" };
          g.finish("已婉拒今天的邀约");
        },
      },
    );
  } else if (!g.lap && rendezvous(a, id)) {
    line = trainer ? "指导训练 · 到场边计时" : "合练 · 在方格旗下集合，沿白线跑一圈";
    actions.unshift({
      label: trainer ? "去场边计时" : "一起去起点",
      run: () => {
        a.plan!.state = "ready";
        g.open(null);
        const flag = g.zone.sites.find((s) => s.event === "practice")!;
        g.moveTo(flag, flag);
      },
    });
  } else if (activePlan(a)?.id === id) {
    line =
      a.minute < practiceTime(a.plan).end
        ? clock(practiceTime(a.plan).start) + " · 训练场看台集合"
        : "今日训练已结束";
  }
  const moment = freeTime(a, id);
  if (moment?.active && !g.lap && moment.slot.place === a.place) {
    const visit = openInvite(a);
    if (visit?.id === id) {
      const { activity } = visit;
      const cost = activity.price ? " · " + activity.price + " 金" : "";
      line = "临时邀约 · " + activity.title;
      actions.unshift({
        label: "应邀 · " + activity.title + "（" + visitMinutes + " 分钟" + cost + "）",
        run: () => shareFreeTime(g, id),
      });
    } else if (moment.choice.reply === "joined" && moment.choice.invited === a.player)
      line = "今天已一起" + moment.activity.title;
    else if (!line && !date && !today && !activePlan(a)) line = "自由时光 · " + moment.activity.title;
  }
  g.open({
    title: roster[id]!,
    portrait: id,
    ...(!g.lap ? { contact: target } : {}),
    body: springLine(id, a.day, a.minute, trainer),
    prelude: visitor,
    notes: [
      recollection(a, id) || greeting(a, id), line,
      [bonus ? "好感 +" + bonus : "", reward ? "金币 +" + reward : ""].filter(Boolean).join("　"),
    ].filter(Boolean),
    actions,
  });
}
