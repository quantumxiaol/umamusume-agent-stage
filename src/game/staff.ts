import { raceGoal, weekNumber } from "./calendar";
import { rememberMoment } from "./community";
import type { Progress } from "./life";
import { isStaff, roster, staffRoles, type StaffId } from "./roles";
import type { Campus, PopUp, Walker } from "./simulation";
import { world, type EventId, type Place } from "./world";

export const shiftMinutes = 20;
export const shiftPay = 50;

type Duty = { place: Place; event: EventId; title: string; story: string };
export const duties: Record<StaffId, Duty[]> = {
  "akikawa-yayoi": [
    {
      place: "council",
      event: "duty",
      title: "批复学生会提案",
      story: "学生会想把看台的旧遮阳棚换掉。批准！要让来加油的同学们也能舒舒服服地看比赛！",
    },
    {
      place: "training_ground",
      event: "practice",
      title: "巡视跑道",
      story: "最后一个弯道的白线被踩淡了。在场地图上圈出位置，交给整备组补画。",
    },
    {
      place: "office",
      event: "planning",
      title: "签发器材预算",
      story: "给秒表换电池，再给游泳馆添一批浮板。盖上理事长的印章，交给手纲。",
    },
  ],
  "hayakawa-tazuna": [
    {
      place: "main_lobby",
      event: "meet",
      title: "接待新生",
      story: "向新生指了指大厅左侧的楼梯，再在她的导览图上标出战术教室。",
    },
    {
      place: "main_lobby",
      event: "news",
      title: "张贴赛程",
      story: "把周末的集合地点写在公告栏上，顺手夹好被风吹起的报名表。",
    },
    {
      place: "office",
      event: "planning",
      title: "整理值班记录",
      story: "核对完明天的来访预约，把理事长晨间巡视的材料夹在最上面。",
    },
  ],
};

export const onRecord = (a: Progress, task: Duty) => a.done.includes("shift:" + task.event);
export function dutySite(task: Duty) {
  return world[task.place].sites.find((s) => s.event === task.event)!;
}
export function dutyAt(a: Progress, event: EventId) {
  if (isStaff(a.player)) return duties[a.player].find((d) => d.place === a.place && d.event === event);
}

export function staffStation(g: Campus, event: EventId): PopUp | undefined {
  const a = g.a;
  if (!isStaff(a.player)) return;
  const task = dutyAt(a, event);
  const journal = { label: "查看值勤手帐", run: () => g.open("journal") };
  const close = { label: "离开", run: () => g.open(null) };
  if (task) {
    const done = onRecord(a, task);
    const late = a.minute + shiftMinutes >= 1440;
    if (done || late) {
      return {
        title: task.title,
        body: done ? "今天的工作已记在手帐上，辛苦了！" : "已经很晚了，明早再来吧。",
        actions: [journal, close],
      };
    }
    const finish = () => {
      if (onRecord(a, task)) return;
      a.done.push("shift:" + task.event);
      a.minute += shiftMinutes;
      a.knowledge++;
      a.coins += shiftPay;
      rememberMoment(a, "shift", undefined, task.title);
      g.populate();
      g.open(null);
      g.toast(task.title + " · 已记入手帐 · 学识 +1 · 金币 +" + shiftPay);
      g.onSound("reward");
    };
    return {
      title: task.title,
      body: task.story + "　" + shiftMinutes + " 分钟 · 学识 +1 · 津贴 " + shiftPay + " 金",
      actions: [{ label: task.title, run: finish }, close],
    };
  }
  const notices: Partial<Record<EventId, string>> = {
    news: "本周的校内赛周末举行，单圈目标 " + raceGoal(a.day) + " 秒。报名交给参赛学生和训练员。",
    lesson: "上午是学生的战术课，在门口安静地看一会儿吧。",
    practice: "场内正在计时，可以在看台为学生加油。",
    tokyo: "选手正在热身。可以约同学一起来看比赛。",
    long_run: "折返跑由学生参加，沿着河堤散散步吧。",
    outing: "今天可以约学生去公园散步，或到小站喝杯咖啡。",
    swim: "泳道留给正在训练的学生。",
    strength: "器材留给正在训练的学生。",
  };
  const body = notices[event];
  if (body) return { title: staffRoles[a.player], body, actions: [journal, close] };
}

// Staff have their own desk services. They never enter a student's team or dorm booking.
export function meetStaff(g: Campus, w: Walker, id: StaffId): PopUp {
  const a = g.a;
  const director = id === "akikawa-yayoi";
  const actions: PopUp["actions"] = [];
  const here = g.where(id);
  let line = director
    ? "欢迎！有什么能让大家跑得更开心的好点子，尽管告诉我！"
    : "早上好！第一次来学园吗？我可以帮您查找同学和今天的安排哦。";
  if (a.minute >= 1080)
    line = director
      ? "辛苦！今天也好好休息，明天才能精神饱满地迎接挑战！"
      : "辛苦了，明天的安排记得写进手帐。今晚就早点休息吧。";
  else if (a.minute >= 690)
    line = director
      ? "喝彩！看见大家在赛道上努力的样子，我也坐不住啦！"
      : "下午好！有空的话，要不要去看看大厅公告栏上的赛程？";
  if (isStaff(a.player)) {
    line = director
      ? "信赖！手纲，今天的来访就交给你了！"
      : "理事长，今天的提案已经整理好，放在学生会室的桌上了。";
    actions.push({ label: "查看值勤手帐", run: () => g.open("journal") });
  } else if (director) {
    line += "　第 " + weekNumber(a.day) + " 周校内赛，目标 " + raceGoal(a.day) + " 秒。";
    if (a.week.enrolled) line += a.week.result === null ? "已经登记好啦，周末见！" : "本周已完赛！";
    else
      actions.push({
        label: "报名校内赛",
        run: () => {
          a.week.enrolled = true;
          rememberMoment(a, "activity", id, "登记校内赛");
          g.open(null);
          g.toast("批准！周末到训练场起跑旗集合吧！");
        },
      });
    actions.push({ label: "查看手帐", run: () => g.open("journal") });
  } else {
    actions.push({ label: "查询学园日程", run: () => g.open("people") });
    if (!a.done.includes("staff:milk"))
      actions.push({
        label: "领取今日牛奶",
        run: () => {
          if (a.done.includes("staff:milk")) return;
          a.done.push("staff:milk");
          a.bag.milk++;
          rememberMoment(a, "activity", id, "领取今日牛奶");
          g.open(null);
          g.toast("别忘了及时补充体力哦。鲜牛奶 +1");
        },
      });
  }
  actions.push({ label: "回头见", run: () => g.open(null) });
  return { title: roster[id] + " · " + here.label, portrait: id, contact: w, body: line, actions };
}
