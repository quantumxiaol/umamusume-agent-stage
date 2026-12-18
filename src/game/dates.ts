import { attend } from "./pastimes";
import { interruptFreeTime } from "./autonomy";
import { advanceCommunity, rememberMoment } from "./community";
import { meetingNow, slotFor, type Activity, type Booking } from "./invitations";
import { roster, studentSlot, type Progress } from "./life";
import { dist } from "./world";

type Scene = {
  line: string;
  action: string;
  minutes: number;
  price?: number;
  energy?: number;
  study?: number;
};
export const scenes: Partial<Record<Activity, Scene>> = {
  meal: {
    line: "窗口还有两份热腾腾的套餐，坐靠窗的座位吧。",
    action: "一起用餐",
    minutes: 25,
    price: 35,
    energy: 40,
  },
  coffee: {
    line: "刚磨好的豆子好香。聊聊最近的训练吧？",
    action: "坐下喝咖啡",
    minutes: 20,
    price: 20,
    energy: 20,
  },
  study: { line: "我把错题整理成一页了，可以帮我看看吗？", action: "一起自习", minutes: 35, study: 2 },
  research: {
    line: "去年这场比赛，领先的位置在最后一个弯道变了。",
    action: "翻阅比赛年鉴",
    minutes: 40,
    study: 2,
  },
  swim: { line: "今天先练换气，再游两组折返。", action: "开始游泳训练", minutes: 30, energy: -12 },
  strength: {
    line: "准备好啦，深蹲的次数就拜托你帮我数了。",
    action: "开始力量训练",
    minutes: 30,
    energy: -18,
  },
  interview: { line: "这次，我想聊聊下一场比赛的目标。", action: "讨论训练目标", minutes: 20, study: 1 },
  review: {
    line: "我在战术板上画了最后一段直道。一起看看吧？",
    action: "复盘末段配速",
    minutes: 30,
    study: 1,
  },
  prayer: { line: "在铃声停下前，许一个只有自己知道的愿望吧。", action: "一同祈愿", minutes: 15 },
  spectate: { line: "发令了！注意前排的步幅变化。", action: "观看草地赛", minutes: 45, study: 2 },
  stroll: { line: "这里的风真舒服，走慢一点吧。", action: "一起散步", minutes: 20, energy: 12 },
  visit: { line: "欢迎来玩，给你留了一个靠窗的位子。", action: "坐下聊聊", minutes: 20, energy: 10 },
  home: { line: "走吧，我们一起回宿舍区。", action: "一起回寮", minutes: 0 },
};
export function finishDate(a: Progress, b: Booking) {
  const scene = scenes[b.kind],
    slot = slotFor(b);
  if (!scene || meetingNow(a) !== b) return "约定时间已过。";
  if (
    b.kind === "home"
      ? !b.together || a.place !== "dormitory"
      : a.place !== slot.place || dist(a.pos, slot.pos) > 4
  )
    return "请先到约定地点会合。";
  const { energy = 0, price = 0, minutes, study = 0 } = scene;
  if (a.minute + minutes >= 1440) return "今天太晚了，请另约时间。";
  if (a.coins < price) return "金币不足，还需要 " + (price - a.coins) + " 金。";
  const training = energy < 0;
  const trainer = a.player === "trainer";
  const ownEnergy = training && trainer ? 0 : energy;
  if (a.stamina + ownEnergy < 0 || (a.lives[b.id]?.stamina ?? 100) + energy < 0)
    return "体力不足，请休息后再来。";
  const guest = studentSlot(a, b.id);
  a.coins -= price;
  a.stamina = Math.min(100, a.stamina + ownEnergy);
  guest.stamina = Math.min(100, guest.stamina + energy);
  guest.knowledge += study;
  a.knowledge += study;
  if (training) {
    guest.fitness += 2;
    if (trainer) a.knowledge++;
    else a.fitness += 2;
  }
  if (b.kind === "interview") a.team.lead ??= b.id;
  interruptFreeTime(a, b.id, a.minute, a.minute + minutes);
  a.minute += minutes;
  // Account for time spent together before releasing both schedules.
  advanceCommunity(a);
  attend(a.town.life, a.player, b.kind);
  attend(a.town.life, b.id, b.kind);
  a.done.push("date:" + b.kind);
  a.hearts[b.id] = Math.min(100, (a.hearts[b.id] ?? 0) + 6);
  guest.hearts[a.player] = Math.min(100, (guest.hearts[a.player] ?? 0) + 6);
  a.bookings = a.bookings.filter((other) => other !== b);
  rememberMoment(a, "activity", b.id, slot.title);
  return "和" + roster[b.id] + "完成「" + slot.title + "」 · 好感 +6";
}
