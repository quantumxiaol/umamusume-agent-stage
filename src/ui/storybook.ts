import { chapterIndex, collection, milestones, storyActions } from "../game/bonds";
import { isStudent, roster, type StudentId } from "../game/roles";
import type { Campus } from "../game/simulation";
import { voices } from "../game/voices";
import { stories, type Quote } from "../game/stories";
import { advanceStory, storyStep } from "../game/story-action";
import { names } from "../game/world";
import { matchesStudent, portrait } from "./directory";
import { button } from "./elements";
import { keepsakeIcon } from "./keepsake";
import "./storybook.css";

const steps = ["初读", "寻访", "回应", "收藏"];
const unlocks = ["故事 1", "故事 2", "故事 2 的回应", "纪念册"];

const filters = new WeakMap<object, { gifts: boolean; query: string; top: number }>();

function album(g: Campus) {
  const a = g.a;
  const list = Object.keys(a.hearts).filter(isStudent).filter((id) => id !== a.player && a.hearts[id]! > 0);
  const priority = (id: StudentId) => {
    const index = chapterIndex(a, id);
    const goal = milestones[index];
    if (goal === undefined) return -1;
    return (a.hearts[id]! >= goal ? 1000 : 0) + a.hearts[id]!;
  };
  list.sort((x, y) => priority(y) - priority(x));
  const cards = list.map((id) => {
    const story = stories[id];
    const index = chapterIndex(a, id);
    const goal = milestones[index];
    const ready = goal !== undefined && a.hearts[id]! >= goal;
    const status = goal === undefined ? "★ 已收藏 · 4 篇故事" :
      ready ? (index === 1 ? "前往" + names[story.place] : "见面 · " + storyActions[index]) :
      "好感 " + goal + " · " + unlocks[index];
    return button("story/" + id, (goal ? portrait(id) : keepsakeIcon(story.title)) +
      `<span><b>${roster[id]} · ${story.title}</b><small>${status}</small></span><em>♥ ${a.hearts[id]}</em>`,
      goal === undefined ? "collected" : ready ? "available" : "");
  });
  return `<div class="album-heading"><input type="search" class="student-filter" maxlength="64" aria-label="搜索故事角色" placeholder="搜索角色"><button type="button" data-gifts aria-pressed="false">纪念册 ${collection(a)} 本</button></div>
    <p>${list.length ? "点开故事查看下一步。点「纪念册」可筛选收藏。" : "先去和一位同学打招呼。达到 5 点好感，就能当面翻开故事 1。"}</p>
    <div class="story-list">${cards.join("")}</div>
    <p class="empty-gifts" hidden>读完故事 2 的回应并达到 100 好感，再去见她就能收藏纪念册。</p>
    <footer>${button("people", "去认识同学")}${button("journal", "返回手帐")}</footer>`;
}

