export type Point = { x: number; y: number };
export type Facing = "left" | "right" | "up" | "down";
export type Place =
  | "academy_gate"
  | "goddess_plaza"
  | "main_lobby"
  | "training_ground"
  | "dormitory"
  | "shopping_street"
  | "bedroom"
  | "corridor"
  | "classroom"
  | "bakery_shop"
  | "station"
  | "park"
  | "riverbank";
export const names: Record<Place, string> = {
  academy_gate: "学园正门",
  goddess_plaza: "三女神广场",
  main_lobby: "主楼大厅",
  training_ground: "训练场",
  dormitory: "学生宿舍",
  shopping_street: "府中商店街",
  bedroom: "栗东寮寝室",
  corridor: "二楼走廊",
  classroom: "战术教室",
  bakery_shop: "麦穗面包屋",
  station: "府中站前",
  park: "滑梯公园",
  riverbank: "河堤步道",
};
export const places = Object.keys(names) as Place[];
export const stamps: Place[] = [
  "academy_gate",
  "goddess_plaza",
  "main_lobby",
  "training_ground",
  "dormitory",
  "shopping_street",
];
export const indoors = (id: Place) =>
  ["bedroom", "corridor", "classroom", "main_lobby", "bakery_shop"].includes(id);
export const point = (x: number, y: number): Point => ({ x, y });
export const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export const round = (p: Point) => point(Math.round(p.x), Math.round(p.y));
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export type Kind =
  | "tree"
  | "cherry"
  | "linden"
  | "oak"
  | "lamp"
  | "bench"
  | "plant"
  | "hedge"
  | "roses"
  | "sign"
  | "board"
  | "vendor"
  | "table"
  | "fountain"
  | "hall"
  | "arch"
  | "gate"
  | "wall"
  | "stand"
  | "goal"
  | "net"
  | "dormRed"
  | "dormBlue"
  | "bakery"
  | "florist"
  | "cafe"
  | "jukebox"
  | "glass"
  | "shelf"
  | "sofa"
  | "stairs"
  | "flag"
  | "plot"
  | "stage"
  | "bed"
  | "wardrobe"
  | "desk"
  | "chalkboard"
  | "pupil"
  | "window"
  | "door"
  | "counter"
  | "oven"
  | "station"
  | "bus"
  | "slides"
  | "gazebo"
  | "bridge";
export type EventId =
  | "wish"
  | "rest"
  | "guide"
  | "read"
  | "meet"
  | "news"
  | "drink"
  | "music"
  | "practice"
  | "sleep"
  | "flowers"
  | "bread"
  | "garden"
  | "coffee"
  | "outfit"
  | "show"
  | "journal"
  | "lesson"
  | "cook"
  | "outing"
  | "picnic"
  | "long_run"
  | "play";
export interface Prop extends Point {
  kind: Kind;
  width: number;
}
export interface Site extends Point {
  event: EventId;
  label: string;
  radius: number;
  prop?: Prop;
}
export interface Exit extends Point {
  to: Place;
  face: Facing;
  radius: number;
  spawn: Point;
}
export interface Zone {
  id: Place;
  w: number;
  h: number;
  start: Point;
  blocked: Uint8Array;
  props: Prop[];
  sites: Site[];
  exits: Exit[];
  walks: [Point, Point][];
}

