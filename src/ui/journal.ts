import { unread } from "../game/letters";
import {
  slotFor,
  practiceTime,
  bookingToday,
  expired,
  meetingNow,
  summary,
  type Booking,
} from "../game/invitations";
import { collection } from "../game/bonds";
import { isStaff, isStudent, type StaffId } from "../game/roles";
import { duties, onRecord, shiftMinutes, shiftPay } from "../game/staff";
import { raceGoal, recap, weekend, weekNumber } from "../game/calendar";
import { activePlan, inviting } from "../game/friendship";
import { scheduled } from "../game/schedule";
import { clock, roster, tasks } from "../game/life";
import type { Campus } from "../game/simulation";
import { names, regions, regionOf, stamps, tour } from "../game/world";
import { homeOf } from "../game/residents";
import { displayName } from "../game/trainer";
import { button, escapeText } from "./elements";

function appointment(g: Campus) {
  const a = g.a,
    p = a.plan;
  const { start: meetStart, end: meetEnd } = practiceTime(p);
  const id = p?.id ?? scheduled.find((key) => inviting(a, key));
  if (!id) return "";
  const name = roster[id]!;
  let text = "",
    actions = "";
  if (!p) {
    text = "14:30 前可约一位同学训练，点击名字去找她。";
    actions = scheduled
      .filter((key) => inviting(a, key))
      .map((key) =>
        button(
          "friend/" + key,
          roster[key] +
            " · " +
            names[g.where(key).place] +
            (a.partners[key] ? " ♥" + a.partners[key] : ""),
        ),
      )
      .join("");
  } else if (activePlan(a)) {
    if (a.player === id) text = "切换到其他角色后，可继续与" + name + "的约定。";
    else if (a.minute >= meetEnd && !g.lap) text = "今天错过了合练，明天再约吧。";
    else {
      text =
        name +
        " · " +
        clock(meetStart) +
        "–" +
        clock(meetEnd) +
        " 在训练场看台旁见面，" +
        (a.player === "trainer" ? "到场边选择指导项目。" : "交谈后一起跑一圈。");
      if (!g.lap) {
        actions = button("friend/" + id, "前往看台", "primary");
        if (a.minute < 870 && meetStart > 870) actions += button("wait/870", "等到放学");
        if (a.minute < meetStart) actions += button("wait/" + meetStart, "等到 " + clock(meetStart));
        actions += button("cancel-date/practice", "取消约定");
      }
    }
  } else
    text =
      p.state === "declined"
        ? "今天自由活动，明天可以再约。"
        : (a.player === "trainer" ? "已完成对" + name + "的场边指导" : "与" + name + "合练完成") +
          (p.state === "record" ? " · 新纪录！" : " · 明天再见");
  return (
    "<h2>" +
    (a.player === "trainer" ? "放学后指导训练" : "放学后一起跑一圈") +
    "</h2><p>" +
    text +
    '</p><div class="sites">' +
    actions +
    "</div>"
  );
}

function datePlan(g: Campus, b: Booking) {
  const a = g.a;
  const slot = slotFor(b);
  const ended = expired(a, b);
  const line = ended
    ? (b.together ? "已碰面，今天的同行时间结束了。" : "已过约定时间，明天再约吧。")
    : b.together
      ? b.kind === "home"
        ? "正在结伴回寮。"
        : "正在同行，到咖啡小站一起坐坐。"
      : meetingNow(a) === b
        ? roster[b.id] + "正在等你。 " + slot.note
        : slot.note;
  const actions =
    ended || g.lap
      ? ""
      : '<div class="sites">' +
        (b.day === a.day && a.minute < slot.start ? button("wait/" + slot.start, "等到见面时间") : "") +
        (b.day === a.day
          ? button(
              "date/" + b.kind,
              b.together ? (b.kind === "home" ? "继续回寮" : "去咖啡小站") : "前往约定地点",
              "primary",
            )
          : "") +
        (b.kind === "picnic" && !a.bag.bento ? button("go/bakery_shop", "准备便当") : "") +
        button("cancel-date/" + b.kind, "取消约定") +
        "</div>";
  return (
    '<div class="tour"><h2>和' +
    roster[b.id] +
    "的约定</h2><p>" +
    summary(a.day, b) +
    "<br>" +
    line +
    "</p>" +
    actions +
    "</div>"
  );
}

function outing(g: Campus) {
  const a = g.a;
  const step = a.done.includes("outing")
    ? "✓ 一起吃了便当，完成了折返跑。"
    : a.outing
      ? "同行 · " + roster[a.outing] + (a.done.includes("shared") ? " · 去河堤起跑旗" : " · 去公园花亭野餐")
      : bookingToday(a)
        ? "今天已有约定，按手帐里的时间赴约。"
        : "周末在站前公告板约同学散步。用 2 根胡萝卜和 1 个面包做便当，去公园野餐，再去河堤折返跑。";
  return (
    "<h2>府中散步 · 便当 ×" +
    a.bag.bento +
    "</h2><p>" +
    step +
    '</p><div class="sites">' +
    (["bakery_shop", "station", "park", "riverbank"] as const)
      .map((p) => button("go/" + p, names[p]))
      .join("") +
    "</div>"
  );
}

