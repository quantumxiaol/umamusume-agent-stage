import { houseName, isHall } from "../game/dorms";
import { box, oval, random, tau, X, Y, type Brush } from "./ground";
import { names, regionOf, type Region, type Kind, type Place, type Point, type Zone } from "../game/world";
import type { buildScenery } from "./scenery";

type Pictures = ReturnType<typeof buildScenery>;
const regions: Record<Region, Point> = {
  ritto_1f: { x: 108, y: 501 },
  miho_1f: { x: 450, y: 501 },
  library: { x: 123, y: 267 },
  cafeteria: { x: 527, y: 267 },
  infirmary: { x: 123, y: 310 },
  office: { x: 527, y: 177 },
  council: { x: 527, y: 222 },
  clubroom: { x: 527, y: 311 },
  gym: { x: 101, y: 74 },
  pool: { x: 606, y: 74 },
  shrine: { x: 108, y: 578 },
  racecourse: { x: 606, y: 665 },
  classroom: { x: 124, y: 177 },
  corridor: { x: 124, y: 224 },
  dormitory: { x: 279, y: 480 },
  academy_gate: { x: 328, y: 375 },
  goddess_plaza: { x: 328, y: 267 },
  main_lobby: { x: 328, y: 182 },
  training_ground: { x: 328, y: 73 },
  shopping_street: { x: 595, y: 443 },
  bakery_shop: { x: 603, y: 495 },
  station: { x: 610, y: 578 },
  park: { x: 323, y: 578 },
  riverbank: { x: 323, y: 665 },
};

export function pin(c: Brush, x: number, y: number, r: number, color: string) {
  oval(c, "#6538217d", x + 1, y + 3, r + 2, r + 2);
  oval(c, "#fff9d6", x, y, r + 2, r + 2);
  oval(c, color, x, y, r, r);
}

function picture(c: Brush, art: Pictures, kind: Kind, x: number, y: number, w: number, h: number) {
  c.drawImage(art[kind], x - w / 2, y - h, w, h);
}

export function localGuide(
  c: Brush,
  z: Zone,
  art: Pictures,
  ground: HTMLCanvasElement,
  player: Point,
  walkers: Point[],
) {
  const r = Math.max(1.2, z.w / 70);
  c.canvas.width = z.w * 10;
  c.canvas.height = z.h * 7;
  c.drawImage(ground, 0, 0, z.w * X, z.h * Y, 0, 0, c.canvas.width, c.canvas.height);
  for (const p of [...z.props].sort((a, b) => a.y - b.y)) {
    const tree = ["tree", "oak", "cherry", "linden"].includes(p.kind);
    const w = tree ? 42 : p.width * 10;
    const h = Math.min(100, (w * art[p.kind].height) / art[p.kind].width);
    picture(c, art, p.kind, p.x * 10, p.y * 7 + (tree ? 11 : p.kind === "fountain" ? 24 : 2), w, h);
  }
  for (const p of z.exits) pin(c, p.x * 10, p.y * 7, 8 * r, "#057378");
  for (const p of walkers) pin(c, p.x * 10, p.y * 7, 4 * r, "#4e82df");
  pin(c, player.x * 10, player.y * 7, 7 * r, "#dc4329");
}

