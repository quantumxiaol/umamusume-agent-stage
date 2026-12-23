import { unread } from "../game/letters";
import { favorite, freeTime, openInvite, why } from "../game/autonomy";
import { pastimes, periods, visitMinutes } from "../game/pastimes";
import { describeWithTrainer, lines, liveMeeting, project, removePin } from "../game/community";
import { portrait as avatar } from "./directory";
import { clock, roster } from "../game/life";
import { roommateOf } from "../game/dorms";
import { homeOf } from "../game/residents";
import { directory, isStaff, isStudent, walkers } from "../game/roles";
import { duties } from "../game/staff";
import type { Campus, Scene } from "../game/simulation";
import { names } from "../game/world";
import { speedLabel } from "./clock";
import { displayName } from "../game/trainer";
import { button, escapeText } from "./elements";

const time = (e: { day: number; minute: number }) => "春 " + e.day + " 日 · " + clock(e.minute);
type Tab = "today" | "memories" | "news" | "leisure";

function dailySummary(g: Campus, id: string) {
  const a = g.a,
    needs = a.town.life.needs[id]!;
  const plan = freeTime(a, id);
  const bars = (
    [
      ["energy", "精力"],
      ["fullness", "饱腹"],
      ["mood", "心情"],
    ] as const
  )
    .map(
      ([key, label]) =>
        `<div class="${key}">${label} <b>${needs[key]}</b><span role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${needs[key]}" aria-label="${label}"><i style="width:${needs[key]}%"></i></span></div>`,
    )
    .join("");
  const note =
    id === a.player && !g.observing
      ? "由你安排今天的生活"
      : plan
        ? (plan.active ? "正在 · " : clock(plan.slot.at) + " · ") +
          plan.activity.title +
          " · " +
          why(plan.choice, plan.friend)
        : "偏爱" + pastimes[favorite(id)].title + " · 11:00 和 18:00 安排自由时间";
  return `<div class="life-summary"><div class="life-bars">${bars}</div><small>${note}</small></div>`;
}

function leisure(g: Campus) {
  const a = g.a;
  const offer = !g.observing && !g.lap && !g.coaching ? openInvite(a) : undefined;
  let detail = "";
  if (offer) {
    const { slot, id, activity, active } = offer;
    const price = activity.price ? " · " + activity.price + " 金" : " · 免费";
    const visit = button("drop-in", active ? "前往见面" : "快进到 " + clock(slot.at) + " 并前往", "primary");
    detail = `<article class="life-letter">
      ${avatar(id)}<div><b>${periods[offer.period].title}邀请 · ${roster[id]}</b>
      <small>${names[slot.place]} · ${clock(slot.at)} 开始，最晚 ${clock(slot.leave - visitMinutes)} 参加</small></div>
      <span>「${activity.invite}」</span>
      <small>见面后确认参加 · ${visitMinutes} 分钟${price}</small>
      <footer>${visit}${button("pass-invite", "这次先不了")}</footer></article>`;
  }
  const key = a.minute >= periods.evening.decide ? "evening" : "noon";
  const choices = a.town.life[key],
    grouped = new Set<string>();
  const rows: string[] = [];
  const ordered = Object.entries(choices).sort(([, x], [, y]) => Number(!!y.peer) - Number(!!x.peer));
  for (const [id, c] of ordered) {
    if (grouped.has(id) || c.result === "missed" || (!g.observing && id === a.player)) continue;
    const plan = freeTime(a, id);
    if (!plan && c.result !== "done") continue;
    const friend =
      plan?.friend ?? (!plan && c.peer && choices[c.peer]?.result === "done" ? c.peer : undefined);
    if (friend) grouped.add(friend);
    const activity = pastimes[c.kind];
    const status = c.result === "done" ? "已完成" : plan?.active ? "进行中" : clock(plan!.slot.at) + " 起";
    const who = roster[id] + (friend ? " 和 " + roster[friend] : "");
    rows.push(`<article class="life-row">
      <div class="life-faces">${avatar(id)}${friend ? avatar(friend) : ""}</div>
      <div><b>${who}</b><small>${status} · ${names[activity.place]} · ${activity.title}</small>
      <span>${why(c, friend)}</span></div>
      <div>${button("person/" + id, "行程")}${g.lap ? "" : button("observe/" + id, "跟随")}</div></article>`);
  }
  const next =
    a.minute < periods.noon.decide
      ? clock(periods.noon.decide)
      : key === "noon"
        ? clock(periods.evening.decide)
        : "明天 " + clock(periods.noon.decide);
  if (!rows.length) detail += "<p>还没有自由活动。大家会根据当时的状态、爱好和朋友的邀请决定去哪儿。</p>";
  return (
    detail +
    `<div class="life-heading"><b>${periods[key].title}</b><small>下次安排 · ${next}</small>${!g.lap ? button("clock", "打开时钟") : ""}</div>` +
    rows.join("")
  );
}

