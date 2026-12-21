import { groupActivities, groupDetails, isGroupActivity } from "../game/group";
import { maxCompany } from "../game/company";
import { drills } from "../game/coaching";
import { plannerPanel, bindPlanner } from "./planner";
import { canParticipate, slotFor, practiceTime } from "../game/invitations";
import { directory, isStaff, isStudent, staffRoles, type StaffId } from "../game/roles";
import { duties, dutyAt, dutySite, onRecord, shiftMinutes, shiftPay } from "../game/staff";
import { raceGoal, recap, weekend, weekNumber } from "../game/calendar";
import { activePlan, inviting } from "../game/friendship";
import { scheduled } from "../game/schedule";
import { bindStudentFilter, portrait } from "./directory";
import { clock, items, roster, tasks, type Item } from "../game/life";
import { Campus, labelOf, type Page, type PopUp } from "../game/simulation";
import { hallIds, houseOf, isHall, isRoom, nameplate, roomNumber, roomsOn } from "../game/dorms";
import { names, regions, regionOf, stamps, tour, world, type Place } from "../game/world";
import { bindGallery, motionGallery } from "./motions";
import { regionAt } from "../art/guide";
import type { View } from "../art/view";
import { free, route } from "../game/navigation";
import { PeoplePanel } from "./people";
import { homeOf } from "../game/residents";
import { TalkPanel } from "./conversation";
import { bindClock, clockPanel, speedLabel } from "./clock";
import { backupPanel, bindBackup } from "./backup";
import {
  activities,
  pendingInvitation,
  bookingToday,
  expired,
  isActivity,
  meetingNow,
  summary,
  type Booking,
} from "../game/invitations";

const get = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const icon = (i: string) => '<span class="icon ' + i + '"></span>';
const button = (op: string, body: string, cls = "") =>
  '<button class="' + cls + '" data-do="' + op + '">' + body + "</button>";
const itemIds = Object.keys(items) as Item[];
const belt = ["carrot", "milk", "bun", "rose", "seed", "journal", "bag"] as const;
const titles: Record<Page, string> = {
  map: "学园地图",
  bag: "随身背包",
  journal: "学园手帐",
  wardrobe: "扮演与个人存档",
  motions: "动作预览",
  people: "学园动态",
  options: "操作与设置",
  backup: "学园存档",
  clock: "学园时钟",
  team: "担当与训练档案",
  planner: "当面邀约",
  company: "结伴同行",
};
const dayName = (n: number) => "春 " + n + " 日　周" + "一二三四五六日"[(n - 1) % 7];