function layout(id: Place, w: number, h: number, start: Point) {
  const z: Zone = {
    id,
    w,
    h,
    start,
    blocked: new Uint8Array(w * h),
    props: [],
    sites: [],
    exits: [],
    walks: [],
  };
  function block(x: number, y: number, width = 1, depth = 1) {
    for (let j = Math.max(0, y); j < Math.min(h, y + depth); j++)
      for (let i = Math.max(0, x); i < Math.min(w, x + width); i++) z.blocked[j * w + i] = 1;
  }
  // x/y is the base of the sprite. Its footprint extends towards the back.
  function prop(kind: Kind, x: number, y: number, width = 1, depth = 1) {
    const item: Prop = { kind, x, y, width };
    z.props.push(item);
    if (depth) block(Math.round(x - (width - 1) / 2), y - depth + 1, width, depth);
    return item;
  }
  function site(event: EventId, label: string, p: Prop, radius = 2, x = p.x, y = p.y) {
    z.sites.push({ event, label, radius, prop: p, x, y });
  }
  function exit(to: Place, x: number, y: number, face: Facing, radius = 2) {
    const dx = face === "left" ? 3 : face === "right" ? -3 : 0;
    const dy = face === "up" ? 3 : face === "down" ? -3 : 0;
    z.exits.push({ to, x, y, face, radius, spawn: point(x + dx, y + dy) });
  }
  function walk(x: number, y: number, x2: number, y2: number) {
    z.walks.push([point(x, y), point(x2, y2)]);
  }
  function row(kind: Kind, x: number, y: number, count: number, dx: number, dy = 0, width = 1) {
    for (let i = 0; i < count; i++) prop(kind, x + dx * i, y + dy * i, width);
  }
  function border() {
    block(0, 0, w, 4);
    block(0, h - 4, w, 4);
    block(0, 0, 4, h);
    block(w - 4, 0, 4, h);
    const canopy: Kind[] = ["linden", "oak", "tree", "oak", "cherry", "tree", "linden"];
    for (let i = -2; i < w + 4; i += 4) {
      if (Math.abs(i - w / 2) < 6 && id !== "shopping_street") continue;
      prop(canopy[(i + 2) % 7]!, i, 3, 1, 0);
      prop(canopy[(i + 4) % 7]!, i, h + 1, 1, 0);
    }
    for (let i = 4; i < h; i += 4) {
      if (!z.exits.some((e) => e.face === "left" && Math.abs(i - e.y) < 9)) prop(canopy[i % 7]!, 1, i, 1, 0);
      if (!z.exits.some((e) => e.face === "right" && Math.abs(i - e.y) < 9))
        prop(canopy[(i + 1) % 7]!, w - 2, i, 1, 0);
    }
  }
  return { z, block, prop, row, site, walk, exit, border };
}

function plaza() {
  const { z, prop, site, row, exit, block, border, walk } = layout("goddess_plaza", 80, 64, point(40, 40));
  border();
  block(0, 0, 80, 22);
  prop("hall", 40, 21, 39, 0);
  exit("main_lobby", 40, 22, "up", 1.5);
  exit("training_ground", 68, 22, "up", 2);
  exit("academy_gate", 40, 59, "down", 3);
  prop("arch", 40, 55, 19, 0);
  for (const side of [-1, 1]) {
    const x = (dx: number) => 40 + side * dx;
    for (const offset of [6, 17, 25]) prop("plant", x(offset), 22);
    row("roses", x(8), 23, 3, 3 * side, 0, 3);
    prop("tree", x(16), 29);
    prop("cherry", x(11), 28);
    prop("linden", x(20), 27);
    prop("lamp", x(7), 28);
    site("rest", "坐在长椅上", prop("bench", x(9), 30, 3));
    row("hedge", x(12), 30, 3, 3 * side, 0, 3);
    row("roses", x(12), 31, 3, 3 * side, 0, 3);
    prop("lamp", x(7), 37);
    site("rest", "坐在长椅上", prop("bench", x(9), 38, 3));
    row("roses", x(12), 38, 3, 3 * side, 0, 3);
    prop("oak", x(15), 40);
    prop("cherry", x(13), 47);
    prop("tree", x(17), 49);
    row("hedge", x(7), 41, 3, 3 * side, 0, 3);
    row("roses", x(7), 42, 3, 3 * side, 0, 3);
    prop("lamp", x(5), 45);
    row("linden", x(13), 53, 2, 0, 5);
    row("oak", x(23), 34, 5, 0, 6);
    row("tree", x(34), 27, 5, 0, 7);
    row("lamp", x(26), 28, 4, 0, 9);
    row("plant", x(20), 32, 3, 0, 8);
    // The blue colonnade bends inwards and terminates at the avenue.
    prop("arch", x(18), 49, 19, 0);
    for (const [dx, y] of [
      [3, 55],
      [9, 55],
      [9, 49],
      [15, 49],
      [21, 49],
      [27, 49],
      [21, 42],
      [21, 36],
      [21, 30],
    ] as const) {
      if (y >= 49) block(x(dx), y);
      else prop("plant", x(dx), y);
    }
  }
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 19) block(40 + x, 32 + y);
  site("wish", "向三女神许愿", prop("fountain", 40, 32, 9, 0), 5.55);
  site("guide", "学园导览", prop("sign", 46, 44));
  site("guide", "训练场路标", prop("sign", 65, 27));
  site("show", "露天舞台", prop("stage", 69, 39, 9, 5), 2.6);
  prop("board", 13, 29, 3);
  row("cherry", 11, 37, 3, 0, 7);
  row("bench", 15, 38, 3, 0, 7, 3);
  walk(34, 36, 31, 33);
  walk(46, 34, 50, 33);
  walk(43, 40, 43, 44);
  walk(35, 27, 38, 24);
  walk(55, 33, 65, 26);
  return z;
}

