import { dutyAt } from "../game/staff";
import { roster } from "../game/life";
import type { Campus } from "../game/simulation";
import { hallIds, houseOf, isHall, isRoom, nameplate, roomNumber, roomsOn } from "../game/dorms";
import { names, regions, regionOf, type Place } from "../game/world";
import { regionAt } from "../art/guide";
import type { View } from "../art/view";
import { route } from "../game/navigation";
import { homeOf } from "../game/residents";
import { button } from "./elements";

function residenceDirectory(g: Campus, place: Place) {
  if (place !== "dormitory" && !isHall(place) && !isRoom(place)) return "";
  const current = homeOf(g.a.player).place;
  const entries = hallIds.filter((h) => place === "dormitory" || houseOf(h) === houseOf(place));
  return (
    '<details class="room-directory" ' +
    (place === "dormitory" ? "" : "open") +
    "><summary>寮内门牌 · 选择寝室步行前往</summary>" +
    entries
      .map(
        (h) =>
          "<h2>" +
          names[h] +
          '</h2><div class="sites">' +
          roomsOn(h)
            .map((room) =>
              button(
                "go/" + room,
                (current === room ? "★ " : "") + roomNumber(room) + " · " + nameplate(room),
                room === place ? "primary" : "",
              ),
            )
            .join("") +
          "</div>",
      )
      .join("") +
    "</details>"
  );
}

export function mapPanel(g: Campus, wide: boolean) {
  const a = g.a;
  const z = g.zone;
  return (
    '<div class="mapbody"><div class="local"><canvas></canvas><div class="switch"><p>' +
    (wide ? "点击地名步行" : "红点是你 · 蓝点是其他人") +
    "</p>" +
    button("switchMap", wide ? "本区详情" : "学园全景") +
    '</div></div><div class="routes">' +
    regions
      .map((id) =>
        button(
          "go/" + id,
          "<b>" +
            names[id] +
            "</b><small>" +
            (id === a.place
              ? "当前"
              : id === regionOf(a.place)
                ? "回一楼"
                : route(a.place, id).length + " 段路") +
            "</small>",
          id === regionOf(a.place) ? "primary" : "",
        ),
      )
      .join("") +
    "</div></div>" +
    residenceDirectory(g, z.id) +
    "<h2>" +
    names[z.id] +
    ' · 自动寻路</h2><div class="sites">' +
    z.sites
      .map((s, i) => {
        const task = dutyAt(a, s.event);
        return button("locate/" + i, task ? task.title : s.label);
      })
      .filter((_, i) => z.sites.findIndex((s) => s.label === z.sites[i]!.label) === i)
      .join("") +
    "</div>" +
    '<h2>附近的人物</h2><div class="sites">' +
    (g.walkers.map((w) => button("find/" + w.id, roster[w.id]!)).join("") ||
      "<small>此刻四周很安静。</small>") +
    "</div>"
  );
}

export function bindMap(canvas: HTMLCanvasElement, g: Campus, view: View, wide: boolean) {
  const z = g.zone;
  view.guide(canvas, wide);
  canvas.onclick = (e) => {
    const d = canvas.getBoundingClientRect();
    if (wide) {
      const to = regionAt(
        ((e.clientX - d.left) / d.width) * canvas.width,
        ((e.clientY - d.top) / d.height) * canvas.height,
      );
      if (to) g.travel(to);
      return;
    }
    const p = { x: ((e.clientX - d.left) / d.width) * z.w, y: ((e.clientY - d.top) / d.height) * z.h };
    const target = [...z.exits, ...g.walkers].find((t) => Math.hypot(t.x - p.x, t.y - p.y) < z.w / 45);
    g.open(null);
    g.moveTo(p, target);
  };
}
