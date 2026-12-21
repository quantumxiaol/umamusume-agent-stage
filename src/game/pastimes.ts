import type { Activity } from "./invitations";
import students from "./students.json";
import { isStaff } from "./roles";
import { clamp, type Place } from "./world";

export const visitMinutes = 15;
export const periods = {
  noon: { title: "午休", decide: 660, arrive: 735, meet: 755, finish: 790 },
  evening: { title: "放学后", decide: 1080, arrive: 1170, meet: 1180, finish: 1220 },
} as const;
export type Period = keyof typeof periods;
export const periodsOfDay = Object.keys(periods) as Period[];

export type Needs = { energy: number; fullness: number; mood: number };
function activity(
  place: Place,
  title: string,
  effect: [number, number, number],
  thought: string,
  invite: string,
  exchange: [string, string],
  price = 0,
) {
  return { place, title, effect, thought, invite, exchange, price };
}
export const pastimes = {
  meal: activity(
    "cafeteria",
    "吃套餐",
    [12, 62, 4],
    "今天的套餐好香……",
    "我留了个靠窗的位置，一起吃饭吗？",
    ["要不要分你一点焗饭？", "那你也尝尝我的玉子烧！"],
    35,
  ),
  bread: activity(
    "bakery_shop",
    "尝新面包",
    [8, 46, 10],
    "赶上刚出炉的那一盘了！",
    "刚出炉的胡萝卜面包，一起来尝尝？",
    ["这次里面加了奶油！", "给室友也带一份吧。"],
    20,
  ),
  bento: activity(
    "goddess_plaza", "在广场吃便当", [12, 62, 4], "坐在树荫下吃便当吧。",
    "我带了便当，要一起去广场吃吗？", ["你也带了便当呀！", "这边有树荫，坐一起吧。"], 35,
  ),
  sandwich: activity(
    "main_lobby", "在大厅吃三明治", [8, 46, 10], "今天换个地方吃面包。",
    "我在大厅的休息区，要一起吃三明治吗？", ["今天夹了什么？", "鸡蛋和胡萝卜丝！"], 20,
  ),
  rest: activity("infirmary", "闭目小憩", [42, -4, 9], "稍微闭一会儿眼睛……", "想在这儿安静地歇一会儿。", [
    "好好休息一下吧。",
    "嗯，晚点再见。",
  ]),
  study: activity(
    "library",
    "翻阅比赛年鉴",
    [-6, -5, 11],
    "这一圈的配速好特别。",
    "找到一本旧年鉴，想一起看看最后的直道吗？",
    ["她从这里开始加速的。", "原来入弯就准备好了。"],
  ),
  tactics: activity(
    "clubroom",
    "研究弯道路线",
    [-4, -4, 11],
    "再推演一次弯道。",
    "我在白板上画了两条路线，一起来研究一下？",
    ["如果从外侧超越呢？", "那得留点力气上直道。"],
  ),
  fountain: activity(
    "goddess_plaza",
    "在喷泉边歇脚",
    [15, -5, 16],
    "水面好像在发光。",
    "来喷泉边坐会儿吧，风很舒服。",
    ["看，水面闪闪发亮！", "像一颗颗小星星。"],
  ),
  flowers: activity(
    "shopping_street",
    "逛花铺",
    [6, -6, 18],
    "这束花很适合摆在窗边。",
    "想去看花铺的新品，能陪我挑一束吗？",
    ["这支粉色的怎么样？", "很适合放在书桌上。"],
  ),
  shrine: activity("shrine", "为下次比赛祈愿", [11, -4, 14], "希望大家都能顺利完赛。", "要一起去许个愿吗？", [
    "刚才许了什么愿？",
    "保密，等比赛结束再说！",
  ]),
  river: activity(
    "riverbank",
    "听河风",
    [14, -6, 15],
    "风吹过来的时候，心也静了。",
    "想到河堤走走，一起去吹吹风吧。",
    ["电车又从桥上经过了。", "听，声音慢慢变远啦。"],
  ),
  park: activity(
    "park",
    "在公园散步",
    [10, -6, 17],
    "今天的云像胡萝卜。",
    "一起去公园散散步吧，我发现了一条小路。",
    ["这条小路通到哪里？", "走到花亭就知道啦！"],
  ),
} as const;
export type Pastime = keyof typeof pastimes;
export const isPastime = (value: unknown): value is Pastime =>
  typeof value === "string" && Object.hasOwn(pastimes, value);