export class Hud {
  readonly talk: TalkPanel;
  private party = get("#company");
  private memberCount = get("#company span");
  private people: PeoplePanel;
  private overlay = get("#overlay");
  private ui = get("#hud");
  private oldRevision = -1;
  private oldStatus = "";
  private oldBelt = "";
  private oldAction = "";
  private selected = 0;
  private wide = true;
  private resetConfirm = false;
  private action = get("#action");
  private coach = get("#coach");
  private notice = get("#notice");
  private who = get("#where");
  private date = get("#day");
  private coins = get("#coins");
  private time = get("#clock time");
  private rate = get("#clock-speed");
  private meter = get("#stamina");
  private bar = get(".bar div");
  private sun = get("#weather");
  private quick = get("#belt");
  onZoom: (n: number) => void = () => {};
  constructor(
    private g: Campus,
    private view: View,
  ) {
    this.people = new PeoplePanel(g);
    this.talk = new TalkPanel(g, this.overlay);
    get("#loading").hidden = true;
    this.ui.hidden = false;
    this.ui.addEventListener("click", (e) => this.click(e));
    this.overlay.addEventListener("click", (e) => this.click(e));
  }
  private click(e: MouseEvent) {
    const b = (e.target as Element).closest("button");
    if (b?.dataset.do) {
      b.blur();
      this.run(b.dataset.do);
    }
    if (e.target === this.overlay && !this.talk.active) this.g.open(null);
  }
  private run(op: string) {
    const g = this.g;
    const [cmd, value] = op.split("/");
    if (g.coaching) {
      if (cmd === "cue") g.coaching.cue();
      if (cmd === "angle") g.coaching.follow = !g.coaching.follow;
      if (cmd === "retire") g.stopCoaching();
      return;
    }
    if (
      g.observing &&
      ![
        "people",
        "close",
        "person",
        "panel",
        "observe",
        "unwatch",
        "speed",
        "later",
        "forget",
        "clock",
        "rate",
      ].includes(cmd!)
    )
      return;
    if (this.people.command(cmd!, value)) return;
    switch (cmd) {
      case "group":
        if (isGroupActivity(value)) g.leadGroup(value);
        break;
      case "part":
        if (g.leave(value)) {
          g.open(g.a.companions.length ? "company" : null);
          g.toast(value ? roster[value] + "已离队。" : "大家各自去忙了。");
        }
        break;
      case "lead":
        if (g.a.player === "trainer" && !g.lap && value && isStudent(value)) {
          g.a.team.lead = value;
          g.open("team");
          this.overlay.querySelector(".inside")?.scrollTo(0, 0);
        }
        break;
      case "close":
        g.open(null);
        break;
      case "rate":
        g.speed = Number(value);
        g.open(null);
        break;
      case "wait":
        g.waitUntil(Number(value));
        break;
      case "friend": {
        const s = scheduled.includes(value!) && !activePlan(g.a) ? g.where(value!) : activities.practice;
        const near = { x: s.pos.x + 1, y: s.pos.y + 1 };
        g.travel(s.place, free(world[s.place], near.x, near.y) ? near : s.pos);
        break;
      }
      case "date": {
        const b = g.a.bookings.find((b) => b.kind === value && b.day === g.a.day && !expired(g.a, b));
        if (!b) return;
        const spot = slotFor(b);
        if (b.kind === "home" && b.together) {
          g.travel("dormitory");
          break;
        }
        const near = { x: spot.pos.x + 1, y: spot.pos.y + 1 };
        g.travel(
          spot.place,
          b.together ? { x: 47, y: 22 } : free(world[spot.place], near.x, near.y) ? near : spot.pos,
        );
        break;
      }
      case "cancel-date": {
        if (!isActivity(value)) return;
        const date = pendingInvitation(g.a, value);
        if (date)
          g.open({
            title: "取消约定",
            body: "要取消和" + roster[date.id] + "的" + activities[value].title + "吗？",
            actions: [
              { label: "保留约定", run: () => g.open("journal") },
              { label: "确认取消", run: () => g.cancelBooking(value) },
            ],
          });
        break;
      }
      case "board": {
        g.travel("main_lobby", { x: 36, y: 18 });
        break;
      }
      case "follow":
        g.followTour();
        break;
      case "run":
        g.runSection();
        break;
      case "stop":
        g.lap = null;
        g.cancel();
        g.toast("已停止计时");
        break;
      case "switchMap":
        this.wide = !this.wide;
        g.refreshPage();
        break;
      case "go":
        g.travel(value as Place);
        break;
      case "shift": {
        const id = g.a.player;
        if (!isStaff(id)) return;
        const task = duties[id].find((d) => d.event === value);
        if (task) g.travel(task.place, dutySite(task));
        break;
      }
      case "find": {
        const walker = g.walkers.find((w) => w.id === value);
        if (walker) {
          g.open(null);
          g.moveTo(walker, walker);
        }
        break;
      }
      case "locate": {
        const target = g.zone.sites[Number(value)]!;
        g.open(null);
        g.moveTo(target, target);
        break;
      }
      case "cancel":
        g.cancel();
        break;
      case "act":
        g.interact();
        break;
      case "choice":
        if (g.page && typeof g.page !== "string") g.page.actions[Number(value)]?.run();
        break;
      case "talk":
        if (g.page && typeof g.page !== "string" && g.page.contact)
          this.talk.open(g.page, portrait(g.page.contact.id, g.a.place === "training_ground"));
        break;
      case "slot":
        this.slot(Number(value));
        break;
      case "use":
        g.use(value as Item);
        break;
      case "wear":
        g.change(value!);
        break;
      case "change":
        g.change(g.a.player, !g.a.race);
        break;
      case "sound":
        g.a.muted = !g.a.muted;
        g.open("options");
        break;
      case "zoom":
        this.zoom(Number(value));
        break;
      case "reset":
        this.resetConfirm = true;
        g.refreshPage();
        break;
      case "restart":
        g.reset();
        break;
      default:
        if (Object.hasOwn(titles, op)) g.open(op as Page);
    }
    if (op !== "reset") this.resetConfirm = false;
  }
  private zoom(step: number) {
    this.onZoom(step);
    const display = this.overlay.querySelector("output.zoom");
    if (display) display.textContent = this.view.zoom * 100 + "%";
  }
  private slot(i: number) {
    const id = belt[i];
    if (!id) return;
    this.selected = i;
    if (id === "bag" || id === "journal") this.g.open(id);
    else this.g.use(id);
  }
  key(key: string) {
    const g = this.g;
    if (this.talk.active) {
      if (key === "escape") this.talk.close();
      return;
    }
    if (!g.page || g.page === "options") {
      if (key === "+" || key === "=") return this.zoom(1);
      if (key === "-") return this.zoom(-1);
      if (key === "0") return this.zoom(0);
    }
    if (g.coaching) {
      if (key === "e" || key === " ") this.run("cue");
      if (key === "f") this.run("angle");
      if (key === "escape") this.run("retire");
      return;
    }
    if (g.observing) {
      if (key === "escape") this.run(g.page ? "close" : "unwatch");
      else if (key === "v") this.run(g.page ? "close" : "people");
      else if (!g.page && key === " ") this.run("speed");
      else if (!g.page && key === "n") this.run("later");
      return;
    }
    const shortcut: Record<string, Page> = {
      v: "people",
      p: "company",
      m: "map",
      b: "bag",
      j: "journal",
      c: "wardrobe",
      escape: "options",
    };
    if (key === "escape" && g.page) {
      this.run("close");
      return;
    }
    if (g.page && typeof g.page !== "string") {
      if (key === "t" && this.overlay.querySelector('[data-do="talk"]')) this.run("talk");
      if (["enter", "e", " "].includes(key)) this.run("choice/0");
      if (/^[1-9]$/.test(key)) this.run("choice/" + (Number(key) - 1));
      return;
    }
    if (key === "escape" && g.steps.length) this.run("cancel");
    else if (shortcut[key]) this.run(g.page === shortcut[key] ? "close" : shortcut[key]!);
    else if (!g.page) {
      if (/^[1-7]$/.test(key)) this.slot(Number(key) - 1);
      if (key === "e" || key === " " || key === "enter")
        g.lap || g.riverTarget ? g.runSection() : g.interact();
    }
  }
  update() {
    const g = this.g,
      a = g.a;
    this.people.update();
    this.party.hidden = !a.companions.length;
    const count = a.companions.length + "/" + maxCompany;
    if (this.memberCount.textContent !== count) this.memberCount.textContent = count;
    const run = g.coaching;
    this.ui.classList.toggle("coaching", !!run);
    this.coach.hidden = !run;
    if (run) {
      get("#coach strong").textContent = roster[run.id] + " · " + drills[run.drill];
      get("#coach small").textContent =
        run.section + 1 + "/" + run.count + " 段　" + run.seconds.toFixed(1) + " s";
      get<HTMLProgressElement>("#coach progress").value = run.progress;
      const cue = get<HTMLButtonElement>("#coach [data-do=cue]");
      cue.disabled = run.section === run.lastCue;
      cue.textContent = cue.disabled
        ? "✓ 已指令"
        : run.section === run.count - 1
          ? "E · 末段冲刺"
          : "E · 配速指令";
      get("#coach [data-do=angle]").textContent = run.follow ? "F · 场边镜头" : "F · 跟拍学员";
    }
    this.ui.classList.toggle("observing", !!g.observing);
    const stamp = [a.day, Math.floor(a.minute), g.speed, g.zone.id, a.coins, Math.ceil(a.stamina)].join(".");
    if (this.oldStatus !== stamp) {
      this.who.textContent = names[g.zone.id];
      this.date.textContent = dayName(a.day);
      this.coins.textContent = String(a.coins);
      this.sun.className = "icon " + (a.minute < 1110 ? "sun" : "moon");
      this.time.textContent = clock(a.minute);
      this.rate.textContent = speedLabel(g.speed);
      this.rate.classList.toggle("paused", g.speed === 0);
      this.bar.style.width = a.stamina + "%";
      this.meter.title = "体力 " + Math.ceil(a.stamina) + " / 100";
      this.oldStatus = stamp;
    }
    const barKey = [this.selected, ...Object.values(a.bag), a.tourStep].join(".");
    if (this.oldBelt !== barKey) {
      this.quick.innerHTML = belt
        .map((id, i) => {
          const label = id === "bag" || id === "journal" ? titles[id] : items[id].name;
          const count =
            id === "journal" && a.tourStep < 0
              ? '<b class="quest">!</b>'
              : id === "bag" || id === "journal"
                ? ""
                : "<b>" + a.bag[id] + "</b>";
          return (
            '<button data-do="slot/' +
            i +
            '" title="' +
            label +
            " (" +
            (i + 1) +
            ')" aria-label="' +
            label +
            '" class="' +
            (i === this.selected ? "selected" : "") +
            '"><kbd>' +
            (i + 1) +
            "</kbd>" +
            icon(id) +
            count +
            "</button>"
          );
        })
        .join("");
      this.oldBelt = barKey;
    }
    this.notice.hidden = g.noticeTime <= 0 || !!g.page;
    if (this.notice.textContent !== g.notice) this.notice.textContent = g.notice;
    const target = g.near();
    const spot = tour[a.tourStep];
    const nearbyActivity =
      a.companions.length &&
      !g.moving &&
      groupActivities.find((kind) => {
        const slot = activities[kind];
        return (
          canParticipate(a.player, kind) &&
          slot.place === a.place &&
          Math.hypot(slot.pos.x - a.pos.x, slot.pos.y - a.pos.y) < 4 &&
          !a.done.includes("group:" + kind)
        );
      });
    const action =
      g.riverTarget && !g.trip
        ? button("run", "<kbd>E</kbd> 河堤折返跑 · " + (a.riverStep + 1) + "/3")
        : g.lap
          ? button("run", "<kbd>E</kbd> 跑向计时点 <span id='split'></span>") + button("stop", "×")
          : g.trip
            ? button("cancel", "前往" + names[g.trip] + "　×")
            : (target && !g.moving ? button("act", "<kbd>E</kbd> " + labelOf(target, a)) : "") +
              (nearbyActivity
                ? button("group/" + nearbyActivity, "同行 · " + activities[nearbyActivity].title)
                : "") +
              (spot && !g.moving && !nearbyActivity ? button("follow", "巡礼 · " + spot.label + " ›") : "");
    if (this.oldAction !== action) {
      this.action.innerHTML = action;
      this.oldAction = action;
    }
    if (g.lap)
      get("#split").textContent =
        (g.lap.competition ? "目标" + raceGoal(a.day) + "s · " : "") +
        (g.lap.offTrack ? "离道 ×3　" : "") +
        g.lap.seconds.toFixed(1) +
        "s　" +
        g.lap.checkpoint +
        "/6";
    if (this.oldRevision === g.revision) return;
    this.oldRevision = g.revision;
    this.overlay.hidden = !g.page;
    this.ui.inert = !!g.page;
    if (!g.page) {
      this.overlay.replaceChildren();
      return;
    }
    const pg = g.page;
    if (pg === "people" && this.people.refresh(this.overlay)) return;
    const title = typeof pg === "string" ? titles[pg] : pg.title;
    const panel = typeof pg === "string" ? pg : "dialogue";
    const query = this.overlay.querySelector<HTMLInputElement>(".window." + panel + " .student-filter")?.value;
    this.overlay.innerHTML =
      '<section role="dialog" aria-modal="true" aria-label="' +
      title +
      '" class="plate window ' +
      panel +
      '"><header><h1>' +
      title +
      "</h1>" +
      button("close", "×", "close") +
      '</header><div class="inside">' +
      (typeof pg === "string" ? this.render(pg) : this.dialogue(pg)) +
      "</div></section>";
    if (pg === "map") this.drawMap();
    if (pg === "planner") bindPlanner(this.overlay, g);
    if (pg === "clock") bindClock(this.overlay, g);
    if (pg === "backup") bindBackup(this.overlay, g);
    if (pg === "motions") bindGallery(this.overlay);
    bindStudentFilter(this.overlay, query);
    if (pg === "people")
      this.overlay
        .querySelector(".people-list .chosen")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  private dialogue(p: PopUp) {
    const enabled = p.contact && this.talk.enabled;
    return (
      '<div class="talk">' +
      (p.portrait
        ? "<div>" + portrait(p.portrait) + "<small>好感 " + this.g.a.hearts[p.portrait] + "</small></div>"
        : "") +
      "<p>" +
      p.body +
      "</p></div>" +
      (enabled ? button("talk", "<span>•••</span> 自由交谈 <kbd>T</kbd>", "open-talk") : "") +
      "<footer>" +
      p.actions.map((action, i) => button("choice/" + i, action.label, i === 0 ? "primary" : "")).join("") +
      "</footer>"
    );
  }
  private appointment() {
    const a = this.g.a,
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
              names[this.g.where(key).place] +
              (a.partners[key] ? " ♥" + a.partners[key] : ""),
          ),
        )
        .join("");
    } else if (activePlan(a)) {
      if (a.player === id) text = "切换到其他角色后，可继续与" + name + "的约定。";
      else if (a.minute >= meetEnd && !this.g.lap) text = "今天错过了合练，明天再约吧。";
      else {
        text =
          name +
          " · " +
          clock(meetStart) +
          "–" +
          clock(meetEnd) +
          " 在训练场看台旁见面，" +
          (a.player === "trainer" ? "到场边选择指导项目。" : "交谈后一起跑一圈。");
        if (!this.g.lap) {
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
  private datePlan(b: Booking) {
    const a = this.g.a;
    const slot = slotFor(b);
    const missed = expired(a, b);
    const line = missed
      ? "已过约定时间，明天再约吧。"
      : b.together
        ? b.kind === "home"
          ? "正在结伴回寮。"
          : "正在同行，到咖啡小站一起坐坐。"
        : meetingNow(a) === b
          ? roster[b.id] + "正在等你。 " + slot.note
          : slot.note;
    const actions =
      missed || this.g.lap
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
  private outing() {
    const a = this.g.a;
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
  private calendar() {
    const a = this.g.a,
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
  private residenceDirectory(place: Place) {
    if (place !== "dormitory" && !isHall(place) && !isRoom(place)) return "";
    const current = homeOf(this.g.a.player).place;
    const entries = hallIds.filter((h) => place === "dormitory" || houseOf(h) === houseOf(place));
    return (
      '<details class="room-directory" ' +
      (place === "dormitory" ? "" : "open") +
      "><summary>寮内门牌 · 选择寝室步行前往</summary>" +
      entries
        .map(
          (h) =>
            "<h2>" +
            names[h] +
            '</h2><div class="sites">' +
            roomsOn(h)
              .map((room) =>
                button(
                  "go/" + room,
                  (current === room ? "★ " : "") + roomNumber(room) + " · " + nameplate(room),
                  room === place ? "primary" : "",
                ),
              )
              .join("") +
            "</div>",
        )
        .join("") +
      "</details>"
    );
  }
  private staffJournal(id: StaffId) {
    const a = this.g.a;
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
  private render(page: Page) {
    const g = this.g,
      a = g.a;
    switch (page) {
      case "company": {
        const members = a.companions;
        const team = members
          .map(
            (m) =>
              '<div class="companion">' +
              portrait(m.id) +
              "<span><b>" +
              roster[m.id] +
              "</b><small>" +
              clock(m.until) +
              " 离队</small></span>" +
              button("find/" + m.id, "交谈") +
              button("part/" + m.id, "道别") +
              "</div>",
          )
          .join("");
        const candidates = g.walkers.filter((w) => isStudent(w.id) && !g.companion(w.id));
        if (!members.length)
          return (
            "<p>和身边的同学交谈，选择「邀请同行」。最多可邀请三人。已有约定、上课或归寝时会自动离队。</p>" +
            (candidates.length
              ? '<div class="plan-options">' +
                candidates
                  .map((w) => button("find/" + w.id, roster[w.id]! + "<small>走近交谈</small>"))
                  .join("") +
                "</div>"
              : button("people", "去学园动态找同学"))
          );
        const options = groupActivities
          .filter((kind) => canParticipate(a.player, kind) && !a.done.includes("group:" + kind))
          .map((kind) => {
            const slot = activities[kind];
            return button(
              "group/" + kind,
              slot.title + "<small>" + groupDetails(a, kind).note + "</small>",
              slot.place === a.place ? "primary" : "",
            );
          });
        return (
          '<div class="companions">' +
          team +
          "</div><p>自由散步，或选个目的地。到达后再确认活动和花费。切换身份、进入跟随视角或开始计时会解散队伍。</p>" +
          '<div class="plan-options">' +
          options.join("") +
          "</div><p>" +
          button("part", "全员解散") +
          "</p>"
        );
      }
      case "planner":
        return plannerPanel(g);
      case "team": {
        const lead = a.team.lead;
        const slot = lead ? a.lives[lead] : undefined;
        return (
          '<div class="tour"><h2>' +
          (lead ? "担当 · " + roster[lead] : "请选择一位担当") +
          "</h2><p>" +
          (lead
            ? "体力 " +
              Math.ceil(slot?.stamina ?? 100) +
              "　体能 " +
              (slot?.fitness ?? 0) +
              "　最佳圈速 " +
              (slot?.record ? slot.record.toFixed(2) + " 秒" : "—")
            : "从下方名单选择，随时可以更换。") +
          '</p><div class="sites">' +
          (lead
            ? button("go/training_ground", "前往训练场", "primary") + button("board", "校内赛报名")
            : "") +
          button("journal", "返回手帐") +
          "</div></div>" +
          "<h2>指导记录 · 最近 24 次</h2>" +
          (a.team.history
            .slice()
            .reverse()
            .map(
              (r) =>
                '<p class="training-line">春 ' +
                r.day +
                " 日 · " +
                roster[r.id] +
                " · " +
                drills[r.drill] +
                "<b>" +
                r.seconds.toFixed(2) +
                " s</b></p>",
            )
            .join("") || "<p>在训练场的方格旗旁选择指导项目。按 E 提醒配速，按 F 切换镜头。</p>") +
          '<h2>选择担当</h2><div class="cast">' +
          Object.keys(roster)
            .filter(isStudent)
            .map((id) =>
              button(
                "lead/" + id,
                portrait(id) + "<span>" + roster[id] + "</span>",
                lead === id ? "primary" : "",
              ),
            )
            .join("") +
          "</div>"
        );
      }
      case "clock":
        return clockPanel(g, dayName(a.day));
      case "people":
        return this.people.render();
      case "map": {
        const z = g.zone;
        return (
          '<div class="mapbody"><div class="local"><canvas></canvas><div class="switch"><p>' +
          (this.wide ? "点击地名步行" : "红点是你 · 蓝点是其他人") +
          "</p>" +
          button("switchMap", this.wide ? "本区详情" : "学园全景") +
          '</div></div><div class="routes">' +
          regions
            .map((id) =>
              button(
                "go/" + id,
                "<b>" +
                  names[id] +
                  "</b><small>" +
                  (id === a.place
                    ? "当前"
                    : id === regionOf(a.place)
                      ? "回一楼"
                      : route(a.place, id).length + " 段路") +
                  "</small>",
                id === regionOf(a.place) ? "primary" : "",
              ),
            )
            .join("") +
          "</div></div>" +
          this.residenceDirectory(z.id) +
          "<h2>" +
          names[z.id] +
          ' · 自动寻路</h2><div class="sites">' +
          z.sites
            .map((s, i) => {
              const task = dutyAt(a, s.event);
              return button("locate/" + i, task ? task.title : s.label);
            })
            .filter((_, i) => z.sites.findIndex((s) => s.label === z.sites[i]!.label) === i)
            .join("") +
          "</div>" +
          '<h2>附近的人物</h2><div class="sites">' +
          (g.walkers.map((w) => button("find/" + w.id, roster[w.id]!)).join("") ||
            "<small>此刻四周很安静。</small>") +
          "</div>"
        );
      }
      case "bag":
        return (
          "<p>体力 " +
          Math.ceil(a.stamina) +
          " / 100　　金币 " +
          a.coins +
          '</p><div class="inventory">' +
          itemIds
            .map((k) =>
              button(
                "use/" + k,
                icon(k) +
                  "<span>" +
                  items[k].name +
                  " × " +
                  a.bag[k] +
                  "</span><small>" +
                  (items[k].energy ? "体力 +" + items[k].energy : k === "rose" ? "赠送" : "播种") +
                  "</small>",
              ),
            )
            .join("") +
          "</div><footer>" +
          button("wardrobe", "角色与换装") +
          button("journal", "学园手帐") +
          "</footer>"
        );
      case "journal":
        return (
          '<div class="switch"><b>' +
          roster[a.player] +
          " · " +
          homeOf(a.player).label +
          "</b>" +
          (!g.lap ? button("home", isStudent(a.player) ? "回寝室" : "回办公室") : "") +
          button("mine", "个人回忆") +
          "</div>" +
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
          (isStaff(a.player) ? this.staffJournal(a.player) :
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
          a.bookings.map((b) => this.datePlan(b)).join("") +
          (a.done.includes("shopping") ? "<h2>✓ 今天已结伴逛完商店街</h2>" : "") +
          (isStaff(a.player) ? "" : this.appointment() + this.calendar() + this.outing()) +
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
      case "motions":
        return motionGallery(a.player, a.race);
      case "wardrobe":
        return (
          '<div class="switch"><b>' +
          roster[a.player] +
          " · " +
          (isStaff(a.player) ? staffRoles[a.player] + " · 工作装" : a.race ? "决胜服" : "日常装") +
          "</b>" +
          button("motions", "动作预览") +
          (isStudent(a.player) ? button("change", "换上" + (a.race ? "制服" : "决胜服")) : "") +
          "</div>" +
          '<div class="switch"><p>每个身份独立保存，日期与时间共享。</p>' +
          button("people", "跟随视角 · V") +
          "</div>" +
          '<div class="cast">' +
          directory
            .map((k) =>
              button(
                "wear/" + k,
                portrait(k, (k === a.player ? a : a.lives[k])?.race) +
                  "<span>" +
                  roster[k] +
                  "</span><small>" +
                  (k === a.player
                    ? "当前身份"
                    : a.lives[k] && !a.lives[k]!.unplayed
                      ? names[a.lives[k]!.place] + " · 继续"
                      : isStaff(k) ? "教职员 · 扮演" : "开始扮演") +
                  "</small>",
                k === a.player ? "primary" : "",
              ),
            )
            .join("") +
          "</div>"
        );
      case "backup":
        return backupPanel(g);
      case "options":
        return (
          "<p>点击地面走动，点击人物或设施会自动走近互动。点击右上角时钟可暂停计时、调速或快进。</p>" +
          "<dl><dt>W A S D / 方向键</dt><dd>移动　Shift 奔跑</dd><dt>E / 空格</dt><dd>互动或确认</dd><dt>M / J</dt><dd>地图 / 手帐</dd><dt>B / C</dt><dd>背包 / 扮演与换装</dd><dt>V</dt><dd>日程、回忆、跟随视角</dd><dt>Esc</dt><dd>返回或停止寻路</dd></dl>" +
          '<div class="switch zoom-controls"><output class="zoom" aria-label="镜头缩放">' +
          this.view.zoom * 100 +
          "%</output>" +
          button("zoom/-1", "缩小 −") +
          button("zoom/0", "还原 0") +
          button("zoom/1", "放大 + / =") +
          "</div><footer>" +
          button("sound", a.muted ? "开启声音" : "关闭声音") +
          button("wardrobe", "换装") +
          button("backup", "学园存档") +
          "</footer>" +
          "<footer>" +
          button(
            this.resetConfirm ? "restart" : "reset",
            this.resetConfirm ? "确认清除全部角色及校园记录" : "重新开始整个学园",
            "danger",
          ) +
          button("close", "继续游戏", "primary") +
          "</footer>"
        );
    }
  }
  private drawMap() {
    const canvas = get<HTMLCanvasElement>(".local canvas");
    const z = this.g.zone;
    this.view.guide(canvas, this.wide);
    canvas.onclick = (e) => {
      const d = canvas.getBoundingClientRect();
      if (this.wide) {
        const to = regionAt(
          ((e.clientX - d.left) / d.width) * canvas.width,
          ((e.clientY - d.top) / d.height) * canvas.height,
        );
        if (to) this.g.travel(to);
        return;
      }
      const p = { x: ((e.clientX - d.left) / d.width) * z.w, y: ((e.clientY - d.top) / d.height) * z.h };
      const target = [...z.exits, ...this.g.walkers].find((t) => Math.hypot(t.x - p.x, t.y - p.y) < z.w / 45);
      this.g.open(null);
      this.g.moveTo(p, target);
    };
  }
}