function avenue() {
  const { z, prop, row, site, exit, block, border, walk } = layout("academy_gate", 64, 96, point(32, 72));
  exit("goddess_plaza", 32, 4, "up", 3);
  exit("dormitory", 32, 91, "down", 3);
  exit("shopping_street", 59, 84, "right", 2.5);
  exit("park", 4, 84, "left", 2.5);
  border();
  for (const side of [-1, 1]) {
    const x = (dx: number) => 32 + side * dx;
    for (let y = 10; y < 76; y += 7) {
      prop(y % 3 ? "tree" : "cherry", x(7), y);
      prop("linden", x(11), y + 1);
      if (y % 2 === 0) prop("lamp", x(5), y + 3);
      else site("rest", "林荫长椅", prop("bench", x(8), y + 3, 3));
      if (y < 73) prop("roses", x(7), y + 1, 3);
    }
    for (let i = 0; i < 7; i++) prop("wall", x(7 + i * 4), 76, 4, 0);
    prop("gate", x(5), 76, 2);
    block(side < 0 ? 0 : 38, 76, 26);
    row("oak", x(17), 72, 3, 4 * side);
    row("tree", x(10), 94, 5, 4 * side);
    row("lamp", x(16), 79, 2, 8 * side);
    prop("plant", x(5), 78);
  }
  prop("goal", 12, 24, 5);
  prop("goal", 12, 55, 5);
  for (const y of [29, 50]) for (const x of [48, 56]) prop("net", x, y, 7);
  row("flag", 18, 61, 3, -5);
  row("flag", 46, 61, 3, 5);
  site("guide", "校门导览板", prop("board", 24, 78, 3));
  site("guide", "商店街路标", prop("sign", 45, 81));
  walk(30, 73, 34, 60);
  walk(35, 81, 50, 83);
  walk(29, 19, 33, 43);
  walk(16, 33, 12, 45);
  walk(49, 54, 55, 56);
  return z;
}

function lobby() {
  const { z, prop, site, row, exit, block, walk } = layout("main_lobby", 64, 48, point(32, 31));
  block(0, 0, 64, 15);
  block(0, 39, 64, 9);
  block(0, 0, 11, 48);
  block(54, 0, 10, 48);
  prop("glass", 32, 14, 43, 0);
  for (const side of [-1, 1]) {
    prop("stairs", 32 + side * 10, 19, 5, 5);
    prop("plant", 32 + side * 7, 19);
    prop("plant", 32 + side * 18, 36);
    row("plant", 32 + side * 13, 34, 2, side * 2);
  }
  site("meet", "H0 · 中央迎宾处", prop("flag", 32, 31, 1, 0));
  site("read", "H1 · 图书馆桌座", prop("table", 19, 28, 3, 2), 2.5);
  prop("shelf", 13, 28, 4, 3);
  prop("shelf", 13, 32, 4, 3);
  site("guide", "H2 · 校内导览板", prop("board", 16, 20, 3), 2.4);
  site("rest", "H3 · 窗边软凳", prop("sofa", 28, 17, 3));
  site("news", "H4 · 公告栏", prop("board", 36, 17, 3));
  site("music", "H5 · 点唱机", prop("jukebox", 45, 26, 2));
  site("drink", "H5 · 自动贩卖机", prop("vendor", 49, 26, 2));
  prop("bench", 47, 30, 3);
  exit("goddess_plaza", 32, 38, "down", 2);
  exit("corridor", 22, 20, "up", 1.4);
  walk(27, 23, 21, 26);
  walk(37, 26, 42, 28);
  walk(35, 19, 30, 20);
  walk(27, 32, 35, 35);
  walk(18, 23, 18, 31);
  return z;
}

export const checkpoints = [
  point(130, 61),
  point(130, 22),
  point(80, 15),
  point(30, 22),
  point(30, 61),
  point(80, 68),
];