export const motives = {
  hungry: "肚子饿了，先填饱肚子",
  tired: "有点累，先休息一下",
  comfort: "想换个心情",
  interest: "今天想做点喜欢的事",
  change: "上次去过了，今天换个地方",
  friend: "想约熟悉的同学一起去",
  invited: "收到了同学的邀请",
  practice: "想弄明白训练中的问题",
  quieter: "原来的地方人多，换个清静的去处",
};
export type Choice = {
  kind: Pastime;
  reason: keyof typeof motives;
  peer?: string;
  invited?: string;
  reply?: "joined" | "declined";
  result?: "done" | "missed";
};
export type Choices = Record<string, Choice>;
export type DailyLife = {
  day: number;
  needs: Record<string, Needs>;
  noon: Choices;
  evening: Choices;
};

export function adjust(s: Needs, ...[energy, fullness, mood]: [number, number, number]) {
  s.energy = clamp(s.energy + energy, 0, 100);
  s.fullness = clamp(s.fullness + fullness, 0, 100);
  s.mood = clamp(s.mood + mood, 0, 100);
}
// A group leaves a memory per companion, but a participant eats or trains once.
export function attend(life: DailyLife, id: string, kind: Activity) {
  const n = life.needs[id];
  if (!n) return;
  if (kind === "meal") adjust(n, ...pastimes.meal.effect);
  else if (kind === "coffee") adjust(n, 6, 10, 8);
  else if (kind === "strength" || kind === "swim") adjust(n, -15, -8, 5);
  else adjust(n, 0, 0, 6);
}

export function makeLife(day: number, previous?: DailyLife): DailyLife {
  const needs: Record<string, Needs> = {};
  for (const [index, id] of Object.keys(students).entries()) {
    const yesterday = previous?.needs[id];
    needs[id] = {
      energy: Math.min(100, 55 + ((day * 17 + index * 23) % 30) + Math.floor((yesterday?.energy ?? 72) / 5)),
      fullness: 42 + ((day * 11 + index * 29) % 42),
      mood: Math.min(100, 13 + ((day * 23 + index * 17) % 38) + Math.floor((yesterday?.mood ?? 68) / 2)),
    };
  }
  return { day, needs, noon: {}, evening: {} };
}

const student = (id: unknown): id is string => typeof id === "string" && Object.hasOwn(students, id);
export function readLife(raw: DailyLife | undefined, day: number) {
  const life = makeLife(day);
  if (raw?.day !== day) return life;
  for (const id of Object.keys(students)) {
    const n = raw.needs?.[id];
    if (
      n &&
      [n.energy, n.fullness, n.mood].every((value) => Number.isInteger(value) && value >= 0 && value <= 100)
    )
      life.needs[id] = { energy: n.energy, fullness: n.fullness, mood: n.mood };
  }
  for (const period of periodsOfDay) {
    const list = life[period];
    for (const id of Object.keys(students)) {
      const c = raw[period]?.[id];
      if (!c || !isPastime(c.kind) || typeof c.reason !== "string" || !Object.hasOwn(motives, c.reason))
        continue;
      const choice: Choice = { kind: c.kind, reason: c.reason };
      if (student(c.peer) && c.peer !== id) choice.peer = c.peer;
      if (!choice.peer && (student(c.invited) || isStaff(c.invited) || c.invited === "trainer") && c.invited !== id)
        choice.invited = c.invited;
      if (choice.invited && (c.reply === "joined" || c.reply === "declined")) choice.reply = c.reply;
      if (c.result === "done" || c.result === "missed") choice.result = c.result;
      list[id] = choice;
    }
    for (const [id, c] of Object.entries(list)) {
      if (c.peer && (list[c.peer]?.peer !== id || list[c.peer]?.kind !== c.kind)) delete c.peer;
    }
  }
  return life;
}
