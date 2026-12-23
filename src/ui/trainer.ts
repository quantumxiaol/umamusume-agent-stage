import type { Progress } from "../game/life";
import type { Campus } from "../game/simulation";
import { looks } from "../game/roles";
import { ages, bioLimit, coached, criteria, editTrainer, genders, profile, rank, ranks } from "../game/trainer";
import { portrait } from "./directory";
import { button, escapeText } from "./elements";
import "./desk.css";

export function career(a: Progress) {
  if (a.player !== "trainer") return "";
  const t = profile(a);
  const level = rank(a);
  const personal = [ranks[level], t.gender !== "unspecified" && genders[t.gender],
    t.ageGroup !== "unspecified" && `<span>${ages[t.ageGroup]}</span>`].filter(Boolean).join(" · ");
  return `<section class="stationery career">
    <div>${portrait("trainer", false, t.look)}<b>${escapeText(t.name)}<br><small>${personal}</small></b>${button("trainer-card", "编辑名片")}</div>
    ${t.bio ? "<p>" + escapeText(t.bio) + "</p>" : ""}
    <p class="career-totals"><span>在校 ${t.days + 1} 天</span><span>指导 ${coached(a)} 次</span>
      <span>破纪录 ${t.records} 次</span><span>校内赛达标 ${t.qualified} 次</span></p>
    <p>学识 ${a.knowledge}　自身体能 ${a.fitness}　${a.done.includes("jog") ? "今日已慢跑" : "可去起跑旗或河堤慢跑"}</p>
    ${criteria[level] ? "<small>晋升" + ranks[level + 1] + "　" + criteria[level] + "</small>" : ""}
  </section>`;
}

const options = (labels: Record<string, string>, current: string) =>
  Object.entries(labels).map(([id, label]) =>
    `<option value="${id}"${current === id ? " selected" : ""}>${label}</option>`).join("");

export type TrainerOrigin = "team" | "wardrobe";

export function trainerPanel(a: Progress, origin: TrainerOrigin = "team") {
  const t = profile(a);
  return `<section class="stationery profile-form">
    <fieldset><legend>外观形象</legend>
      <div class="looks">${Object.entries(looks).map(([look, text]) =>
        `<label><input type="radio" name="look" value="${look}" ${t.look === look ? "checked" : ""}>
          ${portrait("trainer", false, look)}${text}</label>`).join("")}</div>
    </fieldset>
    <label>姓名或称呼 <small>最多 12 字</small><input name="nickname" placeholder="训练员" value="${escapeText(t.name)}"></label>
    <div class="personal-fields">
      <label>性别<select name="gender">${options(genders, t.gender)}</select></label>
      <label>年龄段<select name="ageGroup">${options(ages, t.ageGroup)}</select></label>
    </div>
    <label>个人简介 <small>选填，最多 ${bioLimit} 字</small>
      <textarea name="bio" rows="3" placeholder="写写你的经历、爱好，或是来到学园的理由。">${escapeText(t.bio)}</textarea></label>
    <small>外观可随时更换。自由交谈会将名片发给 AI，请勿填写隐私信息。</small>
    <p role="status"></p></section>
    <footer>${button(origin, "返回")}<button data-apply class="primary">保存名片</button></footer>`;
}

export function bindTrainer(panel: HTMLElement, g: Campus, origin: TrainerOrigin) {
  panel.querySelector<HTMLButtonElement>("[data-apply]")!.onclick = () => {
    if (!panel.isConnected || g.page !== "trainer-card") return;
    const read = (name: string) => panel.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      '[name="' + name + '"]' + (name === "look" ? ":checked" : ""),
    )!.value;
    if (editTrainer(g.a, {
      name: read("nickname"), gender: read("gender"), ageGroup: read("ageGroup"), look: read("look"), bio: read("bio"),
    })) g.open(origin);
    else panel.querySelector('[role="status"]')!.textContent = "姓名或称呼限单行 12 字，不能含制表符。个人简介最多 " + bioLimit + " 字。";
  };
}