// Sample the lane in running order, starting on the checkered line.
export function lane(radius = 26.5) {
  const loop: Point[] = [];
  const y = 41.5;
  for (const d of [1, -1]) {
    for (let i = 0; i < 34; i += 2) loop.push(point(80 + i * d, y + d * radius));
    for (let i = 0; i < 42; i++) {
      const angle = (Math.PI * i) / 42;
      loop.push(point(80 + d * (34 + radius * Math.sin(angle)), y + d * radius * Math.cos(angle)));
    }
    for (let i = 34; i > 0; i -= 2) loop.push(point(80 + i * d, y - d * radius));
  }
  return loop;
}

export const tour: (Point & { place: Place; label: string })[] = [
  { place: "dormitory", x: 48, y: 28, label: "栗东寮与美浦寮" },
  { place: "academy_gate", x: 32, y: 76, label: "学园正门" },
  { place: "academy_gate", x: 32, y: 40, label: "林荫大道" },
  { place: "goddess_plaza", x: 40, y: 55, label: "蓝顶拱廊" },
  { place: "goddess_plaza", x: 40, y: 38, label: "三女神喷泉" },
  { place: "goddess_plaza", x: 40, y: 23, label: "钟楼主楼入口" },
  { place: "main_lobby", x: 32, y: 31, label: "大厅迎宾处" },
];

function track() {
  const { z, prop, site, row, exit, border, walk, block } = layout("training_ground", 160, 96, point(80, 76));
  border();
  exit("goddess_plaza", 80, 91, "down", 3);
  for (let x = 23; x <= 137; x++)
    for (let y = 19; y <= 64; y++) {
      const radius = Math.hypot(x - clamp(x, 46, 114), y - 41.5);
      if (Math.abs(x - 80) >= 4 && Math.abs(y - 41.5) >= 4 && Math.abs(radius - 22) < 0.72) block(x, y);
    }
  for (const side of [-1, 1]) {
    const x = (dx: number) => 80 + side * dx;
    prop("stand", x(19), 85, 29, 7);
    row("lamp", x(6), 76, 6, side * 7);
    row("linden", x(45), 85, 7, 4 * side);
    row("tree", x(7), 9, 16, 4 * side);
    row("flag", x(7), 35, 4, side * 10);
    row("bench", x(10), 52, 4, side * 11, 0, 3);
  }
  site("practice", "计时训练", prop("flag", 80, 72), 2.6);
  site("drink", "自动贩卖机", prop("vendor", 86, 87, 2));
  site("rest", "看台休息区", prop("bench", 74, 87, 3));
  walk(79, 68, 113, 68);
  walk(89, 74, 81, 76);
  walk(60, 15, 116, 15);
  walk(52, 54, 72, 54);
  walk(75, 74, 64, 76);
  return z;
}

function dorms() {
  const { z, prop, site, row, exit, border, walk } = layout("dormitory", 96, 64, point(48, 31));
  border();
  exit("academy_gate", 48, 4, "up", 3);
  for (const side of [-1, 1]) {
    const x = (dx: number) => 48 + side * dx;
    for (const dx of [13, 34]) {
      for (const y of [24, 56]) {
        const building = prop(side < 0 ? "dormRed" : "dormBlue", x(dx), y, 17, 12);
        if (y === 24 && x(dx) === 35) exit("bedroom", 35, 25, "up", 1.5);
        else if (y === 24)
          site(
            side < 0 ? "sleep" : "outfit",
            side < 0 ? "栗东寮 · 休息过夜" : "美浦寮 · 更衣室",
            building,
            2.5,
          );
        else site("sleep", "宿舍 · 休息过夜", building, 2.5);
        prop("lamp", x(dx + 4), y + 1);
        prop("plant", x(dx - 4), y + 1);
        row("roses", x(dx + 6), y + 1, 1, 0, 0, 3);
        if (y === 24) prop("cherry", x(dx - 7), y + 3);
      }
    }
    row("tree", x(5), 9, 3, 0, 5);
    row("lamp", x(4), 38, 3, 0, 7);
    row("bench", x(12), 32, 3, side * 8, 0, 3);
    for (let i = 0; i < 3; i++) site("garden", "宿舍菜圃", prop("plot", x(6 + 3 * i), 35, 3, 2), 2.3);
  }
  site("guide", "宿舍导览", prop("sign", 44, 26));
  walk(41, 27, 35, 26);
  walk(52, 31, 49, 21);
  walk(55, 28, 66, 29);
  walk(47, 43, 41, 58);
  walk(36, 31, 28, 28);
  return z;
}

