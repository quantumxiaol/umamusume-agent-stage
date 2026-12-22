import type { Progress } from "../game/life";
import type { Campus } from "../game/simulation";
import { coached, criteria, editTrainer, looks, profile, rank, ranks } from "../game/trainer";
import { portrait } from "./directory";
import { button, escapeText } from "./elements";
import "./desk.css";

export function career(a: Progress) {
  if (a.player !== "trainer") return "";
  const t = profile(a);
  const level = rank(a);
  return `<section class="stationery career">
    <div>${portrait("trainer", false, t.look)}<b>${escapeText(t.name)}<br><small>${ranks[level]}</small></b>${button("trainer-card", "编辑名片")}</div>
    ${t.policy ? "<p>“" + escapeText(t.policy) + "”</p>" : ""}
    <p>执教 ${t.days + 1} 天　指导 ${coached(a)} 次　破纪录 ${t.records} 次　校内赛达标 ${t.qualified} 次</p>
    <p>学识 ${a.knowledge}　自身体能 ${a.fitness}　${a.done.includes("jog") ? "今日已慢跑" : "可去起跑旗或河堤慢跑"}</p>
    ${criteria[level] ? "<small>晋升" + ranks[level + 1] + "　" + criteria[level] + "</small>" : ""}
  </section>`;
}

export function trainerPanel(a: Progress) {
  const t = profile(a);
  return `<section class="stationery">
    <label>称呼 <small>最多 12 字</small><input name="nickname" value="${escapeText(t.name)}"></label>
    <div class="looks">${Object.entries(looks).map(([look, text]) =>
      `<label>${portrait("trainer", false, look)}<input type="radio" name="look" value="${look}" ${t.look === look ? "checked" : ""}>${text}</label>`).join("")}</div>
    <label>执教方针 <small>选填，最多 60 字</small><textarea name="policy" rows="3">${escapeText(t.policy)}</textarea></label>
    <small>自由交谈时，对方会看到这份名片。换装保留当前训练员的全部进度。</small>
    <p role="status"></p></section>
    <footer>${button("team", "返回")}<button data-apply class="primary">保存名片</button></footer>`;
}

export function bindTrainer(panel: HTMLElement, g: Campus) {
  panel.querySelector<HTMLButtonElement>("[data-apply]")!.onclick = () => {
    if (!panel.isConnected || g.page !== "trainer-card") return;
    const read = (selector: string) => panel.querySelector<HTMLInputElement>(selector)!.value;
    if (editTrainer(g.a, read('[name="nickname"]'), read('[name="policy"]'), read('[name="look"]:checked')))
      g.open("team");
    else panel.querySelector('[role="status"]')!.textContent = "请检查称呼和方针的字数。";
  };
}
