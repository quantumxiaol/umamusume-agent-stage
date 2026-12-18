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

export function motionGallery(player: string, race: boolean) {
  const looks = Object.keys(roster).flatMap((id) =>
    (id === "trainer" ? [false] : [false, true])
      .map((isRace) => ({
        key: bundle(id, isRace),
        text: roster[id] + (id === "trainer" ? "" : isRace ? " · 决胜服" : " · 制服"),
      }))
      .filter(({ key }) => animated.has(key)),
  );
  const options = looks
    .map(
      ({ key, text }) =>
        '<option value="' +
        key +
        '"' +
        (key === bundle(player, race) ? " selected" : "") +
        ">" +
        text +
        "</option>",
    )
    .join("");
  return (
    '<div class="switch"><select aria-label="预览角色与服装">' +
    options +
    '</select><button data-do="wardrobe">返回换装</button></div><div class="poses"></div>'
  );
}

export function bindGallery(panel: HTMLElement) {
  const select = panel.querySelector("select")!;
  const grid = panel.querySelector<HTMLElement>(".poses")!;
  function show() {
    grid.replaceChildren();
    for (const motion of motions) {
      const url = clipURL(select.value, motion);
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
  }
  select.addEventListener("change", show);
  show();
}
