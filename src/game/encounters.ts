import { freeTime, openInvite } from "./autonomy";
import { adjust, visitMinutes } from "./pastimes";
import { finishDate, scenes } from "./dates";
import { advanceCommunity, greeting, rememberMoment } from "./community";
import { isRoom } from "./dorms";
import { isStaff } from "./roles";
import { meetStaff } from "./staff";
import { bond, clock, complete, roster, shareBond } from "./life";
import { activePlan, inviting, recollection, rendezvous } from "./friendship";
import { acceptInvitation, slotFor, practiceTime, bookingToday, meetingNow, summary } from "./invitations";
import { dist, point, regionOf, type Region } from "./world";
import type { Campus, Walker } from "./simulation";

const replies: Record<string, string> = {
  "silence-suzuka": "刚才沿着林荫道跑了一趟。穿过拱门的时候，迎面吹来的风很舒服。今天想试试更快的配速。",
  "tokai-teio": "今天的步子轻得像要飞起来啦！等会儿去训练场，看我刷新一圈的纪录吧！",
  "mejiro-mcqueen": "听说商店街那家面包店又出新品了……只吃一小块的话，应该没关系吧？",
  "rice-shower": "米浴在花铺挑了好久。你觉得，粉色的玫瑰会让收到它的人开心吗？",
  "admire-vega": "傍晚来这里吧。灯亮之前，能看见第一颗星星落在水里。",
  "special-week": "早上吃过的胡萝卜面包真的好香！要是把家乡寄来的胡萝卜也种下去就好了。",
};
const smalltalk: Record<Region, string> = {
  library: "我借了一本赛道年鉴，要一起看最后一页吗？",
  cafeteria: "今天的焗饭闻起来特别香呢！",
  council: "报名表要交给坐在窗边的值日同学。",
  infirmary: "今天累了就先好好休息吧。",
  office: "今天的训练量写在白板上啦。",
  clubroom: "刚才大家在研究最后直道的录像。",
  gym: "再做一组就去喝水吧。",
  pool: "换气的节奏和跑步很不一样呢。",
  miho_1f: "明天也要早起，晚安啦。",
  shrine: "在这里许个愿吧。",
  racecourse: "站在这片草地上，连呼吸都不一样了。",
  bakery_shop: "刚刚出炉的面包香气飘到街上了！",
  station: "去公园的路在西边。",
  park: "要不要一起野餐？",
  riverbank: "听，桥上有一列电车经过。",
  ritto_1f: "明天也一起去上课吧。",
  corridor: "教室在靠窗的那一头。",
  classroom: "最后一个弯道，什么时候开始加速好呢？",
  goddess_plaza: "在喷泉旁边站一会儿吧。水花溅到手背上，凉丝丝的。",
  academy_gate: "穿过两排树往北走，就能看见蓝顶拱廊。南边过了斑马线就是宿舍。",
  dormitory: "菜圃里的胡萝卜发芽了！明天早上来看看，说不定能收一大篮。",
  training_ground: "起跑旗旁边可以计时。先去右边的弯道，逆时针绕一整圈，记得留点体力冲刺！",
  main_lobby: "自习结束了。要不要去右边的点唱机听首曲子？",
  shopping_street: "街角的花店今天进了粉玫瑰。挑一枝送给朋友吧！",
};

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
  if (isStaff(id)) {
    const visit = meetStaff(g, target, id);
    if (bonus) visit.body += "　好感 +" + bonus;
    if (g.lap) delete visit.contact;
    return g.open(visit);
  }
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
        g.finish("谢谢你！ · " + roster[id] + " 好感 +" + gained);
        g.onSound("reward");
      },
    });
  const greetingLine = isRoom(a.place)
    ? a.minute < 720
      ? "早呀，窗外好亮。出门前记得带上今天的课本哦。"
      : "我把明早的闹钟调好啦，今天也辛苦了。"
    : (replies[id] ?? smalltalk[regionOf(a.place)]);
  let line = a.done.includes("gift:" + id) ? "花香还留在手上呢。" : greetingLine;
  const date = meetingNow(a),
    today = bookingToday(a);
  if (a.outing === id && !date && !rendezvous(a, id)) {
    line = a.done.includes("shared")
      ? trainer
        ? "去河堤吧，请您帮我计时！"
        : "吃饱了，一起去河堤跑一趟吧！"
      : "带便当了吗？去公园的花亭坐坐吧。";
  } else if (date?.id === id) {
    const scene = scenes[date.kind];
    if (scene) {
      line = scene.line + "　" + slotFor(date).note;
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
      line = date.together
        ? "走累了吗？去咖啡小站坐一会儿吧。"
        : "看，今天花店摆出了新花！沿街逛到咖啡小站吧？";
      actions.unshift({
        label: date.together ? "去咖啡小站" : "一起逛逛",
        run: () => {
          date.together = true;
          g.travel("shopping_street", point(47, 22));
        },
      });
    } else {
      line = a.bag.bento
        ? "一起去花亭，尝尝今天的便当吧。"
        : "还没带便当吗？麦穗面包屋可以做，我在这里等你。";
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
    line = "别忘了我们的约定哦！" + summary(a.day, today);
  } else if (!g.lap && inviting(a, id)) {
    const count = a.partners[id] ?? 0;
    const invitation = trainer
      ? "今天放学后，您能来帮我计时吗？"
      : id === "tokai-teio"
        ? "今天来比比谁的末段冲刺更快吧！"
        : id === "mejiro-mcqueen"
          ? "能陪我试试均匀的配速吗？"
          : "放学后一起跑一圈吗？";
    line =
      (count && !trainer ? "已经合练 " + count + " 次了，今天也一起吧！" : invitation) +
      "15:00 到 18:00，我在训练场看台旁等你。";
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
          g.finish("那就改天见吧。");
        },
      },
    );
  } else if (!g.lap && rendezvous(a, id)) {
    line = trainer
      ? "训练员，准备好了，请您在场边帮我计时！"
      : "等到你了！去方格旗下集合，沿着白线跑一圈吧。";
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
        ? clock(practiceTime(a.plan).start) + "，训练场看台见。"
        : "天色晚了，下次早点来吧。";
  }
  const moment = freeTime(a, id);
  if (moment?.active && !g.lap && moment.slot.place === a.place) {
    const visit = openInvite(a);
    if (visit?.id === id) {
      const { activity } = visit;
      const cost = activity.price ? " · " + activity.price + " 金" : "";
      line = activity.invite;
      actions.unshift({
        label: "应邀 · " + activity.title + "（" + visitMinutes + " 分钟" + cost + "）",
        run: () => shareFreeTime(g, id),
      });
    } else if (moment.choice.reply === "joined" && moment.choice.invited === a.player)
      line = "今天能一起" + moment.activity.title + "，真好。";
    else if (!date && !today && !activePlan(a)) line = moment.activity.thought + "　" + line;
  }
  g.open({
    title: roster[id]!,
    portrait: id,
    ...(!g.lap ? { contact: target } : {}),
    body:
      (recollection(a, id) || greeting(a, id)) +
      line +
      (bonus ? "　好感 +" + bonus : "") +
      (reward ? "　金币 +" + reward : ""),
    actions,
  });
}
