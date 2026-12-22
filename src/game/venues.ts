import { drawLot } from "./vignettes";
import { rememberMoment } from "./community";
import { roster, studentSlot, type Progress } from "./life";
import { reserved } from "./invitations";
import { isStaff, isStudent } from "./roles";
import type { EventId } from "./world";

// minutes, stamina change, coins, knowledge and fitness. All paid activities require confirmation.
const services = {
  research: ["查阅比赛年鉴", "对照往年圈速，整理弯道笔记。", 40, -8, 0, 2, 0],
  meal: ["领取套餐", "今天是胡萝卜焗饭，配一碗玉米浓汤。", 25, 65, -35, 0, 0],
  care: ["躺下休息", "拉上窗帘休息一会儿。", 40, 80, 0, 0, 0],
  duty: ["帮忙整理", "把周末比赛的名单按组别归档，领取值日津贴。", 35, -8, 85, 1, 0],
  planning: ["制定计划", "分析本周训练量，在日志上记下目标。", 20, -5, 0, 1, 0],
  review: ["团队复盘", "观看最后直道的录像，研究如何保留冲刺体力。", 35, -10, 0, 1, 1],
  strength: ["力量训练", "完成三组深蹲和核心训练。", 30, -18, 0, 0, 2],
  swim: ["泳道训练", "练习四个来回的换气和配速。", 30, -12, 0, 0, 1],
  prayer: ["双手合十", "在拜殿前静下心来，许下本学期的心愿。", 10, 20, 0, 0, 0],
  lot: ["抽签", "从竹筒摇出今日的签，附赠一包种子。", 5, 0, -10, 0, 0],
} as const;
export function venue(a: Progress, event: EventId) {
  if (isStaff(a.player) && (event === "strength" || event === "swim")) return;
  if (!Object.hasOwn(services, event)) return;
  const id = event as keyof typeof services;
  const [label, intro, time, energy, coins, study, fitness] = services[id];
  const sign = (n: number) => (n > 0 ? "+" + n : String(n));
  const guiding = a.player === "trainer" && (id === "strength" || id === "swim");
  const trainee = guiding ? a.team.lead : null;
  const gain = isStudent(a.player) || guiding ? fitness : 0;
  const effects = [
    time + " 分钟",
    energy && "体力 " + sign(energy),
    coins && "金币 " + sign(coins),
    study && "学识 " + sign(study),
    gain && "体能 " + sign(gain),
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    label: guiding ? "指导" + label : label,
    body: intro + "每天一次。　" + (trainee ? roster[trainee] + " · " : "") + effects,
    run() {
      if (a.done.includes(id)) return "今天已经完成，明天再来吧。";
      if (a.coins + coins < 0) return "金币不足。";
      if (guiding && !trainee) return "请先在手帐选择担当。";
      if (trainee && reserved(a, trainee, a.day)) return "她已经有约了。";
      if ((trainee ? (a.lives[trainee]?.stamina ?? 100) : a.stamina) + energy < 0)
        return "体力不足，先休息一下。";
      if (a.minute + time >= 1440) return "今天太晚了，明早再来吧。";
      a.done.push(id);
      a.coins += coins;
      const athlete = trainee ? studentSlot(a, trainee) : a;
      athlete.stamina = Math.min(100, athlete.stamina + energy);
      a.knowledge += study + Number(guiding);
      athlete.fitness += gain;
      a.minute += time;
      rememberMoment(a, id, trainee ?? undefined);
      if (id === "lot") {
        drawLot(a, a.day % 3 === 0);
        a.bag.seed++;
        return (
          ["大吉 · 直道上有顺风", "中吉 · 留意身旁的同伴", "小吉 · 早睡明日更有精神"][a.day % 3]! +
          " · 种子 +1"
        );
      }
      return label + "完成 · " + effects;
    },
  };
}