export function campusGuide(c: Brush, art: Pictures, place: Place) {
  c.canvas.width = 720;
  c.canvas.height = 700;
  box(c, "#bfe383", 0, 0, 720, 526);
  const rnd = random(44);
  function grove(x: number, y: number, w: number, h: number, count: number) {
    const points = Array.from({ length: count }, () => ({ x: x + rnd() * w, y: y + rnd() * h }));
    for (const p of points.sort((a, b) => a.y - b.y))
      picture(c, art, rnd() < 0.12 ? "cherry" : "oak", p.x, p.y, 33, 31);
  }
  grove(0, 0, 720, 142, 675);
  grove(0, 123, 77, 292, 140);
  grove(620, 122, 100, 274, 152);
  for (const y of [143, 255, 310, 396, 470]) box(c, "#fff1c7", 26, y, 649, 10);
  for (const x of [67, 211, 484, 602]) box(c, "#fff1c7", x, 143, 9, 257);
  box(c, "#ffebbe", 312, 100, 32, 390);
  for (const [r, color] of [
    [62, "#e9f5c8"],
    [57, "#76bc51"],
    [49, "#fff2b5"],
    [46, "#b7633b"],
    [41, "#f3b479"],
    [39, "#b7633b"],
    [34, "#fff2c5"],
    [32, "#87c34c"],
    [22, "#d5d48b"],
    [18, "#86bc5a"],
  ] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(135 - r, 73 - r, 390 + 2 * r, 2 * r, r);
    c.fill();
  }
  picture(c, art, "stand", 245, 144, 110, 19);
  picture(c, art, "hall", 328, 224, 234, 92);
  picture(c, art, "stage", 550, 237, 78, 61);
  for (const y of [210, 266]) picture(c, art, "dormBlue", 135, y, 78, 51);
  for (const x of [233, 417]) {
    for (const y of [244, 272, 300]) picture(c, art, "linden", x, y, 19, 26);
  }
  for (const x of [294, 362])
    for (let y = 338; y < 402; y += 17) picture(c, art, y % 2 ? "cherry" : "tree", x, y, 19, 21);
  oval(c, "#fff3c4", 328, 261, 61, 37);
  picture(c, art, "fountain", 328, 280, 70, 60);
  picture(c, art, "arch", 328, 316, 173, 32);
  box(c, "#63ac51", 83, 321, 110, 63);
  c.strokeStyle = "#fff";
  c.lineWidth = 2;
  c.strokeRect(90, 327, 96, 50);
  c.beginPath();
  c.arc(138, 352, 10, 0, tau);
  c.stroke();
  box(c, "#fff", 137, 327, 2, 50);
  for (const x of [500, 550])
    for (const y of [321, 359]) {
      box(c, "#288f7c", x, y, 42, 31);
      c.strokeRect(x + 4, y + 3, 34, 25);
      box(c, "#fff", x + 21, y + 2, 1, 27);
    }
  box(c, "#8b9395", 0, 411, 720, 23);
  for (let i = 0; i < 720; i += 25) box(c, "#fffbe7", i, 422, 16, 2);
  for (let i = 0; i < 7; i++) box(c, "#fffbe7", 315, 412 + 3 * i, 26, 2);
  for (const x of [125, 214, 398, 487]) picture(c, art, x < 300 ? "dormRed" : "dormBlue", x, 504, 86, 66);
  for (const x of [562, 629, 696])
    picture(c, art, x === 562 ? "bakery" : x === 629 ? "florist" : "cafe", x, 516, 65, 63);
  grove(0, 460, 71, 65, 35);
  box(c, "#badf87", 0, 526, 720, 174);
  box(c, "#fff0b8", 325, 570, 290, 16);
  for (const [x, y, h] of [
    [323, 578, 72],
    [610, 516, 60],
    [76, 410, 174],
  ] as const)
    box(c, "#fff0b8", x - 6, y, 14, h);
  box(c, "#fff0b8", 78, 570, 250, 16);
  grove(6, 555, 64, 73, 25);
  grove(426, 536, 55, 46, 12);
  picture(c, art, "torii", 111, 579, 74, 52);
  picture(c, art, "station", 610, 603, 181, 72);
  picture(c, art, "slides", 258, 590, 79, 49);
  picture(c, art, "gazebo", 382, 594, 90, 57);
  box(c, "#ffda9e", 0, 630, 720, 18);
  box(c, "#69c3d2", 0, 651, 720, 49);
  picture(c, art, "bridge", 382, 690, 169, 52);
  box(c, "#b2d971", 501, 623, 219, 77);
  box(c, "#ffefc5", 603, 603, 13, 31);
  for (const [color, inset] of [
    ["#fef8c9", 0],
    ["#b0723e", 3],
    ["#99c354", 8],
  ] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(516 + inset, 634 + inset, 185 - inset * 2, 60 - inset * 2, 30 - inset);
    c.fill();
  }
  picture(c, art, "stand", 605, 643, 117, 29);
  c.font = 'bold 18px "PingFang SC",sans-serif';
  c.textAlign = "center";
  for (const [id, p] of Object.entries(regions)) {
    const here = id === regionOf(place);
    c.fillStyle = here ? "#ac3d20" : "#383223ec";
    c.beginPath();
    c.roundRect(p.x - 62, p.y - 15, 124, 31, 7);
    c.fill();
    c.fillStyle = "#fff9db";
    c.fillText(isHall(id) ? houseName(id) : names[id as Region], p.x, p.y + 6);
    if (here) pin(c, p.x - 59, p.y, 7, "#ec663a");
  }
}

export function regionAt(x: number, y: number) {
  return (Object.keys(regions) as Region[]).find(
    (id) => Math.abs(regions[id].x - x) < 67 && Math.abs(regions[id].y - y) < 20,
  );
}
