import { actorURL } from "../art/actors";
import { bundle, roster } from "../game/life";
import { isLook, isStaff, looks, staffRoles, type Look } from "../game/roles";
import type { Trainer } from "../game/trainer";

export function portrait(id: string, race = false, look?: string) {
  const url = actorURL(bundle(id, race, look));
  return `<span class="portrait"><img alt="" loading="lazy" decoding="async" src="${url}"></span>`;
}

const normalize = (s: string) => s.toLowerCase().replace(/[\s.'_-]+/g, "");
export function matchesStudent(id: string, query: string, trainerName = "", trainerLook: Look = "trainer") {
  if (id === "trainer") id = trainerLook;
  const key = normalize(query);
  const role = isStaff(id) ? "教职员" + staffRoles[id] + (id === "akikawa-yayoi" ? "秋川弥生" : "") : "";
  if (isLook(id) && (normalize(looks[id]).includes(key) || normalize(trainerName).includes(key))) return true;
  return normalize(id).includes(key) || (roster[id] ?? "").includes(key) || role.includes(key);
}

// Keep filtering local to the open panel. No profile or schedule changes.
export function bindStudentFilter(panel: HTMLElement, query = "", trainer?: Trainer) {
  const grid = panel.querySelector<HTMLElement>(".cast, .people-list");
  const select = panel.querySelector<HTMLSelectElement>(".gallery-student select");
  if (!grid && !select) return;
  const buttons = grid ? [...grid.querySelectorAll<HTMLButtonElement>("button[data-do]")] : [];
  const options = select ? [...select.options] : [];
  const field = document.createElement("input");
  field.type = "search";
  field.className = "student-filter";
  field.placeholder = "搜索角色";
  field.setAttribute("aria-label", "搜索角色");
  field.maxLength = 64;
  panel.querySelector("header")!.insertBefore(field, panel.querySelector("header .close"));
  const message = document.createElement("p");
  message.className = "empty-cast";
  message.setAttribute("role", "status");
  message.hidden = true;
  message.textContent = "没有找到这位角色";
  if (grid) grid.prepend(message);
  else panel.querySelector(".gallery-tools")!.before(message);
  const filter = () => {
    let count = 0;
    for (const button of buttons) {
      const id = button.dataset.do!.split("/")[1]!;
      button.hidden = !matchesStudent(id, field.value, trainer?.name, trainer?.look);
      if (!button.hidden) count++;
    }
    grid?.scrollTo(0, 0);
    if (select) {
      const previous = select.value;
      // The gallery lists each look separately, including the classic "trainer" option.
      const visible = options.filter((option) => matchesStudent(option.value, field.value, trainer?.name));
      count = visible.length;
      if (count) {
        select.replaceChildren(...visible);
        select.value = visible.some((option) => option.value === previous) ? previous : visible[0]!.value;
        if (select.value !== previous) select.dispatchEvent(new Event("change"));
      }
      for (const part of panel.querySelectorAll<HTMLElement>(".gallery-student, .gallery-looks, .poses"))
        part.hidden = !count;
    }
    message.hidden = count > 0;
  };
  field.oninput = filter;
  if (query) {
    field.value = query;
    filter();
  }
}
