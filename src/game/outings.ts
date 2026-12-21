import { weekend } from "./calendar";
import { activePlan } from "./friendship";
import { bookingToday, meetingNow, reserved } from "./invitations";
import { rememberMoment } from "./community";
import { roster, shareBond, studentSlot, type Progress } from "./life";
import { scheduled } from "./schedule";
import type { PopUp } from "./simulation";
import type { Site } from "./world";

export function cook(a: Progress) {
  if (!a.bag.bun || a.bag.carrot < 2) return "还需要 2 根胡萝卜和 1 个面包，柜台可以补货。";
  a.bag.bun--;
  a.bag.carrot -= 2;
  a.bag.bento++;
  a.minute += 15;
  return "训练便当 +1 · 可在背包食用或到公园分享";
}

export function picnic(a: Progress) {
  if (a.done.includes("picnic")) return "今天已经野餐过了。";
  const b = bookingToday(a);
  if (b?.kind === "picnic" && (!meetingNow(a) || a.place !== "park"))
    return "今天约好在 10:00–15:00 到滑梯公园花亭野餐。";
  if (!a.bag.bento) return "请带上训练便当，麦穗面包屋有烤箱。";
  if (b?.kind === "picnic") {
    a.outing = b.id;
    a.bookings = a.bookings.filter((other) => other !== b);
  }
  a.bag.bento--;
  a.stamina = Math.min(100, a.stamina + 70);
  a.done.push("picnic");
  a.minute += 20;
  if (!a.outing) return "在花亭享用了便当，恢复了体力。";
  const id = a.outing;
  const peer = shareBond(a, id, 12);
  peer.stamina = Math.min(100, peer.stamina + 70);
  a.done.push("shared");
  rememberMoment(a, "picnic", id);
  return "和" + roster[id] + "分享了午餐，感情加深了。去河堤散步吧！";
}

export function outdoors(
  a: Progress,
  s: Site,
  finish: (message: string) => void,
  close: () => void,
): PopUp | string | undefined {
  function confirm(body: string, label: string, act: () => string): PopUp {
    return {
      title: s.label,
      body,
      actions: [
        { label, run: () => finish(act()) },
        { label: "离开", run: close },
      ],
    };
  }
  switch (s.event) {
    case "cook":
      return confirm(
        "胡萝卜 ×2 和面包 ×1，烘烤 15 分钟。便当能恢复 70 体力，周末还可以带去野餐。",
        "制作一份",
        () => cook(a),
      );
    case "outing": {
      if (!weekend(a.day)) return "周六、周日来这里约同学散步。记得带上便当！";
      if (a.outing) return "今天的同行伙伴是" + roster[a.outing] + "。在公园花亭野餐后，去河堤折返跑吧。";
      if (activePlan(a)) return "今天还有合练约定，先去赴约吧。";
      if (bookingToday(a)) return "今天有其他约定，按 J 查看手帐。";
      if (a.done.includes("picnic") || a.done.includes("river"))
        return "今天已经游玩过了，下个休息日再来约同学吧。";
      const friends = scheduled
        .filter((id) => id !== a.player && !reserved(a, id, a.day))
        .sort((x, y) => (a.hearts[y] ?? 0) - (a.hearts[x] ?? 0));
      return {
        title: s.label,
        body:
          a.player === "trainer"
            ? "约一位同学去滑梯公园吃便当，再去河堤为她计时。"
            : "约一位同学去滑梯公园吃便当，再去河堤跑一趟。",
        actions: [
          ...friends.map((id) => ({
            label: roster[id]!,
            run: () => {
              a.outing = id;
              finish("与" + roster[id] + "同行 · 下一站，滑梯公园花亭");
            },
          })),
          { label: "离开", run: close },
        ],
      };
    }
    case "play":
      if (a.done.includes("play")) return "滑梯上的花瓣又飘了起来。";
      return confirm("在滑梯上吹一会儿风，恢复 20 点体力。", "滑下来", () => {
        a.done.push("play");
        a.stamina = Math.min(100, a.stamina + 20);
        return "呼，像回到了小时候！";
      });
    case "picnic": {
      const date = bookingToday(a);
      const partner = date?.kind === "picnic" ? date.id : a.outing;
      return confirm(
        (partner ? "和" + roster[partner] + "一起" : "坐下来") + "吃一份便当，休息 20 分钟。",
        "开始野餐",
        () => picnic(a),
      );
    }
    case "long_run":
      if (bookingToday(a)?.kind === "picnic") return "今天有野餐约定，先去公园花亭和同学分享便当吧。";
      if (a.done.includes("river")) return "今天的折返跑已完成，明天再来。";
      if (a.riverStep >= 0) return "按 E 继续跑向下一面旗。";
      if (a.outing && !a.done.includes("shared")) return "先去滑梯公园花亭，和同学一起吃便当吧。";
      if (a.stamina < 20) return "需要 20 点体力，先在长椅上歇一会儿。";
      if (a.outing && (a.lives[a.outing]?.stamina ?? 100) < 20)
        return roster[a.outing] + "体力不足，折返跑需要双方各有 20 点体力。";
      return confirm(
        "从中央向西，折返向东，再回到中央。" + (a.outing ? "双方各" : "") + "消耗 20 体力，完成可增加 2 点体能。",
        "开始折返跑",
        () => {
          if (a.outing) studentSlot(a, a.outing).stamina -= 20;
          a.stamina -= 20;
          a.riverStep = 0;
          return "沿着河堤跑向西边的旗帜 · 按 E 自动前往";
        },
      );
  }
}

export function finishOuting(a: Progress) {
  if (a.done.includes("river")) return "今日已完成";
  a.riverStep = -1;
  a.done.push("river");
  a.fitness += 2;
  const id = a.outing;
  if (id && a.done.includes("shared")) {
    const peer = shareBond(a, id, 8);
    peer.fitness += 2;
    a.done.push("outing");
    a.outing = null;
    rememberMoment(a, "river", id);
    return "和" + roster[id] + "完成周末散步 · 体能 +2 · 好感提升";
  }
  return "河堤折返跑完成 · 体能 +2";
}