function shops() {
  const { z, prop, site, row, exit, border, walk } = layout("shopping_street", 96, 48, point(37, 26));
  exit("academy_gate", 4, 26, "left", 3);
  exit("bakery_shop", 17, 21, "up", 1.5);
  exit("station", 47, 43, "down", 2);
  border();
  for (const x of [17, 32, 47, 62, 77]) {
    const item = x === 17 || x === 62 ? "bakery" : x === 32 || x === 77 ? "florist" : "cafe";
    if (x === 17) prop("bakery", 17, 20, 13, 11);
    else
      site(
        item === "bakery" ? "bread" : item === "florist" ? "flowers" : "coffee",
        item === "bakery" ? "麦穗面包屋" : item === "florist" ? "晴见花铺" : "咖啡小站",
        prop(item, x, 20, 13, 11),
        2.5,
      );
    prop("lamp", x - 6, 22);
    prop("plant", x + 5, 21);
    prop("tree", x - 5, 39);
    prop("linden", x - 7, 19);
    prop("table", x + 1, 33, 3, 2);
    row("roses", x, 37, 3, 3, 0, 3);
    site("rest", "街边长椅", prop("bench", x + 5, 33, 3));
  }
  site("guide", "街道导览", prop("sign", 10, 30));
  site("drink", "自动贩卖机", prop("vendor", 87, 24, 2));
  walk(14, 27, 25, 24);
  walk(30, 31, 37, 23);
  walk(58, 27, 75, 26);
  walk(46, 24, 48, 30);
  return z;
}

// Interior layouts are gameplay interpretations. All share the same window and wall baseline.
function room(id: Place, w: number, h: number, start: Point) {
  const kit = layout(id, w, h, start);
  kit.block(0, 0, w, 12);
  kit.block(0, h - 5, w, 5);
  kit.block(0, 0, 5, h);
  kit.block(w - 5, 0, 5, h);
  return kit;
}

function bedroom() {
  const { z, prop, site, exit } = room("bedroom", 34, 32, point(17, 21));
  exit("dormitory", 17, 26, "down", 1.5);
  prop("window", 12, 11, 4, 0);
  prop("window", 22, 11, 4, 0);
  prop("plant", 6, 13);
  prop("plant", 27, 14);
  site("sleep", "床铺 · 睡到早晨", prop("bed", 9, 18, 4, 6), 2.8);
  site("outfit", "衣柜 · 更衣", prop("wardrobe", 25, 14, 3, 2));
  site("journal", "书桌 · 今日安排", prop("desk", 17, 14, 4, 2), 2.6);
  prop("shelf", 7, 25, 4, 2);
  prop("sofa", 25, 20, 3);
  prop("table", 25, 24, 3, 2);
  prop("plant", 27, 25);
  return z;
}

function corridor() {
  const { z, prop, exit, site } = room("corridor", 44, 27, point(22, 17));
  z.walks.push([point(12, 17), point(34, 16)]);
  exit("main_lobby", 10, 21, "down", 1.5);
  exit("classroom", 31, 12, "up", 1);
  prop("door", 31, 11, 3, 0);
  for (const x of [9, 15, 21, 26, 36]) prop("window", x, 11, 4, 0);
  site("rest", "走廊长椅", prop("bench", 14, 13, 3));
  site("news", "周计划", prop("board", 23, 13, 3));
  for (const x of [6, 17, 28, 34, 37]) prop("plant", x, 13);
  return z;
}

function classroom() {
  const { z, prop, exit, site } = room("classroom", 38, 36, point(19, 24));
  z.walks.push([point(12, 20), point(12, 28)], [point(25, 14), point(25, 24)]);
  exit("corridor", 19, 30, "down", 1.5);
  for (const x of [9, 28]) prop("window", x, 11, 4, 0);
  site("lesson", "黑板 · 参加上午课", prop("chalkboard", 19, 11, 7, 0), 3);
  prop("shelf", 6, 14, 4, 2);
  prop("plant", 31, 14);
  prop("plant", 6, 28);
  prop("plant", 31, 28);
  for (const y of [17, 22, 27])
    for (const x of [10, 15, 23, 28]) site("lesson", "课桌 · 听课", prop("pupil", x, y, 2, 2));
  return z;
}