export class PeoplePanel {
  private selected = "silence-suzuka";
  private tab: Tab = "today";
  private watchBar = document.querySelector<HTMLElement>("#watch")!;
  private stamp = "";
  private badge = document.querySelector<HTMLElement>("#people")!;
  private badgeStamp = "";
  constructor(private g: Campus) {}
  command(cmd: string, value?: string) {
    const g = this.g;
    switch (cmd) {
      case "people":
        if (g.observing) this.selected = g.observing;
        else if (!g.lap) {
          const invite = openInvite(g.a);
          if (invite) {
            this.selected = invite.id;
            this.tab = "leisure";
          }
        }
        break;
      case "drop-in":
        g.visitInvitation();
        return true;
      case "pass-invite": {
        const offer = openInvite(g.a);
        if (offer) offer.choice.reply = "declined";
        break;
      }
      case "person":
        if (value && Object.hasOwn(roster, value)) this.selected = value;
        if (this.tab === "news" || this.tab === "leisure") this.tab = "today";
        break;
      case "mine":
        this.selected = g.a.player;
        this.tab = "memories";
        break;
      case "panel":
        if (value === "today" || value === "memories" || value === "news" || value === "leisure")
          this.tab = value;
        break;
      case "forget": {
        const e = g.a.town.books[g.a.player]?.events[Number(value)];
        if (e) removePin(g.a, e);
        break;
      }
      case "observe":
        if (value && walkers.includes(value)) g.watch(value);
        return true;
      case "unwatch":
        g.watch(null);
        return true;
      case "later":
        g.watchNext();
        return true;
      case "speed":
        g.speed = g.speed === 1 ? 5 : g.speed === 5 ? 20 : 1;
        return true;
      case "home": {
        const home = homeOf(g.a.player);
        g.travel(home.place, home.pos);
        return true;
      }
      case "seek":
        if (isStudent(value)) this.selected = value;
        g.seek(this.selected);
        return true;
      default:
        return false;
    }
    if (g.page === "people" && (cmd === "person" || cmd === "panel" || cmd === "mine"))
      g.refreshPage();
    else g.open("people");
    return true;
  }
  update(followed: Scene["followed"]) {
    const g = this.g,
      id = g.observing,
      a = g.a;
    const stamp = [Math.floor(a.minute), g.revision, !!g.lap].join("/");
    if (stamp !== this.badgeStamp) {
      this.badgeStamp = stamp;
      const invited = !id && !g.lap && !!openInvite(a);
      this.badge.classList.toggle("has-invite", invited);
      const count = unread(a);
      this.badge.classList.toggle("has-letter", count > 0);
      this.badge.title = count ? "信匣有 " + count + " 封未读 · J 查看" :
        invited ? "收到了临时邀请 · V 查看" : "学园动态 · V";
    }
    this.watchBar.hidden = !id;
    if (!id || !followed) {
      this.stamp = "";
      return;
    }
    const s = followed,
      m = liveMeeting(a, id),
      plan = freeTime(a, id);
    const label =
      m && m.place === s.place
        ? "正和" + roster[m.pair.find((p) => p !== id)!] + "交谈"
        : plan?.active
          ? s.label + " · " + why(plan.choice, plan.friend)
          : plan
            ? clock(plan.slot.at) + " 去" + names[plan.slot.place] + " · " + plan.activity.title
            : s.label;
    const key = [id, label, s.place, g.speed].join("/");
    if (key === this.stamp) return;
    this.stamp = key;
    this.watchBar.innerHTML =
      avatar(id) +
      '<div class="watch-title"><b>跟随 · ' +
      escapeText(displayName(a, id)) +
      "</b><small>" +
      names[s.place] +
      " · " +
      escapeText(label) +
      '</small></div><div class="watch-actions">' +
      button("people", "换人") +
      button("speed", speedLabel(g.speed)) +
      button("later", "下一站") +
      button("unwatch", "退出跟随", "leave-watch") +
      "</div>";
  }
  // Leave the existing search input, filtered buttons and both scroll axes
  // alone while switching people or tabs on the same paused directory.
  refresh(panel: HTMLElement) {
    const info = panel.querySelector<HTMLElement>(".people .person-info");
    if (!info) return false;
    const selected = panel.querySelector<HTMLButtonElement>(`.people-list [data-do="person/${this.selected}"]`);
    if (selected && !selected.classList.contains("chosen")) {
      panel.querySelector(".people-list .chosen")?.classList.remove("chosen");
      selected.classList.add("chosen");
      if (!selected.hidden) selected.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    info.innerHTML = this.details();
    return true;
  }
  private details() {
    const g = this.g,
      a = g.a,
      id = this.selected;
    const me = a.player === id;
    const book = a.town.books[id];
    const roommate = roommateOf(id);
    const current = id === "trainer" ? null : g.where(id);
    const slot = me ? a : a.lives[id];
    const area = me && !g.observing ? a.place : (current?.place ?? slot?.place ?? "office");
    const state = me && !g.observing ? "正在扮演" : (current?.label ?? "待命");
    const options =
      (current && !g.lap
        ? button("observe/" + id, g.observing === id ? "继续跟随" : "跟随视角", "primary")
        : "") +
      (!g.observing && !me && !g.lap
        ? (current ? button("seek", "去找她") : "") + button("wear/" + id, "扮演")
        : "") +
      (!g.observing && isStudent(id) && a.player === "trainer" && !g.lap
        ? button("lead/" + id, a.team.lead === id ? "训练档案" : "设为担当")
        : "") +
      (!me && !g.observing && !g.lap && isStudent(id)
        ? button("story/" + id, "羁绊 · " + (a.hearts[id] ?? 0)) : "") +
      (g.observing ? button("unwatch", "结束跟随") : "");
    let detail = "";
    if (this.tab === "leisure") detail = leisure(g);
    else if (this.tab === "news") {
      detail =
        a.town.news
          .slice(-20)
          .reverse()
          .map((e) => {
            const [first, second] = e.pair;
            const [event, ask, reply] = lines(e);
            return (
              '<article class="news-line"><small>' +
              time(e) +
              " · " +
              names[e.place] +
              "</small><b>" +
              roster[first] +
              "和" +
              roster[second] +
              event +
              "</b><span>「" +
              ask +
              "」 「" +
              reply +
              "」</span>" +
              button("person/" + first, "查看" + roster[first]) +
              "</article>"
            );
          })
          .join("") || "<p>大家还没碰面，稍后再来看看。</p>";
    } else if (this.tab === "memories") {
      const ties = Object.entries(book?.ties ?? {})
        .sort((x, y) => y[1].affinity - x[1].affinity)
        .slice(0, 3);
      detail =
        '<div class="ties">' +
        ties
          .map(([peer, t]) => button("person/" + peer, escapeText(displayName(a, peer)) + " · " + t.count + " 次相处"))
          .join("") +
        "</div>";
      const entries = (book?.events ?? [])
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => e.kind !== "pin" || me || e.other === a.player);
      detail +=
        entries
          .reverse()
          .map(
            ({ e, i }) =>
              '<article class="news-line"><small>' +
              time(e) +
              " · " +
              names[e.place] +
              "</small><b>" +
              escapeText(describeWithTrainer(e, displayName(a, "trainer"))) +
              "</b>" +
              (me && e.kind === "pin" ? button("forget/" + i, "移除摘录") : "") +
              "</article>",
          )
          .join("") || (isStaff(id) ? "<p>完成值勤、与来访者交谈后，经历会留在这里。</p>" : "<p>一起上课、送花、合练或结伴出游后，经历会留在这里。</p>");
    } else {
      detail =
        '<div class="person-summary">' +
        (slot
          ? "个人存档 · " + slot.coins + " 金" + (isStudent(id) ? "　体能 " + slot.fitness : "") + "　学识 " + slot.knowledge
          : "尚未扮演 · 首次接手时从当前所在地开始") +
        "</div>";
      if (isStudent(id)) {
        detail += dailySummary(g, id);
        detail +=
          '<div class="sites dorm-links">' +
          (roommate ? button("person/" + roommate, "室友 · " + roster[roommate]) : "") +
          (!g.observing && !g.lap
            ? button(me ? "home" : "go/" + homeOf(id).place, me ? "回寝室" : "前往寝室")
            : "") +
          "</div>";
        detail += "<small>自主练习 · " + project(id) + "　累计 " + (book?.practiceDays ?? 0) + " 天</small>";
      } else if (isStaff(id)) {
        detail += "<p>教职员 · " + duties[id].map((d) => d.title).join("、") + "。扮演后按 J 查看值勤。</p>";
      }
      if (current) {
        detail +=
          (isStaff(id) ? "<h2>值班行程</h2>" : "<h2>日常作息</h2>") +
          (isStudent(id) && a.minute < periods.evening.decide
            ? "<small>午休和放学后的地点可能调整，已确认的约定优先。</small>"
            : "") +
          g
            .today(id)
            .map(
              (s) =>
                '<div class="time-slot ' +
                (a.minute >= s.at && a.minute <= s.leave ? "now" : "") +
                '"><b>' +
                clock(Math.max(420, s.at)) +
                "</b><span>" +
                names[s.place] +
                "</span><small>" +
                escapeText(s.label) +
                "</small></div>",
            )
            .join("") +
          "<small>扮演期间由你决定行程。</small>";
      } else
        detail += "<p>训练员可以自由安排时间。在办公室制订计划、查看学员动态，或在值班沙发休息过夜。</p>";
      detail += '<p class="quiet">跟随时校园时间会继续流逝，按 Esc 回到原角色。日常社交在本机运行。</p>';
    }
    return (
      (!g.observing && unread(a) ? button("mail", "信匣 · " + unread(a) + " 封未读", "primary") : "") +
      '<div class="person-head">' +
      avatar(id, false, slot?.trainerProfile?.look) +
      "<div><b>" +
      escapeText(displayName(a, id)) +
      "</b>" +
      "<small>" +
      homeOf(id).label +
      "</small><span>" +
      names[area] +
      " · " +
      escapeText(state) +
      '</span></div><div class="person-actions">' +
      options +
      '</div></div><nav class="people-tabs">' +
      (
        [
          ["today", "今日行程"],
          ["leisure", "自由时光"],
          ["memories", "个人回忆"],
          ["news", "校园见闻"],
        ] as const
      )
        .map(([key, label]) => button("panel/" + key, label, this.tab === key ? "selected" : ""))
        .join("") +
      '</nav><div class="entries">' +
      detail +
      "</div>"
    );
  }
  render() {
    const a = this.g.a;
    const list = directory
      .map((key) =>
        button(
          "person/" + key,
          avatar(key, false, (key === a.player ? a : a.lives[key])?.trainerProfile?.look) +
            "<span>" +
            escapeText(displayName(a, key)) +
            "<small>" +
            (key === a.player ? "当前身份" : names[key === "trainer" ? (a.lives.trainer?.place ?? "office") : this.g.where(key).place]) +
            "</small></span>",
          this.selected === key ? "chosen" : "",
        ),
      )
      .join("");
    return (
      '<div class="directory"><div class="people-list">' +
      list +
      '</div><div class="person-info">' +
      this.details() +
      "</div></div>"
    );
  }
}
