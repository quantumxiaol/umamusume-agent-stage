import type { Kind } from "../game/world";
import type { Sprite } from "./sprites";
import { box, paper, X } from "./ground";

export function drawings(): Record<Exclude<Kind, Sprite>, HTMLCanvasElement> {
  return {
    ottoman: ottoman(),
    roomDoor: roomDoor(),
    door: door(),
    medical: furniture("medical"),
    weights: furniture("weights"),
    block: furniture("block"),
    scoreboard: furniture("scoreboard"),
    torii: shrineArt(true),
    sanctuary: shrineArt(false),
    goal: net(true),
    net: net(false),
    flag: flag(),
    plot: plot(),
  };
}

function ottoman() {
  const c = paper(45, 40);
  const b = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);
  b("#624438", 3, 34, 39, 5);
  b("#54603c", 1, 6, 43, 31);
  b("#596932", 3, 2, 39, 29);
  b("#a8c563", 3, 6, 39, 28);
  b("#72963d", 4, 15, 38, 18);
  b("#88ab45", 4, 15, 36, 15);
  b("#cfed88", 3, 4, 38, 11);
  b("#e8f7af", 3, 13, 39, 2);
  b("#f5ffd6", 4, 4, 36, 2);
  b("#c9e47b", 5, 6, 34, 5);
  b("#bbd85d", 3, 16, 2, 16);
  b("#4c5c2e", 7, 36, 6, 3);
  b("#4c5c2e", 32, 36, 6, 3);
  return c.canvas;
}
function roomDoor() {
  const c = paper(84, 120);
  const b = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);
  b("#593b3e", 2, 4, 80, 116);
  b("#ab6546", 4, 5, 76, 113);
  b("#784432", 7, 6, 70, 110);
  b("#402b32", 10, 9, 64, 111);
  b("#bb7044", 12, 11, 60, 106);
  for (const x of [16, 45])
    for (const [y, h] of [
      [16, 57],
      [82, 30],
    ] as const) {
      b("#edb468", x, y, 23, h);
      b("#8c4e37", x, y, 22, h - 2);
      b("#ad623c", x + 2, y + 3, 19, h - 6);
      b("#cd8852", x + 4, y + 5, 15, h - 10);
      b("#f0ad65", x + 5, y + 5, 13, 2);
      b("#bd7647", x + 7, y + 11, 2, h - 17);
    }
  b("#733d33", 0, 0, 84, 9);
  b("#ffd289", 1, 1, 82, 3);
  b("#562f39", 64, 68, 7, 15);
  b("#d79748", 65, 69, 5, 13);
  b("#ffdc72", 58, 71, 11, 4);
  b("#fff4b9", 57, 71, 10, 1);
  b("#ffe4a7", 6, 10, 1, 104);
  return c.canvas;
}
function door() {
  const c = paper(84, 114);
  box(c, "#5e3530", 0, 0, 84, 114);
  box(c, "#a85c35", 3, 3, 78, 111);
  for (const x of [7, 43]) {
    box(c, "#743831", x, 7, 34, 106);
    box(c, "#c9814d", x + 2, 9, 30, 102);
    box(c, "#ffe8b4", x + 5, 13, 24, 44);
    for (const y of [16, 36]) box(c, "#a6d9db", x + 7, y, 20, 17);
    box(c, "#955132", x + 5, 66, 24, 38);
    box(c, "#e29a59", x + 7, 68, 20, 33);
    box(c, "#ffeb93", x + 14, 60, 6, 5);
  }
  return c.canvas;
}
function net(goal: boolean) {
  const w = X * (goal ? 5 : 7),
    h = goal ? 53 : 24;
  const c = paper(w, h);
  for (let i = 0; i < w; i += 5) box(c, "#ffffffb3", i, 0, 1, h);
  for (let i = 0; i < h; i += 5) box(c, "#ffffffb3", 0, i, w, 1);
  box(c, "#fdf5de", 0, 0, w, 3);
  box(c, "#fff9d7", 0, 0, 4, h);
  box(c, "#fff9d7", w - 4, 0, 4, h);
  return c.canvas;
}
function flag() {
  const c = paper(36, 58);
  box(c, "#513345", 2, 1, 4, 57);
  box(c, "#ffc061", 3, 0, 2, 56);
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) box(c, (i + j) % 2 ? "#fffdd6" : "#ef6954", 6 + i * 5, 4 + j * 5, 5, 5);
  return c.canvas;
}
function plot() {
  const c = paper(72, 32);
  box(c, "#925139", 0, 0, 72, 32);
  for (let j = 2; j < 30; j += 7)
    for (let i = 1; i < 69; i += 7) {
      box(c, "#c67e42", i, j, 7, 5);
      box(c, "#edaa60", i, j, 5, 1);
    }
  return c.canvas;
}

