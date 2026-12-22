import { rememberMoment } from "./community";
import { isRoom, occupants } from "./dorms";
import { homeOf } from "./residents";
import { staffStation } from "./staff";
import { venue } from "./venues";
import { outdoors } from "./outings";
import { eligible, raceGoal, recap, weekend, weeklyGoal, weekNumber } from "./calendar";
import { complete, garden, items, purchase, roster, shareBond, studentSlot, type Item } from "./life";
import { activePlan, rendezvous } from "./friendship";
import { isStudent, bookingToday, meetingNow } from "./invitations";
import { point, type Site } from "./world";
import type { Campus } from "./simulation";

export function interactSite(g: Campus, target: Site) {
  const a = g.a;
  const trainer = a.player === "trainer";
  const close = () => g.open(null);
  const station = staffStation(g, target.event);
  if (station) return g.open(station);
  const title = target.label;
  const dialog = (body: string, label: string, run: () => void) =>
    g.open({
      title,
      body,
      actions: [
        { label, run },
        { label: "离开", run: close },
      ],
    });
  const shop = (body: string, ...stock: Item[]) =>
    g.open({
      title,
      body,
      actions: [
        ...stock.map((i) => ({
          label: items[i].name + " · " + items[i].price + " 金",
          run: () => g.finish(purchase(a, i)),
        })),
        { label: "离开", run: close },
      ],
    });
  if (
    trainer &&
    target.event === "long_run" &&
    (!a.done.includes("river") || !a.done.includes("jog")) &&
    (!a.outing || a.done.includes("shared")) &&
    bookingToday(a)?.kind !== "picnic"
  )
    return g.coachingMenu("long_run", a.outing ?? undefined);
  if (trainer && (target.event === "strength" || target.event === "swim") && !a.team.lead)
    return g.open("team");
  if (trainer && target.event === "planning")
    return g.open({
      title: "训练员办公室",
      body:
        "担当 · " +
        (a.team.lead ? roster[a.team.lead] : "尚未选择") +
        "。选择担当、查看成绩或准备今天的训练。",
      actions: [
        { label: "书桌 · 信匣与写信", run: () => g.open("mail") },
        { label: "担当与训练档案", run: () => g.open("team") },
        { label: "制定计划", run: () => g.finish(venue(a, "planning")!.run()) },
        { label: "离开", run: close },
      ],
    });
  if (target.event === "people") return g.open("people");
  const service = venue(a, target.event);
  if (service) return dialog(service.body, service.label, () => g.finish(service.run()));
  const activity = outdoors(a, target, (msg) => g.finish(msg), close);
  if (typeof activity === "string") return g.finish(activity);
  if (activity) return g.open(activity);
  switch (target.event) {
    case "journal":
      return g.open("journal");
    case "lesson": {
      if (weekend(a.day)) return g.finish("周末休课 · 公告栏可以报名校内赛。");
      if (a.done.includes("lesson")) return g.finish("今天的课已结束，明早再来吧。");
      if (a.minute >= 720) return g.finish("上午课已结束，明天中午前来上课吧。");
      if (a.stamina < 10) return g.finish("听课需要 10 点体力。");
      return dialog(
        "《弯道与节奏》 · 听课至中午，体力 −10，学识 +2。",
        trainer ? "旁听战术课" : "开始听课",
        () => {
          a.done.push("lesson");
          a.week.lessons++;
          const bonus = weeklyGoal(a);
          a.knowledge += 2;
          a.stamina -= 10;
          a.minute = 720;
          rememberMoment(a, "lesson");
          g.populate();
          g.open({
            title: "午休铃声",
            body: "弯道保持节奏，出弯再加速。学识 +2。趁午休去大厅安排下午的训练吧。" + bonus,
            actions: [
              { label: "去大厅", run: () => g.travel("main_lobby", point(22, 29)) },
              { label: "留在教室", run: close },
            ],
          });
        },
      );
    }
    case "wish": {
      if (a.done.includes("wish")) return g.finish("水面映着蓝天。明天再来许愿吧。");
      return dialog("水花在阳光下闪闪发亮。今天想许个什么愿望？", "许愿", () => {
        a.done.push("wish");
        a.bag.rose++;
        g.finish("池边飘来一枝粉玫瑰。");
        g.onSound("reward");
      });
    }
    case "meet":
      return dialog("钟声从玻璃穹顶传来。这里是大家约好见面的地方。", "查看同学", () =>
        g.open("wardrobe"),
      );
    case "music":
    case "show":
      return dialog("曲目　春风练习曲", g.music ? "停止播放" : "播放音乐", () => {
        g.music = !g.music;
        if (g.music) a.muted = false;
        g.finish(g.music ? "正在播放 · 春风练习曲" : "音乐已停止");
      });
    case "read": {
      if (a.done.includes("read")) return g.finish("今天的功课完成了，明天再来吧。");
      if (a.stamina < 8) return g.finish("自习需要 8 点体力。");
      return dialog("花 30 分钟研读《赛道与步幅》，消耗 8 点体力。", "开始自习", () => {
        a.stamina -= 8;
        a.knowledge++;
        a.minute += 30;
        g.finish("学识 +1 · 金币 +" + complete(a, "read"));
      });
    }
    case "fridge":
      return g.open("bag");
    case "guide":
      return g.open("map");
    case "news": {
      const w = a.week;
      const actions = [{ label: "打开手帐", run: () => g.open("journal") }];
      if (!w.enrolled)
        actions.unshift({
          label: "报名校内赛",
          run: () => {
            w.enrolled = true;
            g.finish("报名成功 · 周六或周日去训练场起跑旗参赛！");
          },
        });
      else if (w.result === null)
        actions.unshift({ label: "前往训练场", run: () => g.travel("training_ground") });
      g.open({
        title: "第 " + weekNumber(a.day) + " 周 · 校内公告",
        body:
          "听课 2 次、跑圈 2 次可得 120 金。周末起跑旗集合，单圈目标 " +
          raceGoal(a.day) +
          " 秒，完赛 100 金，达标 250 金。　" +
          recap(w, a.day).replace("未参赛", "已报名"),
        actions,
      });
      return;
    }
    case "outfit":
      return g.open("wardrobe");
    case "rest":
      return dialog("休息半小时，恢复 25 点体力。", "坐一会儿", () => {
        a.minute += 30;
        a.stamina = Math.min(100, a.stamina + 25);
        g.finish("稍作休息，精神好多了。");
      });
    case "sleep":
      if (isRoom(a.place)) {
        const owner = occupants(a.place)[target.prop?.kind === "bedLeft" ? 0 : 1];
        if (owner !== a.player) {
          const home = homeOf(a.player);
          return dialog(
            (owner ? "这是" + roster[owner] + "的床。" : "这张床暂时空着。") +
              "可以回" +
              home.label +
              "休息。",
            isStudent(a.player) ? "回自己的床" : "回办公室",
            () => g.travel(home.place, home.pos),
          );
        }
      }
      return dialog("睡到明早 7 点，恢复全部体力，刷新每日任务。", "休息过夜", () => g.nextDay());
    case "tokyo":
    case "practice": {
      if (trainer) {
        const plan = activePlan(a);
        if (target.event === "practice" && plan && plan.state !== "ready" && rendezvous(a, plan.id))
          return g.finish("先到看台与约好的学员会合。");
        return g.coachingMenu(
          target.event,
          target.event === "practice" && plan?.state === "ready" && rendezvous(a, plan.id)
            ? plan.id
            : undefined,
        );
      }
      if (g.lap)
        return dialog("已通过 " + g.lap.checkpoint + " / 6 个计时点。", "结束本次训练", () => {
          g.lap = null;
          g.finish("已停止计时");
        });
      if (a.stamina < 15) return g.finish("训练需要 15 点体力，先去看台歇会儿吧。");
      const partner = a.plan?.state === "ready" && rendezvous(a, a.plan.id) ? a.plan.id : null;
      const start = (competition: boolean) => {
        if (partner && !competition) {
          const peer = studentSlot(a, partner);
          if (peer.stamina < 15) return g.finish(roster[partner] + "体力不足，合练需要双方各有 15 点体力。");
          peer.stamina -= 15;
        }
        g.leave();
        a.stamina -= 15;
        g.lap = {
          checkpoint: 0,
          seconds: 0,
          offTrack: false,
          competition,
          ...(partner && !competition ? { partner } : {}),
        };
        close();
      };
      if (target.event === "tokyo")
        return dialog(
          "草地一圈 · 通过六个计时点，消耗 15 体力。每日首次完赛奖励 100 金，45 秒内为 240 金。" +
            (a.tokyoBest ? "个人最佳 " + a.tokyoBest.toFixed(1) + " 秒。" : ""),
          "挑战草地赛",
          () => start(false),
        );
      const actions = [
        { label: partner ? "开始合练" : "开始计时", run: () => start(false) },
        { label: "离开", run: close },
      ];
      if (eligible(a)) actions.unshift({ label: "参加校内赛", run: () => start(true) });
      return g.open({
        title,
        actions,
        body:
          (eligible(a) ? "周末校内赛 · 目标 " + raceGoal(a.day) + " 秒。 " : "") +
          (partner ? "与" + roster[partner] + "合练，双方各消耗 15 体力。 " : "") +
          "逆时针通过 6 个计时点。按 E 或点计时条沿跑道跑一段，也可以自己跑。离开跑道按三倍计时。" +
          (partner ? "" : "消耗 15 体力，") + "完赛奖励 60 金。",
      });
    }
    case "garden": {
      const seeds = a.bag.seed;
      const message = garden(a, target);
      const reward = seeds !== a.bag.seed ? complete(a, "garden") : 0;
      return g.finish(message + (reward ? " 金币 +" + reward : ""));
    }
    case "drink":
      return shop("一瓶冰牛奶能恢复 25 点体力。", "milk");
    case "bread":
      return shop("刚出炉的面包，带着一点胡萝卜的甜味。", "bun", "carrot");
    case "flowers":
      return shop("粉玫瑰可以送给同学，种子可以种在宿舍菜圃。", "rose", "seed");
    case "coffee": {
      const date = meetingNow(a);
      if (date?.together && date.kind === "shopping" && !a.done.includes("shopping")) {
        return dialog(
          "和" + roster[date.id] + "在露台聊聊今天逛到的好物，休息 20 分钟。无需消费。",
          "一起坐坐",
          () => {
            if (a.done.includes("shopping") || meetingNow(a) !== date) return;
            rememberMoment(a, "shopping", date.id);
            a.done.push("shopping", "shopping:" + date.id);
            shareBond(a, date.id, 6);
            a.minute += 20;
            a.bookings = a.bookings.filter((other) => other !== date);
            g.onSound("reward");
            g.finish("和" + roster[date.id] + "逛完商店街 · 好感提升");
          },
        );
      }
      return dialog("一杯拿铁，恢复 40 点体力，售价 50 金。", "点一杯", () => {
        if (a.coins < 50) return g.finish("金币不足");
        a.coins -= 50;
        a.stamina = Math.min(100, a.stamina + 40);
        g.finish("喝完了拿铁。");
      });
    }
  }
}
