import { chapterIndex, collection, milestones } from "../game/bonds";
import { isStudent, roster, type StudentId } from "../game/roles";
import type { Campus } from "../game/simulation";
import { stories } from "../game/stories";
import { advanceStory, storyStep } from "../game/story-action";
import { names } from "../game/world";
import { portrait } from "./directory";
import { button } from "./elements";
import { keepsakeIcon } from "./keepsake";
import "./storybook.css";

const labels = ["心愿", "寻访", "回音", "纪念物"];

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
    const status = goal === undefined ? "★ " + story.gift :
      ready ? (index === 1 ? "前往" + names[story.place] : "见面 · " + labels[index]) :
      "好感 " + goal + " · " + labels[index];
    return button("story/" + id, (goal ? portrait(id) : keepsakeIcon(story.gift)) +
      `<span><b>${roster[id]} · ${story.title}</b><small>${status}</small></span><em>♥ ${a.hearts[id]}</em>`,
      goal === undefined ? "collected" : ready ? "available" : "");
  });
  return `<div class="album-heading"><b>${roster[a.player]}的故事</b><button type="button" data-gifts aria-pressed="false">纪念物 ${collection(a)} 件</button></div>
    <p>${list.length ? "点开故事查看下一步。点「纪念物」可筛选收藏。" : "先去和一位同学打招呼。达到 5 点好感，就能当面记下她的心愿。"}</p>
    <div class="story-list">${cards.join("")}</div>
    <p class="empty-gifts" hidden>完成回音并达到 100 好感，再去见她就能收到纪念物。</p>
    <footer>${button("people", "去认识同学")}${button("journal", "返回手帐")}</footer>`;
}

export function chapterPanel(g: Campus, id: StudentId) {
  const { a } = g;
  const story = stories[id];
  const { index, goal, heart, ready, nearby } = storyStep(g, id);
  const mark = a.stories?.[id];
  const choice = mark?.choice;
  const place = names[story.place];
  const completed = goal === undefined;
  const step = (i: number) => `<small>春 ${mark!.days[i]} 日 · ${labels[i]}</small>`;
  const wish = index > 0 || ready ? story.wish : "和我打个招呼吧，有件事想请你帮忙。";
  const answer = index >= 3 && choice !== undefined ? `<p>${step(2)}「${story.answers[choice]}」</p>` : "";
  const gift = completed ? `<div class="keepsake">${keepsakeIcon(story.gift)}
    <div>${step(3)}<b>${story.gift}</b><p>${story.letter}</p></div></div>` : "";
  const find = button("seek/" + id, "去找" + roster[id], "primary");
  const record = (label: string, value = "") =>
    `<button class="primary" data-record="${value}">${label}</button>`;
  let hint = "", options = "";
  if (!completed) {
    if (heart < goal) {
      hint = `还差 ${goal - heart} 点好感开启「${labels[index]}」。每天初次问候 +5，赠送粉玫瑰 +15，也可以一起参加活动。`;
      if (!nearby) options = find;
    } else if (index === 1) {
      hint = ready ? `你已到达${place}。选一次行动，之后可以向她讲起这段经历。` :
        `独自前往${place}。到达后按 J 打开「羁绊故事」，选择你想做的事。`;
      options = ready ? record(story.options[0], "0") + record(story.options[1], "1") :
        button("go/" + story.place, "前往" + place, "primary");
    } else if (ready) {
      hint = index === 0 ? `记下心愿后，达到 50 好感就能前往${place}寻访。` :
        index === 2 ? "告诉她你做了什么，听听她的回答。" : "她有一件纪念物想交给你。";
      options = record(index === 0 ? "记下心愿" : index === 2 ? "告诉她" : "收下纪念物");
    } else {
      hint = `去${names[g.where(id).place]}，走到${roster[id]}身边，打开「羁绊故事」继续。`;
      options = find;
    }
  }
  return `<div class="story-head">${portrait(id)}
    <div><small>${roster[id]} · ${place}</small><h2>${story.title}</h2></div><em>♥ ${heart}</em></div>
    <ol class="story-steps">${milestones.map((n, i) =>
      `<li class="${i < index ? "done" : i === index ? "current" : ""}">${i < index ? "✓" : n} ${labels[i]}</li>`,
    ).join("")}</ol>
    <section class="story-letter"><p>${index ? step(0) : ""}「${wish}」</p>
      ${choice === undefined ? "" : `<p>${step(1)}${place} · ${story.options[choice]}</p>`}
      ${answer}${gift}</section>
    ${hint ? `<p class="story-hint">${hint}</p>` : ""}
    <div class="story-options">${options}</div>
    <footer>${button("story", "我的故事")}${button("close", "回到校园")}</footer>`;
}

export function bindStorybook(panel: HTMLElement, g: Campus, id?: StudentId) {
  if (!id || id === g.a.player) {
    panel.innerHTML = album(g);
    const filter = panel.querySelector<HTMLButtonElement>("[data-gifts]")!;
    filter.onclick = () => {
      const active = filter.getAttribute("aria-pressed") !== "true";
      filter.setAttribute("aria-pressed", String(active));
      for (const card of panel.querySelectorAll<HTMLButtonElement>(".story-list button:not(.collected)"))
        card.hidden = active;
      panel.querySelector<HTMLElement>(".empty-gifts")!.hidden = !active || collection(g.a) > 0;
    };
    return;
  }
  const index = chapterIndex(g.a, id);
  panel.innerHTML = chapterPanel(g, id);
  for (const el of panel.querySelectorAll<HTMLButtonElement>("[data-record]")) {
    el.onclick = () => {
      if (!el.isConnected || g.page !== "stories") return;
      const value = el.dataset.record;
      const choice = value === "0" ? 0 : value === "1" ? 1 : undefined;
      if (advanceStory(g, id, index, choice)) {
        bindStorybook(panel, g, id);
        panel.scrollTop = panel.scrollHeight;
      }
    };
  }
}
