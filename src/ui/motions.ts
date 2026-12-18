import { animated, clipURL, motions, specification, type Motion } from "../art/animation";
import { bundle, roster } from "../game/life";
import "./motions.css";

const labels: Record<Motion, string> = {
  run: "跑步",
  sit: "小坐",
  sleep: "入睡",
  talk: "交谈",
  blink: "眨眼",
  eat: "用餐",
  read: "阅读",
  happy: "开心",
  sad: "难过",
  angry: "生气",
  surprised: "惊讶",
  ear_twitch: "动耳",
  tail_sway: "摆尾",
};
const facings: Record<string, string> = { down: "正面", left: "向左", right: "向右", up: "背面" };

const students = Object.keys(roster).filter(
  (id) => id !== "trainer" && (animated.has(bundle(id)) || animated.has(bundle(id, true))),
);

export function motionGallery(player: string, race: boolean) {
  if (!students.length) return '<p>暂无可预览的学生动作。</p><button data-do="wardrobe">返回换装</button>';
  const current = students.includes(player) ? player : "silence-suzuka";
  const options = students
    .map((id) => `<option value="${id}"${id === current ? " selected" : ""}>${roster[id]}</option>`)
    .join("");
  return `<div class="gallery-tools">
    <div class="gallery-student">
      <button type="button" data-step="-1" aria-label="上一位学生">‹</button>
      <select aria-label="预览角色">${options}</select>
      <button type="button" data-step="1" aria-label="下一位学生">›</button>
    </div>
    <div class="gallery-looks" role="group" aria-label="预览服装">
      <button type="button" data-look="uniform" aria-pressed="${!race}">制服</button>
      <button type="button" data-look="race-outfit" aria-pressed="${race}">决胜服</button>
    </div>
    <button data-do="wardrobe">返回换装</button>
  </div><div class="poses"></div>`;
}

export function bindGallery(panel: HTMLElement) {
  const select = panel.querySelector("select");
  if (!select) return;
  const grid = panel.querySelector<HTMLElement>(".poses")!;
  const looks = panel.querySelectorAll<HTMLButtonElement>("[data-look]");
  let race = panel.querySelector('[data-look="race-outfit"]')?.getAttribute("aria-pressed") === "true";

  const show = () => {
    const id = select.value;
    if (!animated.has(bundle(id, race))) race = !race;
    const key = bundle(id, race);
    for (const button of looks) {
      const isRace = button.dataset.look === "race-outfit";
      button.disabled = !animated.has(bundle(id, isRace));
      button.classList.toggle("primary", isRace === race);
      button.setAttribute("aria-pressed", String(isRace === race));
    }
    grid.replaceChildren();
    for (const motion of motions) {
      const url = clipURL(key, motion);
      if (!url) continue;
      const spec = specification(motion);
      spec.directions.forEach((face, index) => {
        const figure = document.createElement("figure");
        const label = document.createElement("figcaption");
        label.textContent = labels[motion] + (spec.directions.length > 1 ? " · " + facings[face] : "");
        const crop = document.createElement("div");
        const image = new Image();
        image.alt = "";
        image.style.width = 100 * spec.directions.length + "%";
        image.style.left = -100 * index + "%";
        image.style.animationTimingFunction = "steps(" + spec.frame_count + ")";
        image.style.animationDuration = spec.frame_count / spec.fps + "s";
        image.onerror = () => {
          crop.textContent = "暂不可用";
        };
        image.src = url;
        crop.append(image);
        figure.append(crop, label);
        grid.append(figure);
      });
    }
  };
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-step]")) {
    button.onclick = () => {
      const count = select.options.length;
      select.selectedIndex = (select.selectedIndex + Number(button.dataset.step) + count) % count;
      show();
    };
  }
  for (const button of looks) {
    button.onclick = () => {
      race = button.dataset.look === "race-outfit";
      show();
    };
  }
  select.addEventListener("change", show);
  show();
}