// Small hand-drawn props use the same bottom-center pivot as the atlas sprites.
function furniture(kind: "medical" | "weights" | "block" | "scoreboard") {
  const [w, h] = { medical: [78, 84], weights: [106, 68], block: [44, 28], scoreboard: [322, 154] }[kind]!;
  const c = paper(w!, h!);
  const b = (color: string, x: number, y: number, width: number, height: number) =>
    box(c, color, x, y, width, height);
  if (kind === "medical") {
    b("#326462", 0, 0, 78, 83);
    b("#75abaa", 3, 3, 72, 76);
    b("#ffffe2", 7, 7, 64, 67);
    b("#e46254", 31, 18, 16, 45);
    b("#e46254", 16, 33, 46, 15);
  } else if (kind === "weights") {
    for (const x of [19, 80]) {
      b("#4a3854", x - 6, 59, 20, 8);
      b("#4a3854", x, 8, 8, 54);
      b("#9bb3c1", x + 2, 10, 4, 49);
      b("#ffb649", x, 42, 8, 5);
    }
    b("#42394a", 0, 17, 106, 7);
    b("#eff9f0", 2, 18, 102, 2);
    for (const x of [5, 12, 86, 93]) {
      b("#3c364b", x, 4, 7, 33);
      b("#677087", x + 1, 6, 4, 27);
      b("#ffb04d", x + 1, 8, 4, 4);
    }
    b("#453343", 30, 47, 45, 13);
    b("#be4c3b", 32, 49, 41, 8);
    b("#ffbb76", 34, 49, 36, 2);
  } else if (kind === "block") {
    b("#49778e", 5, 8, 34, 20);
    b("#f7f4d6", 7, 9, 30, 16);
    b("#80c7c9", 8, 11, 28, 4);
    b("#1e637c", 0, 1, 44, 10);
    b("#53b3ce", 2, 2, 40, 6);
    b("#b0f4e8", 2, 2, 40, 2);
  } else {
    for (const x of [44, 262]) {
      b("#3a4355", x, 95, 16, 59);
      b("#838d90", x + 4, 112, 6, 42);
    }
    b("#282b40", 0, 8, 322, 111);
    b("#cf9b5d", 4, 12, 314, 103);
    b("#244844", 7, 15, 308, 97);
    b("#193635", 12, 50, 298, 55);
    c.font = "bold 20px monospace";
    c.textAlign = "center";
    c.fillStyle = "#ffd779";
    c.fillText("TOKYO   ·   TURF", 161, 39);
    for (let i = 0; i < 6; i++) {
      b(["#fff5ce", "#ee9b72", "#ed5358", "#64b8df", "#ffd65a", "#85ce7a"][i]!, 18 + i * 49, 57, 40, 39);
      c.fillStyle = "#332a40";
      c.fillText(String(i + 1), 38 + i * 49, 84);
    }
  }
  return c.canvas;
}