export function chapterPanel(g: Campus, id: StudentId, debug = false) {
  const { a } = g;
  const story = stories[id];
  const { index, goal, heart, ready, nearby, reselect } = storyStep(g, id);
  const mark = a.stories?.[id];
  const place = names[story.place];
  const completed = goal === undefined;
  const event = story.newYear;
  const route = !reselect && mark?.choice !== undefined ? event.routes[mark.choice] : undefined;
  const choosing = ready && (index === 1 || reselect);
  const record = (label: string, value = "") =>
    `<button class="primary" data-record="${value}">${label}</button>`;
  const find = button("seek/" + id, "去找" + roster[id], "primary");
  let hint = "", options = "";
  if (choosing) {
    hint = reselect ? "请为故事 2 补选一次回答，原有日期和收藏不变。" :
      "选一句训练员的回答。达到 80 好感后，再次见面就能看到她的回应。";
    options = event.routes.map((r, i) => record(r.zh, String(i))).join("");
  } else if (!completed) {
    if (heart < goal) {
      hint = `还差 ${goal - heart} 点好感就能解锁${unlocks[index]}。每天初次问候 +5，赠送粉玫瑰 +15，也可以一起参加活动。`;
      if (!nearby) options = find;
    } else if (index === 1) {
      hint = `前往${place}，到达后会自动翻开故事 2。`;
      options = `<button class="primary" data-visit>前往${place}</button>`;
    } else if (ready) {
      hint = index === 0 ? `达到 50 好感后，可前往${place}翻开故事 2。` :
        index === 2 ? "看看她会怎样回应你在故事 2 中的选择。" : "收藏纪念册后，可翻阅故事 3 和故事 4。";
      options = record(storyActions[index]!);
    } else {
      hint = `去${names[g.where(id).place]}，走到${roster[id]}身边，打开「羁绊故事」继续。`;
      options = find;
    }
  }

  // The dates belong to the player's journal, not to the original scenes.
  const step = (i: number, label: string) =>
    `<small>${label}${mark?.days[i] ? "　·　春 " + mark.days[i] + " 日记下" : ""}</small>`;
  const source: string[] | undefined = debug ? [] : undefined;
  const quote = (title: string, storyId: number, q: Quote) => {
    const speaker = q.speaker ?? roster[id];
    source?.push(`<p><small>${title}　${storyId} · #${q.block}</small>${speaker}　<span lang="ja">${q.ja}</span></p>`);
    return `${q.speaker ? "<b>" + q.speaker + "</b>　" : ""}「${q.zh}」`;
  };
  const pages: string[] = [];
  if (index > 0 || (index === 0 && ready)) {
    pages.push(`<p>${step(0, "故事 1")}${quote("个人剧情 · 第 7 话 · " + story.original, story.personal.storyId, story.personal)}</p>`);
  }
  if (route || choosing) {
    pages.push(`<p>${step(1, "故事 2")}${quote("新年の抱負", event.storyId, event)}
      ${route ? '<span class="story-choice">训练员　' + route.zh + '</span>' : ""}</p>`);
    for (const r of route ? [route] : event.routes)
      source?.push(`<p><small>训练员 · #${event.fork} → #${r.next}</small><span lang="ja">${r.ja}</span></p>`);
    if (index >= 3 && route) {
      pages.push(`<p>${step(2, "回应")}${quote("新年の抱負", event.storyId, route.reply)}</p>`);
    }
  }
  if (completed) {
    pages.push(`<div class="keepsake">${keepsakeIcon(story.title)}
      <div>${step(3, "纪念册")}<p><b>故事 3</b>　${quote("バレンタイン", story.valentine.storyId, story.valentine)}</p>
      <p><b>故事 4</b>　${quote("温泉旅行", story.onsen.storyId, story.onsen)}</p></div></div>`);
  }
  if (source) story.home.forEach((v, i) => source.push(
    `<p><small>春季大厅 · ${v.voiceId}</small>${voices[id][i]!.zh}<br><span lang="ja">${v.text}</span></p>`,
  ));
  return `<div class="story-head">${portrait(id)}
    <div><small>${roster[id]} · 寻访地点　${place}</small><h2>${story.title}</h2></div><em>♥ ${heart}</em></div>
    <ol class="story-steps">${milestones.map((n, i) =>
      `<li class="${i < index ? "done" : i === index ? "current" : ""}">${i < index ? "✓" : n} ${steps[i]}</li>`,
    ).join("")}</ol>
    ${pages.length ? '<section class="story-letter">' + pages.join("") + '</section>' : ""}
    ${hint ? `<p class="story-hint">${hint}</p>` : ""}
    <div class="story-options">${options}</div>
    ${source ? '<details class="story-original"><summary>日文原文与出处</summary>' + source.join("") + '</details>' : ""}
    <footer>${button("story", "我的故事")}${button("close", "回到校园")}</footer>`;
}

export function bindStorybook(panel: HTMLElement, g: Campus, id?: StudentId) {
  if (!id || id === g.a.player) {
    panel.innerHTML = album(g);
    const filter = panel.querySelector<HTMLButtonElement>("[data-gifts]")!;
    const state = filters.get(g.a.hearts) ?? { gifts: false, query: "", top: 0 };
    filters.set(g.a.hearts, state);
    const field = panel.querySelector<HTMLInputElement>("input")!;
    const empty = panel.querySelector<HTMLElement>(".empty-gifts")!;
    const message = empty.textContent;
    const apply = () => {
      filter.setAttribute("aria-pressed", String(state.gifts));
      let visible = 0;
      for (const card of panel.querySelectorAll<HTMLButtonElement>(".story-list button")) {
        card.hidden = (state.gifts && !card.classList.contains("collected")) ||
          !matchesStudent(card.dataset.do!.split("/")[1]!, state.query);
        if (!card.hidden) visible++;
      }
      empty.hidden = visible > 0 || (!state.gifts && !state.query);
      empty.textContent = state.query ? "没有符合条件的故事" : message;
      panel.scrollTop = state.top;
    };
    field.value = state.query;
    field.oninput = () => { state.query = field.value; state.top = 0; apply(); };
    filter.onclick = () => { state.gifts = !state.gifts; state.top = 0; apply(); };
    panel.onscroll = () => { if (panel.isConnected) state.top = panel.scrollTop; };
    apply();
    return;
  }
  const index = chapterIndex(g.a, id);
  panel.innerHTML = chapterPanel(g, id, new URLSearchParams(location.search).get("debug") === "1");
  const visit = panel.querySelector<HTMLButtonElement>("[data-visit]");
  if (visit) visit.onclick = () => {
    if (visit.isConnected && g.page === "stories")
      g.travel(stories[id].place, undefined, () => g.open("stories"));
  };
  for (const el of panel.querySelectorAll<HTMLButtonElement>("[data-record]")) {
    el.onclick = () => {
      if (!el.isConnected || g.page !== "stories") return;
      const value = el.dataset.record;
      const choice = value === "0" ? 0 : value === "1" ? 1 : value === "2" ? 2 : undefined;
      if (advanceStory(g, id, index, choice)) {
        bindStorybook(panel, g, id);
        panel.scrollTop = panel.scrollHeight;
      }
    };
  }
}