function calendar(g: Campus) {
  const a = g.a,
    w = a.week;
  const schedule = ["一", "二", "三", "四", "五", "六", "日"]
    .map(
      (d, i) =>
        '<span class="' +
        (i === (a.day - 1) % 7 ? "today" : "") +
        '">' +
        d +
        "<small>" +
        (i >= 5 ? "比赛" : "上课") +
        "</small></span>",
    )
    .join("");
  const status =
    w.result === null
      ? w.enrolled
        ? "已报名 · 周末到起跑旗参赛"
        : "到公告栏报名"
      : "成绩 " + w.result.toFixed(1) + " 秒";
  return (
    "<h2>第 " +
    weekNumber(a.day) +
    ' 周 · 校内赛</h2><div class="week">' +
    schedule +
    "</div><p>听课 " +
    w.lessons +
    "/2　跑圈 " +
    w.laps +
    "/2　" +
    (w.bonus ? "✓ 已获 120 金" : "达成 +120 金") +
    "<br>单圈目标 " +
    raceGoal(a.day) +
    " 秒 · " +
    status +
    "</p>" +
    '<div class="sites">' +
    button("board", "大厅公告栏") +
    button("go/training_ground", "前往训练场") +
    "</div>" +
    (a.lastWeek ? "<p>上周 · " + recap(a.lastWeek, a.day - 7) + "</p>" : "")
  );
}

function staffJournal(g: Campus, id: StaffId) {
  const a = g.a;
  const work = duties[id];
  const done = work.filter((d) => onRecord(a, d)).length;
  const cards = work.map((task) => {
    const finished = onRecord(a, task);
    const status = finished ? "已完成" : shiftMinutes + " 分钟";
    return button(
      "shift/" + task.event,
      (finished ? "✓ " : "◇ ") + task.title + "<small>" + names[task.place] + " · " + status + "</small>",
    );
  });
  const hint = done === work.length
    ? "今天的值勤都完成了，辛苦了！"
    : "点选工作，自动前往值勤地点。每项津贴 " + shiftPay + " 金。";
  return `<h2>今日值勤　${done} / ${work.length}</h2><div class="tasks">${cards.join("")}</div>
    <p>${hint}　学识 ${a.knowledge}</p>`;
}

export function journalPanel(g: Campus) {
  const a = g.a;
  return (
    '<div class="switch"><b>' +
    escapeText(displayName(a)) +
    " · " +
    homeOf(a.player).label +
    "</b>" +
    (!g.lap ? button("home", isStudent(a.player) ? "回寝室" : "回办公室") : "") +
    button("mine", "个人回忆") +
    "</div>" +
    '<div class="switch">' + button("notes", "手帐随笔 " + (a.notebook?.entries.length ?? 0)) +
    button("mail", unread(a) ? "信匣 · " + unread(a) + " 封未读" : "信匣与写信", unread(a) ? "primary" : "") + "</div>" +
    (!g.lap ? button("story", "羁绊故事　·　纪念册 " + collection(a) + " 本", "open-story") : "") +
    (a.player === "trainer"
      ? '<div class="sites">' +
        button(
          "team",
          "担当 · " + (a.team.lead ? roster[a.team.lead] : "选择学员") + "　训练档案",
          "primary",
        ) +
        "</div>"
      : "") +
    (a.tokyoBest ? "<p>东京赛场 · 个人最佳 " + a.tokyoBest.toFixed(1) + " 秒</p>" : "") +
    (isStaff(a.player) ? staffJournal(g, a.player) :
      "<p>" + (a.player === "trainer" ? "本周指导 " + a.week.laps + " 圈" : "体能 " + a.fitness) +
      "　学识 " + a.knowledge +
      (isStudent(a.player) ? "　最佳圈速 " + (a.record ? a.record.toFixed(1) + " 秒" : "—") : "") + "</p>") +
    '<div class="tour"><h2>迎新巡礼　' +
    Math.max(0, a.tourStep) +
    " / 7</h2><p>从两寮之间出发，经过正门、林荫大道、拱廊和喷泉，走进钟楼大厅。</p>" +
    (a.tourStep === tour.length
      ? "已完成 · 获得 200 金和 3 个面包"
      : button(
          "follow",
          a.tourStep < 0 ? "出发去宿舍" : "继续前往" + tour[a.tourStep]!.label,
          "primary",
        )) +
    "</div>" +
    (isStaff(a.player) ? "" : `<h2>今日课程</h2><div class="tasks">${button("go/classroom", weekend(a.day) ? "周末休课 · 前往教室" : a.done.includes("lesson") ? "✓ 上午课已完成" : a.minute < 720 ? "战术教室 · 中午前听课" : "明早开课 · 查看教室")}${button("home", a.player === "trainer" ? "返回办公室" : "返回寝室")}</div>`) +
    a.bookings.map((b) => datePlan(g, b)).join("") +
    (a.done.includes("shopping") ? "<h2>✓ 今天已结伴逛完商店街</h2>" : "") +
    (isStaff(a.player) ? "" : appointment(g) + calendar(g) + outing(g)) +
    '<h2>今日安排</h2><div class="tasks">' +
    tasks
      .filter((t) => !isStaff(a.player) || t.flag !== "practice")
      .map((t) =>
        button(
          "go/" + t.place,
          "<span>" +
            (a.done.includes(t.flag) ? "✓ " : "◇ ") +
            t.title +
            "</span><small>" +
            (a.done.includes(t.flag) ? "已完成" : "+" + t.reward + " 金") +
            "</small>",
        ),
      )
      .join("") +
    "</div><h2>校园集章　" +
    a.visited.filter((p) => stamps.includes(p)).length +
    " / " +
    stamps.length +
    "</h2><p>" +
    a.visited
      .filter((p) => stamps.includes(p))
      .map((id) => names[id])
      .join(" · ") +
    "</p><p>探索足迹 · " +
    new Set(a.visited.map(regionOf)).size +
    " / " +
    regions.length +
    "</p><footer>" +
    button(
      "map",
      stamps.every((p) => a.visited.includes(p)) ? "已领取 300 金" : "走遍校园可得 300 金",
      "primary",
    ) +
    "</footer>"
  );
}
