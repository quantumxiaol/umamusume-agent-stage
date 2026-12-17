import { describe, lines, liveMeeting, project, removePin } from "../game/community";
import { bundle, clock, roster } from "../game/life";
import { roommateOf } from "../game/dorms";
import { homeOf, residents } from "../game/residents";
import type { Campus } from "../game/simulation";
import { isExit } from "../game/navigation";
import { names, round, world } from "../game/world";
import { speedLabel } from "./clock";

const button = (cmd: string, label: string, style = "") =>
  '<button class="' + style + '" data-do="' + cmd + '">' + label + "</button>";
const avatar = (id: string) =>
  '<span class="portrait" style="background-image:url(./characters/' + bundle(id) + '/atlas.png)"></span>';
const escapeText = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const time = (e: { day: number; minute: number }) => "春 " + e.day + " 日 · " + clock(e.minute);
type Tab = "today" | "memories" | "news";

export class PeoplePanel {
  private selected = "silence-suzuka";
  private tab: Tab = "today";
  private watchBar = document.querySelector<HTMLElement>("#watch")!;
  private stamp = "";
  constructor(private g: Campus) {}
  command(cmd: string, value?: string) {
    const g = this.g;
    switch (cmd) {
      case "people":
        if (g.observing) this.selected = g.observing;
        break;
      case "person":
        if (value && Object.hasOwn(roster, value)) this.selected = value;
        if (this.tab === "news") this.tab = "today";
        break;
      case "mine":
        this.selected = g.a.player;
        this.tab = "memories";
        break;
      case "panel":
        if (value === "today" || value === "memories" || value === "news") this.tab = value;
        break;
      case "forget": {
        const e = g.a.town.books[g.a.player]?.events[Number(value)];
        if (e) removePin(g.a, e);
        break;
      }
      case "observe":
        if (value && residents.includes(value)) g.watch(value);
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
      case "seek": {
        const p = g.where(this.selected);
        if (p.place === g.a.place) {
          const w = g.walkers.find((w) => w.id === this.selected);
          if (w) {
            g.open(null);
            g.moveTo(w, w);
            return true;
          }
        }
        const target = round(p.pos);
        g.travel(p.place, world[p.place].exits.find((e) => isExit(e, target))?.spawn ?? target);
        return true;
      }
      default:
        return false;
    }
    g.open("people");
    return true;
  }
  update() {
    const g = this.g,
      id = g.observing,
      a = g.a;
    this.watchBar.hidden = !id;
    if (!id) {
      this.stamp = "";
      return;
    }
    const s = g.where(id),
      m = liveMeeting(a, id);
    const label =
      m && m.place === s.place ? "正和" + roster[m.pair.find((p) => p !== id)!] + "交谈" : s.label;
    const key = [id, label, s.place, g.speed].join("/");
    if (key === this.stamp) return;
    this.stamp = key;
    this.watchBar.innerHTML =
      avatar(id) +
      '<div class="watch-title"><b>跟随 · ' +
      roster[id] +
      "</b><small>" +
      names[s.place] +
      " · " +
      label +
      '</small></div><div class="watch-actions">' +
      button("people", "换人") +
      button("speed", speedLabel(g.speed)) +
      button("later", "下一站") +
      button("unwatch", "退出跟随", "leave-watch") +
      "</div>";
  }
  render() {
    const g = this.g,
      a = g.a,
      id = this.selected;
    const me = a.player === id,
      student = id !== "trainer";
    const book = a.town.books[id];
    const roommate = roommateOf(id);
    const current = student ? g.where(id) : null;
    const slot = me ? a : a.lives[id];
    const area = me && !g.observing ? a.place : (current?.place ?? slot?.place ?? "office");
    const state = me && !g.observing ? "正在扮演" : (current?.label ?? "待命");
    const options =
      (student && !g.lap
        ? button("observe/" + id, g.observing === id ? "继续跟随" : "跟随视角", "primary")
        : "") +
      (!g.observing && !me && !g.lap
        ? (student ? button("seek", "去找她") : "") + button("wear/" + id, "扮演")
        : "") +
      (!g.observing && student && a.player === "trainer" && !g.lap
        ? button("lead/" + id, a.team.lead === id ? "训练档案" : "设为担当")
        : "") +
      (g.observing ? button("unwatch", "结束跟随") : "");
    let detail = "";
    if (this.tab === "news") {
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
          .map(([peer, t]) => button("person/" + peer, roster[peer] + " · " + t.count + " 次相处"))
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
              escapeText(describe(e)) +
              "</b>" +
              (me && e.kind === "pin" ? button("forget/" + i, "移除摘录") : "") +
              "</article>",
          )
          .join("") || "<p>一起上课、送花、合练或结伴出游后，经历会留在这里。</p>";
    } else {
      detail =
        '<div class="person-summary">' +
        (slot
          ? "个人存档 · " + slot.coins + " 金　体能 " + slot.fitness + "　学识 " + slot.knowledge
          : "尚未扮演 · 首次接手时从当前所在地开始") +
        "</div>";
      if (student) {
        detail +=
          '<div class="sites dorm-links">' +
          (roommate ? button("person/" + roommate, "室友 · " + roster[roommate]) : "") +
          (!g.observing && !g.lap
            ? button(me ? "home" : "go/" + homeOf(id).place, me ? "回寝室" : "前往寝室")
            : "") +
          "</div>";
        detail += "<small>自主练习 · " + project(id) + "　累计 " + (book?.practiceDays ?? 0) + " 天</small>";
        detail +=
          "<h2>日常作息</h2>" +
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
                s.label +
                "</small></div>",
            )
            .join("") +
          "<small>接受邀约后优先赴约。扮演期间由你决定行程。</small>";
      } else
        detail += "<p>训练员可以自由安排时间。在办公室制订计划、查看学员动态，或在值班沙发休息过夜。</p>";
      detail += '<p class="quiet">跟随时校园时间会继续流逝，按 Esc 回到原角色。日常社交在本机运行。</p>';
    }
    const list = ["trainer", ...residents]
      .map((key) =>
        button(
          "person/" + key,
          avatar(key) +
            "<span>" +
            roster[key] +
            "<small>" +
            (key === a.player ? "当前身份" : names[key === "trainer" ? "office" : g.where(key).place]) +
            "</small></span>",
          id === key ? "chosen" : "",
        ),
      )
      .join("");
    return (
      '<div class="directory"><div class="people-list">' +
      list +
      '</div><div class="person-info"><div class="person-head">' +
      avatar(id) +
      "<div><b>" +
      roster[id] +
      "</b>" +
      "<small>" +
      homeOf(id).label +
      "</small><span>" +
      names[area] +
      " · " +
      state +
      '</span></div><div class="person-actions">' +
      options +
      '</div></div><nav class="people-tabs">' +
      (
        [
          ["today", "今日行程"],
          ["memories", "个人回忆"],
          ["news", "校园见闻"],
        ] as const
      )
        .map(([key, label]) => button("panel/" + key, label, this.tab === key ? "selected" : ""))
        .join("") +
      '</nav><div class="entries">' +
      detail +
      "</div></div></div>"
    );
  }
}