function bakeryShop() {
  const { z, prop, site, exit } = room("bakery_shop", 36, 33, point(18, 21));
  z.walks.push([point(13, 19), point(21, 20)]);
  exit("shopping_street", 18, 27, "down", 1.5);
  for (const x of [9, 15, 28]) prop("window", x, 11, 4, 0);
  site("bread", "面包柜台", prop("counter", 11, 17, 6, 3), 3);
  site("cook", "烤箱 · 做训练便当", prop("oven", 23, 15, 5, 3), 3.2);
  prop("shelf", 6, 15, 3, 2);
  prop("plant", 29, 14);
  prop("plant", 6, 26);
  for (const x of [10, 26]) {
    site("rest", "窗边茶座", prop("table", x, 23, 3, 2), 2.5);
    prop("sofa", x, 26, 3);
  }
  return z;
}

function station() {
  const { z, prop, site, exit, block, border, row } = layout("station", 72, 52, point(36, 25));
  z.walks.push([point(24, 23), point(35, 21)], [point(40, 35), point(59, 37)]);
  exit("shopping_street", 67, 31, "right", 2.5);
  exit("park", 4, 31, "left", 2.5);
  border();
  block(0, 0, 72, 20);
  prop("station", 36, 19, 31, 0);
  site("outing", "站前集合 · 周末散步", prop("board", 39, 23, 3), 2.6);
  prop("bus", 51, 32, 12, 4);
  site("drink", "站前贩卖机", prop("vendor", 27, 21, 2));
  site("guide", "公园路标", prop("sign", 14, 26));
  for (const x of [13, 21, 48, 56]) {
    prop("lamp", x, 25);
    row("roses", x, 39, 2, 3, 0, 3);
    prop("linden", x, 43);
    prop("tree", x, 21);
  }
  for (const x of [26, 44]) site("rest", "车站长椅", prop("bench", x, 37, 3));
  return z;
}

function park() {
  const { z, prop, site, exit, block, border, row } = layout("park", 68, 56, point(34, 31));
  z.walks.push([point(22, 28), point(13, 32)], [point(44, 29), point(56, 31)]);
  exit("station", 63, 29, "right", 2);
  exit("academy_gate", 4, 29, "left", 2);
  exit("riverbank", 34, 51, "down", 2);
  border();
  block(0, 0, 68, 12);
  site("play", "双滑梯 · 找回童心", prop("slides", 23, 24, 11, 6), 3);
  site("picnic", "花亭 · 野餐", prop("gazebo", 45, 23, 10, 5), 3);
  for (const x of [9, 16, 34, 52, 59]) {
    prop("cherry", x, 14);
    prop("lamp", x, 26);
    if (x !== 34) {
      prop("oak", x, 40);
      prop("tree", x + 3, 45);
      row("roses", x, 35, 2, 3, 0, 3);
    }
  }
  for (const x of [27, 41]) site("rest", "公园长椅", prop("bench", x, 35, 3));
  site("guide", "河堤方向", prop("sign", 38, 38));
  return z;
}

export const riverCourse = [point(13, 20), point(94, 20), point(54, 20)];
function riverbank() {
  const { z, prop, site, exit, block, row } = layout("riverbank", 108, 50, point(54, 19));
  z.walks.push([point(31, 22), point(88, 22)]);
  exit("park", 54, 4, "up", 2);
  block(0, 0, 108, 4);
  block(0, 30, 108, 20);
  for (const x of [0, 105]) block(x, 0, 3, 50);
  for (const x of [4, 12, 20, 28, 36, 44, 64, 72, 80, 88, 96, 104]) {
    prop(x % 3 ? "tree" : "cherry", x, 8);
    prop("lamp", x, 15);
    prop("hedge", x, 26, 3);
  }
  row("oak", 2, 4, 8, 6);
  row("linden", 64, 4, 8, 6);
  for (const x of [13, 94]) prop("flag", x, 18);
  site("long_run", "河堤折返跑", prop("flag", 52, 17), 2.6);
  for (const x of [42, 66]) site("rest", "临水长椅", prop("bench", x, 25, 3));
  prop("bridge", 63, 45, 25, 0);
  return z;
}

export const world: Record<Place, Zone> = {
  academy_gate: avenue(),
  goddess_plaza: plaza(),
  main_lobby: lobby(),
  training_ground: track(),
  dormitory: dorms(),
  shopping_street: shops(),
  bedroom: bedroom(),
  corridor: corridor(),
  classroom: classroom(),
  bakery_shop: bakeryShop(),
  station: station(),
  park: park(),
  riverbank: riverbank(),
};
