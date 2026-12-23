import { bindMail, mailbox } from "./mail";
import { unread } from "../game/letters";
import { bindNotes, notesPanel } from "./vignettes";
import { bindTrainer, career, trainerPanel, type TrainerOrigin } from "./trainer";
import { groupActivities, groupDetails, isGroupActivity } from "../game/group";
import { maxCompany } from "../game/company";
import { drills } from "../game/coaching";
import { plannerPanel, bindPlanner } from "./planner";
import {
  canParticipate,
  slotFor,
  activities,
  pendingInvitation,
  expired,
  isActivity,
} from "../game/invitations";
import { storyLabel } from "../game/bonds";
import { directory, looks, raceOutfit, isStaff, isStudent, staffRoles, type StudentId } from "../game/roles";
import { duties, dutySite } from "../game/staff";
import { raceGoal } from "../game/calendar";
import { activePlan } from "../game/friendship";
import { scheduled } from "../game/schedule";
import { bindStudentFilter, portrait } from "./directory";
import { clock, items, roster, type Item } from "../game/life";
import { type Campus, labelOf, type Page, type PopUp, type Scene } from "../game/simulation";
import { names, tour, world, type Place } from "../game/world";
import { bindGallery, motionGallery } from "./motions";
import type { View } from "../art/view";
import { free } from "../game/navigation";
import { PeoplePanel } from "./people";
import { TalkPanel } from "./conversation";
import { bindClock, clockPanel, speedLabel } from "./clock";
import { backupPanel, bindBackup } from "./backup";
import { displayName, profile } from "../game/trainer";
import { button, escapeText } from "./elements";
import { journalPanel } from "./journal";
import { mapPanel, bindMap } from "./map";

const get = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const icon = (i: string) => '<span class="icon ' + i + '"></span>';
const itemIds = Object.keys(items) as Item[];
const belt = ["carrot", "milk", "bun", "rose", "seed", "journal", "bag"] as const;
const titles: Record<Page, string> = {
  map: "学园地图",
  bag: "随身背包",
  journal: "学园手帐",
  notes: "手帐随笔",
  mail: "信匣",
  stories: "羁绊故事",
  wardrobe: "扮演与个人存档",
  motions: "动作预览",
  people: "学园动态",
  options: "操作与设置",
  backup: "学园存档",
  clock: "学园时钟",
  "trainer-card": "训练员名片",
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
  private trainerOrigin: TrainerOrigin = "team";
  private storyId: StudentId | undefined;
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
      case "trainer-card":
        if (g.a.player === "trainer" && (g.page === "wardrobe" || g.page === "team")) {
          this.trainerOrigin = g.page;
          g.open("trainer-card");
        }
        break;
      case "story":
        if (g.lap || g.observing) return;
        this.storyId = isStudent(value) && value !== g.a.player ? value : undefined;
        if (g.page === "stories") g.refreshPage();
        else g.open("stories");
        break;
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
          this.talk.open(g.page, portrait(g.page.contact.id, raceOutfit(g.page.contact.id, g.a.place)));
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
  update({ zone, followed }: Scene) {
    const g = this.g,
      a = g.a;
    this.people.update(followed);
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
    const stamp = [a.day, Math.floor(a.minute), g.speed, zone.id, a.coins, Math.ceil(a.stamina)].join(".");
    if (this.oldStatus !== stamp) {
      this.who.textContent = names[zone.id];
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
    const letters = unread(a);
    const barKey = [this.selected, ...Object.values(a.bag), a.tourStep, letters].join(".");
    if (this.oldBelt !== barKey) {
      this.quick.innerHTML = belt
        .map((id, i) => {
          const label = id === "bag" || id === "journal" ? titles[id] : items[id].name;
          const count =
            id === "journal" && letters ? `<b class="quest">${letters}</b>` :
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
    if (pg === "stories") {
      const panel = get(".stories .inside");
      const id = this.storyId;
      void import("./storybook").then(({ bindStorybook }) => {
        if (panel.isConnected && g.page === "stories") bindStorybook(panel, g, id);
      }, () => {
        if (panel.isConnected)
          panel.innerHTML = '<p>故事暂时未能加载，请检查网络。</p>' + button(id ? "story/" + id : "story", "重试");
      });
    }
    if (pg === "map") bindMap(get<HTMLCanvasElement>(".local canvas"), g, this.view, this.wide);
    if (pg === "planner") bindPlanner(this.overlay, g);
    if (pg === "clock") bindClock(this.overlay, g);
    if (pg === "mail") bindMail(get(".mail .inside"), g, this.talk.enabled ? this.talk.transport : undefined);
    if (pg === "notes") bindNotes(this.overlay, g);
    if (pg === "trainer-card") bindTrainer(this.overlay, g, this.trainerOrigin);
    if (pg === "backup") bindBackup(this.overlay, g);
    if (pg === "motions") bindGallery(this.overlay);
    const trainer = g.a.player === "trainer" ? g.a : g.a.lives.trainer;
    bindStudentFilter(this.overlay, query, trainer?.trainerProfile);
    if (pg === "people")
      this.overlay
        .querySelector(".people-list .chosen")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  private dialogue(p: PopUp) {
    const enabled = p.contact && this.talk.enabled;
    return (
      (p.prelude ? '<div class="encounter-echo">' + p.prelude + '</div>' : "") +
      '<div class="talk">' +
      (p.portrait
        ? "<div>" + portrait(p.portrait, raceOutfit(p.portrait, this.g.a.place)) + "<small>好感 " + this.g.a.hearts[p.portrait] + "</small></div>"
        : "") +
      "<p>" +
      p.body +
      "</p></div>" +
      (p.notes?.length ? '<div class="encounter-notes">' + p.notes.join("<br>") + "</div>" : "") +
      (p.contact && isStudent(p.contact.id) && !this.g.lap
        ? button("story/" + p.contact.id, storyLabel(this.g.a, p.contact.id), "open-story") : "") +
      (enabled ? button("talk", "<span>•••</span> 自由交谈 <kbd>T</kbd>", "open-talk") : "") +
      "<footer>" +
      p.actions.map((action, i) => button("choice/" + i, action.label, i === 0 ? "primary" : "")).join("") +
      "</footer>"
    );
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
      case "mail": return mailbox(a);
      case "notes": return notesPanel(g);
      case "trainer-card": return trainerPanel(a, this.trainerOrigin);
      case "team": {
        const lead = a.team.lead;
        const slot = lead ? a.lives[lead] : undefined;
        return (
          career(a) + '<div class="tour"><h2>' +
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
      case "map":
        return mapPanel(g, this.wide);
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
      case "stories":
        return '<p role="status">正在翻开手帐…</p>';
      case "journal":
        return journalPanel(g);
      case "motions":
        return motionGallery(a.player, a.race, a.trainerProfile?.look);
      case "wardrobe":
        return (
          '<div class="switch"><b>' +
          escapeText(displayName(a)) +
          " · " +
          (a.player === "trainer" ? looks[profile(a).look] :
            isStaff(a.player) ? staffRoles[a.player] + " · 工作装" : a.race ? "决胜服" : "日常装") +
          "</b>" +
          (a.player === "trainer" ? button("trainer-card", "训练员名片") : "") +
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
                portrait(k, (k === a.player ? a : a.lives[k])?.race, (k === a.player ? a : a.lives[k])?.trainerProfile?.look) +
                  "<span>" +
                  escapeText(displayName(a, k)) +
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
}
