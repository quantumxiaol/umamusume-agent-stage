import { type Kind } from "../game/world";
import { box, paper, X } from "./ground";

export const sheets = [
  "trees",
  "props",
  "hall",
  "town",
  "fountain",
  "lobby",
  "details",
  "stand",
  "arcade",
  "furniture",
  "fuchu",
] as const;
type Source = (key: string) => HTMLImageElement;

export function buildScenery(image: Source) {
  // Source rectangles are calibrated to each sprite's footprint, not the atlas cell.
  function sprite(
    sheet: (typeof sheets)[number],
    w: number,
    h: number,
    x = 0,
    y = 0,
    sw = image(sheet).width,
    sh = image(sheet).height,
  ) {
    const c = paper(w, h);
    c.imageSmoothingQuality = "high";
    c.drawImage(image(sheet), x, y, sw, sh, 0, 0, w, h);
    return c.canvas;
  }
  const result: Record<Kind, HTMLCanvasElement> = {
    bed: sprite("furniture", 95, 114, 56, 10, 342, 409),
    wardrobe: sprite("furniture", 82, 112, 472, 0, 303, 413),
    desk: sprite("furniture", 98, 86, 841, 18, 393, 391),
    chalkboard: sprite("furniture", 168, 113, 3, 451, 439, 347),
    pupil: sprite("furniture", 52, 54, 476, 455, 305, 369),
    window: sprite("furniture", 102, 111, 844, 418, 403, 409),
    door: door(),
    counter: sprite("furniture", 146, 106, 0, 871, 430, 378),
    oven: sprite("furniture", 126, 134, 431, 834, 380, 411),
    station: sprite("fuchu", 748, 283, 6, 6, 750, 304),
    bus: sprite("fuchu", 280, 100, 843, 52, 671, 248),
    slides: sprite("fuchu", 241, 152, 116, 317, 561, 352),
    gazebo: sprite("fuchu", 245, 152, 874, 317, 584, 353),
    bridge: sprite("fuchu", 607, 200, 5, 725, 794, 277),
    tree: sprite("trees", 162, 154, 0, 0, 615, 568),
    cherry: sprite("trees", 187, 164, 619, 0, 635, 572),
    linden: sprite("trees", 116, 174, 66, 576, 448, 645),
    oak: sprite("trees", 186, 158, 515, 580, 739, 636),
    bench: sprite("props", 65, 41, 32, 79, 374, 301),
    lamp: sprite("props", 26, 95, 565, 0, 124, 410),
    sign: sprite("props", 39, 55, 925, 40, 244, 362),
    roses: sprite("props", 74, 33, 10, 504, 392, 234),
    hedge: sprite("props", 76, 36, 430, 521, 392, 220),
    plant: sprite("props", 34, 47, 920, 425, 250, 385),
    board: sprite("props", 76, 77, 15, 845, 380, 380),
    vendor: sprite("props", 44, 66, 494, 848, 264, 380),
    table: sprite("props", 82, 56, 836, 875, 417, 338),
    fountain: sprite("fountain", 204, 174),
    hall: sprite("hall", 40 * X, 373, 52, 0, 1878, 793),
    bakery: sprite("town", 317, 240, 14, 4, 486, 495),
    florist: sprite("town", 317, 226, 540, 47, 455, 453),
    cafe: sprite("town", 317, 231, 1056, 37, 453, 464),
    dormRed: sprite("town", 413, 274, 4, 550, 504, 456),
    dormBlue: sprite("town", 413, 274, 516, 550, 504, 456),
    stage: sprite("town", 232, 148, 1030, 581, 504, 420),
    glass: sprite("lobby", 44 * X, 260),
    arch: sprite("arcade", 490, 139, 84, 0, 2004, 724),
    gate: sprite("details", 48, 116, 164, 11, 190, 490),
    wall: sprite("details", 96, 52, 560, 205, 394, 269),
    stairs: sprite("details", 142, 138, 1024, 10, 490, 490),
    sofa: sprite("details", 82, 52, 17, 590, 480, 380),
    shelf: sprite("details", 95, 97, 1016, 548, 498, 424),
    jukebox: sprite("details", 51, 76, 593, 528, 307, 453),
    stand: sprite("stand", 29 * X, 147, 24, 44, 2125, 647),
    goal: net(true),
    net: net(false),
    flag: flag(),
    plot: plot(),
  };
  return result;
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
