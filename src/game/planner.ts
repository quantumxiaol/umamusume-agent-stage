import { weekend } from "./calendar";
import {
  activities,
  allKinds,
  appointments,
  canSchedule,
  expired,
  fingerprint,
  isStudent,
  preference,
  slotFor,
  type Activity,
  type Invitation,
} from "./invitations";
import type { Progress } from "./life";
import type { Place } from "./world";

// The director picks a kind and handles consent. Dates, locations and edits are
// derived from the player's own words, never from a model-supplied coordinate.
const topics: Record<Activity, RegExp> = {
  practice: /跑圈|合练|配速|计时|训练场|跑步|一起跑|短跑|冲刺|练跑/,
  shopping: /逛街|逛逛|逛商店|花铺|买东西/,
  picnic: /野餐|便当/,
  meal: /食堂|午饭|午餐|早饭|晚饭|晚餐|吃饭|吃个饭/,
  coffee: /咖啡|喝茶|下午茶|喝点东西/,
  study: /自习|看书|复习|读书|学习|功课/,
  research: /年鉴|研究比赛|录像|研究赛道/,
  swim: /游泳|泳池|泳道/,
  strength: /力量|健身|杠铃/,
  interview: /办公室|面谈|训练计划/,
  review: /复盘|总结比赛/,
  prayer: /参拜|神社|祈愿|祈福/,
  spectate: /观赛|看比赛|看场比赛|观看比赛/,
  stroll: /散步|散散步|走一走|走走/,
  visit: /寝室|做客|串门/,
  home: /回寮|回家|回宿舍/,
};
function numeral(s: string) {
  if (/^\d+$/.test(s)) return Number(s);
  const digit = (c: string) => "零一二三四五六七八九".indexOf(c.replace("两", "二"));
  const [x, y] = s.split("十");
  if (y !== undefined) return (x ? digit(x) : 1) * 10 + (y ? digit(y) : 0);
  return s.length === 1 ? digit(s) : NaN;
}
function dayOf(day: number, s: string) {
  if (/后天/.test(s)) return day + 2;
  if (/明天|明早|明晚|明日/.test(s)) return day + 1;
  if (/今天|今早|今晚|今日/.test(s)) return day;
  const m = s.match(/(下|这|本)?(?:周|星期|礼拜)([一二三四五六日天末])/);
  if (!m) return;
  if (m[2] === "末" && weekend(day) && m[1] !== "下") return day;
  const target = "一二三四五六日".indexOf(m[2]!.replace("天", "日").replace("末", "六"));
  const date = day - ((day - 1) % 7) + target;
  return date + (m[1] === "下" || (!m[1] && date < day) ? 7 : 0);
}
function timeOf(text: string, defaultStart: number) {
  const match = text
    .replace(/(?:周|星期|礼拜)[一二三四五六日天末]/g, "")
    .match(
      /(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[:：](\d\d)|[点时](半|一刻|三刻|\d{1,2}|[零一二两三四五六七八九十]{1,3}(?=分))?)/,
    );
  if (!match) return;
  let h = numeral(match[1]!);
  const part = match[2] ?? match[3];
  const minute = !part ? 0 : part === "半" ? 30 : part === "一刻" ? 15 : part === "三刻" ? 45 : numeral(part);
  if (minute >= 60 || h >= 24) return NaN;
  // 中午十一点 is still 11:00. Only the hours just after noon wrap to the afternoon.
  const afternoon = /中午/.test(text)
    ? h >= 1 && h <= 3
    : /下午|晚上|今晚|明晚|傍晚/.test(text) ||
      (!match[2] && !/早|上午/.test(text) && h < 7 && defaultStart >= 720);
  if (h < 12 && afternoon) h += 12;
  return h * 60 + minute;
}
function requestedPlace(text: string, kind: Activity): Place | undefined {
  if (kind === "stroll") {
    if (/河堤|河边/.test(text)) return "riverbank";
    if (/公园/.test(text)) return "park";
    if (/广场|喷泉/.test(text)) return "goddess_plaza";
  }
  if (kind === "coffee") {
    if (/面包屋|面包店/.test(text)) return "bakery_shop";
    if (/商店街|小站/.test(text)) return "shopping_street";
  }
}
const lengths: Partial<Record<Activity, number>> = {
  practice: 90,
  shopping: 90,
  picnic: 90,
  spectate: 90,
  home: 90,
};
export function planInvitations(a: Progress, id: string, raw: string): Invitation[] {
  if (!isStudent(id)) return [];
  const text = raw.normalize("NFKC").replace(/\s+/g, "");
  if (/不想|不要取消|不取消|别取消|不用取消|别改|不要改|不改了|不去.*[？?]$/.test(text)) return [];
  const cancel = /取消|不约了|不去[了啦]|不练了|改天再/.test(text);
  const move = !cancel && /改[到为成约在去]|改一下|另约|换到|换成|推迟|挪到|提前|延后|延期/.test(text);
  const requested = move
    ? text.split(/改[到为成约在去]|换[到成]|推迟到?|挪到|延后到?|提前到?/).at(-1)!
    : text;
  const kinds = allKinds.filter((k) => topics[k].test(requested));
  const date = dayOf(a.day, requested);
  const options: Invitation[] = [];
  let current = appointments(a, a.day).filter((b) => b.id === id && !expired(a, b));
  if (cancel || move) {
    const named = current.filter((o) =>
      topics[o.kind].test(move ? text.slice(0, text.length - requested.length) : text),
    );
    if (named.length) current = named;
    else if (cancel && kinds.length) return [];
    if (current.length !== 1) return [];
    const b = current[0]!;
    if (cancel) {
      if (date && b.day !== date) return [];
      return [{ ...b, operation: "cancel", previous: fingerprint(b) }];
    }
  }
  const original = move ? current[0] : undefined;
  const before = original && slotFor(original);
  for (const kind of kinds.length ? kinds : original ? [original.kind] : allKinds) {
    const base = activities[kind];
    let day = date ?? original?.day ?? a.day;
    if (kind === "picnic" && !date && !original) {
      const next = availablePicnic(a, id);
      if (!next) continue;
      day = next.day;
    }
    const same = kind === original?.kind;
    const location = requestedPlace(requested, kind) ?? (same ? original?.place : undefined);
    const baseStart = same ? before!.start : base.start;
    let start = timeOf(requested, baseStart);
    const shift = original && text.match(/(推迟|延后|提前)(半|[一二两三四五六七八九十]+|\d+)(小时|分钟)/);
    if (shift) {
      const n = shift[2] === "半" ? 0.5 : numeral(shift[2]!);
      start = before!.start + (shift[1] === "提前" ? -1 : 1) * n * (shift[3] === "小时" ? 60 : 1);
    }
    if (start === undefined && kind === "meal" && /晚/.test(requested)) start = 1080;
    if (start === undefined && kind === "meal" && /早/.test(requested)) start = 480;
    if (start === undefined && same) start = baseStart;
    if (start === undefined && /现在|马上|立刻/.test(requested) && day === a.day)
      start = Math.ceil(a.minute + 1);
    if (start !== undefined && (!Number.isInteger(start) || start < 420 || start >= 1400)) continue;
    const offer: Invitation = {
      kind,
      id,
      day,
      ...(location ? { place: location } : {}),
      ...(start === undefined
        ? {}
        : {
            start,
            end: Math.min(1439, start + (same ? before!.end - before!.start : (lengths[kind] ?? 60))),
          }),
      ...(original ? { operation: "move", previous: fingerprint(original) } : {}),
    };
    if (canSchedule(a, offer)) options.push(offer);
  }
  return options.sort((p, q) => Number(preference(id, q.kind)) - Number(preference(id, p.kind)));
}
function availablePicnic(a: Progress, id: string) {
  for (let day = a.day; day <= a.day + 7; day++) {
    const b = { kind: "picnic" as const, id, day };
    if (canSchedule(a, b)) return b;
  }
}