function shrineArt(gate: boolean) {
  const c = paper(320, gate ? 201 : 240);
  const ink = "#42323e",
    wood = "#982f26",
    red = "#e55029",
    gold = "#ffcf69";
  const b = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);
  const post = (x: number, y: number, h: number) => {
    b(ink, x - 10, y, 20, h);
    b(wood, x - 8, y, 16, h - 5);
    b(red, x - 7, y, 11, h - 13);
    b("#fc9960", x - 6, y, 3, h - 13);
    b(ink, x - 12, y + h - 22, 24, 22);
    b("#6e5252", x - 9, y + h - 19, 18, 12);
    b(gold, x - 10, y + h - 22, 20, 3);
  };
  if (gate) {
    for (const x of [64, 256]) post(x, 28, 172);
    b(ink, 22, 60, 276, 20);
    b(red, 24, 61, 272, 14);
    b("#ff8854", 24, 61, 272, 4);
    b(wood, 37, 27, 246, 21);
  } else {
    b(ink, 27, 93, 266, 124);
    b(wood, 32, 95, 256, 118);
    for (let x = 36; x < 288; x += 9) b("#f8d298", x, 99, 6, 83);
    for (let y = 109; y <= 177; y += 13) b("#693535", 32, y, 256, 3);
    b(ink, 106, 112, 108, 78);
    for (let x = 113; x < 211; x += 9) b("#966043", x, 120, 5, 65);
    b("#dfac71", 34, 185, 252, 11);
    for (const x of [39, 99, 221, 281]) post(x, 94, 113);
    for (let i = 0; i < 4; i++) {
      b(ink, 66 - 6 * i, 208 + i * 8, 188 + 12 * i, 8);
      b("#c69c81", 69 - 6 * i, 208 + i * 8, 182 + 12 * i, 5);
    }
    for (let x = 48; x < 290; x += 18) b("#eb5830", x, 91, 11, 15);
    for (const x of [65, 255]) {
      b(ink, x - 9, 112, 18, 43);
      b("#ff8847", x - 12, 117, 24, 30);
      for (let i = 0; i < 4; i++) b("#ffe385", x - 9, 120 + i * 7, 18, 4);
    }
    b("#f6e6bf", 158, 104, 4, 72);
    b(ink, 125, 173, 70, 35);
    b("#ae5f35", 128, 176, 64, 29);
    b("#f4bc6e", 123, 177, 74, 6);
    for (let x = 134; x < 190; x += 10) b("#76402c", x, 186, 4, 17);
  }
  // Stepped eaves with a curved ridge and glazed roof tiles.
  for (let i = 0; i < 80; i++) {
    const x = i * 4,
      edge = Math.abs(i - 39.5) / 40,
      y = Math.round((gate ? 14 : 70) - 14 * edge ** 5);
    if (!gate && i > 2 && i < 77) {
      const ridge = 7 + Math.max(0, Math.round((edge - 0.63) * 140));
      b(i % 2 ? "#36465a" : "#475568", x, ridge, 4, y - ridge + 5);
      b("#97ac9d", x, ridge, 4, 3);
    }
    b(ink, x, y, 4, 13);
    b("#5c7271", x, y, 4, 3);
    if (i > 2 && i < 77) {
      b(wood, x, y + 13, 4, 11);
      b(red, x, y + 13, 4, 6);
    }
  }
  const y = gate ? 30 : 78;
  b(ink, 143, y, 34, 44);
  b(gold, 145, y + 2, 30, 39);
  b("#304850", 148, y + 5, 24, 33);
  for (const x of [151, 164]) {
    b(gold, x, y + 13, 5, 14);
    b("#fff0af", x - 1, y + 12, 7, 4);
    b(ink, x + 2, y + 20, 2, 2);
  }
  b(gold, 153, y + 26, 14, 4);
  b(gold, 156, y + 30, 8, 2);
  if (gate) {
    for (let i = 0; i < 46; i++) {
      const drop = 80 + Math.round(11 * Math.sin((i * Math.PI) / 45));
      b(ink, 68 + 4 * i, drop, 4, 6);
      b(i % 2 ? gold : "#e9a451", 68 + 4 * i, drop, 4, 4);
      if (i % 9 === 4) {
        for (let j = 0; j < 4; j++)
          b(j % 2 ? "#e1daba" : "#fffced", 67 + 4 * i + (j % 2) * 4, drop + 4 + j * 5, 7, 6);
      }
    }
  }
  return c.canvas;
}
