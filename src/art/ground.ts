import { isHall, isRoom, houseOf, roomNumber, type Room } from "../game/dorms";
import { indoors, type Zone } from "../game/world";

export const X = 24,
  Y = 14;
export const tau = Math.PI * 2;
export type Brush = CanvasRenderingContext2D;
export function paper(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d")!;
}
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function box(c: Brush, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
export function oval(c: Brush, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fill();
}

function meadow() {
  const c = paper(384, 280),
    rnd = random(42);
  box(c, "#94d35c", 0, 0, 384, 280);
  for (let i = 0; i < 450; i++) {
    const x = rnd() * 384,
      y = rnd() * 280;
    for (let j = 0; j < 5; j++)
      box(c, i % 2 ? "#a7dd632f" : "#65b85e30", x + rnd() * 15, y + rnd() * 9, 9 + rnd() * 15, 3 + rnd() * 5);
  }
  for (let i = 0; i < 1650; i++) {
    const x = rnd() * 384,
      y = rnd() * 280;
    box(c, ["#6ab454", "#b4e769", "#c9ea6d", "#7dc357"][i % 4]!, x, y, 1 + rnd() * 3, 1);
    if (i % 4 === 0) {
      box(c, "#61ae50", x - 1, y - 1, 1, 2);
      box(c, "#62b44f", x + 2, y - 2, 1, 2);
      box(c, "#ddf779", x + 1, y - 1, 1, 2);
    }
    if (i % 28 === 0) {
      box(c, "#539645", x, y, 2, 3);
      box(c, i % 56 ? "#fff9cd" : "#fff482", x - 1, y - 2, 4, 2);
      box(c, "#fffdec", x, y - 3, 2, 4);
      box(c, "#f9ab43", x, y - 2, 2, 2);
    }
  }
  return c.canvas;
}

function pavers(brick = false, marble = false) {
  const size = marble ? 2 : 1;
  const w = (brick ? 14 : 24) * size,
    h = (brick ? 7 : 14) * size;
  const c = paper(16 * w, 20 * h),
    rnd = random(832);
  const colors = brick
    ? ["#df9676", "#dc8063", "#eb9e77", "#ea886a", "#d88261"]
    : marble
      ? ["#fff6e4", "#ede9e7", "#f8eedf", "#fdf4e6", "#ece7e3"]
      : ["#f7dfa9", "#f3daa4", "#f6dfb3", "#ffe8b9", "#f9e1af", "#fae5b9"];
  box(c, brick ? "#b96850" : marble ? "#d6c7bc" : "#dfbd8b", 0, 0, c.canvas.width, c.canvas.height);
  for (let r = 0; r < 20; r++)
    for (let i = -1; i < 16; i++) {
      const x = i * w + (marble ? 0 : ((r % 2) * w) / 2),
        y = r * h;
      box(c, colors[Math.floor(rnd() * colors.length)]!, x, y, w - 1, h - 1);
      box(c, "#fffce27d", x + 1, y, w - 3, 1);
      box(c, "#fffbe551", x, y, 1, h - 2);
      for (let j = 0; j < 5; j++)
        box(
          c,
          j % 2 ? "#af744d20" : "#ffffff45",
          x + 1 + rnd() * (w - 5),
          y + rnd() * (h - 2),
          1 + rnd() * 2,
          1,
        );
      if (rnd() < 0.24) box(c, "#ae79442c", x, y + h - 2, 2, 1);
    }
  return c.canvas;
}

function ellipseRing(c: Brush, x: number, y: number, r: number, width: number, color: string) {
  c.save();
  c.translate(x * X, y * Y);
  c.scale(X, Y);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.stroke();
  c.restore();
}

// Paint all static geometry once per entry. Projection keeps north at the top.
export function floor(z: Zone) {
  const c = paper(z.w * X, z.h * Y),
    rnd = random(912);
  if (isRoom(z.id) || isHall(z.id)) {
    woodRoom(c, z);
    return c.canvas;
  }
  const grass = c.createPattern(meadow(), "repeat")!;
  const tiles = c.createPattern(pavers(), "repeat")!;
  const brick = c.createPattern(pavers(true), "repeat")!;
  const rect = (style: string | CanvasPattern, x: number, y: number, w: number, h: number) => {
    c.fillStyle = style;
    c.fillRect(x * X, y * Y, w * X, h * Y);
  };
  rect(grass, 0, 0, z.w, z.h);
  const path = (x: number, y: number, w: number, h: number, fill = tiles) => {
    rect("#5e9b51", x - 0.36, y - 0.28, w + 0.72, h + 0.78);
    rect("#c59469", x - 0.28, y - 0.3, w + 0.56, h + 0.62);
    rect("#fff2c6", x - 0.23, y - 0.24, w + 0.46, h + 0.48);
    rect("#e1af72", x - 0.06, y - 0.08, w + 0.12, h + 0.16);
    rect(fill, x, y, w, h);
  };
  const roundel = (x: number, y: number, r: number) => {
    oval(c, "#629951", x * X, (y + 0.3) * Y, (r + 0.45) * X, (r + 0.38) * Y);
    oval(c, "#dca474", x * X, y * Y, (r + 0.4) * X, (r + 0.4) * Y);
    c.fillStyle = tiles;
    c.beginPath();
    c.ellipse(x * X, y * Y, r * X, r * Y, 0, 0, tau);
    c.fill();
    ellipseRing(c, x, y, r, 0.53, "#ffefbb");
    ellipseRing(c, x, y, r - 0.3, 0.15, "#dca675");
  };
  const pitch = (x: number, y: number, w: number, h: number, tennis = false) => {
    c.save();
    c.scale(X, Y);
    c.fillStyle = tennis ? "#d98d62" : "#619b4a";
    c.fillRect(x - 1, y - 1, w + 2, h + 2);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = tennis ? "#409e91" : i % 2 ? "#75bf60" : "#6fb45d";
      c.fillRect(x, y + (h * i) / 8, w, h / 8);
    }
    c.strokeStyle = "#fffad6";
    c.lineWidth = 0.13;
    c.strokeRect(x, y, w, h);
    if (tennis) {
      c.strokeRect(x + 1, y, w - 2, h);
      c.strokeRect(x + 1, y + 4, w - 2, h - 8);
      c.strokeRect(x + w / 2, y + 4, 0.05, h - 8);
    } else {
      c.beginPath();
      c.arc(x + w / 2, y + h / 2, 2.6, 0, tau);
      c.stroke();
      for (const a of [y, y + h - 5]) c.strokeRect(x + 2, a, w - 4, 5);
    }
    c.strokeRect(x, y + h / 2, w, 0.05);
    c.restore();
  };

  switch (z.id) {
    case "goddess_plaza": {
      path(23, 19, 34, 5);
      path(36, 21, 8, 44);
      path(5, 32, 70, 3);
      path(66, 18, 4, 18);
      path(9, 47, 23, 4);
      path(48, 47, 23, 4);
      path(11, 18, 3, 36);
      path(65, 37, 4, 16);
      roundel(40, 32, 7.35);
      rect(tiles, 36, 20, 8, 7);
      rect(tiles, 36, 37, 8, 26);
      rect(tiles, 28, 32, 24, 3);
      for (const r of [5.45, 5.65, 6.65]) ellipseRing(c, 40, 32, r, 0.13, "#dda36a");
      for (let i = 0; i < 32; i++) {
        const x = 40 + Math.cos((i * tau) / 32) * 6.15,
          y = 32 + Math.sin((i * tau) / 32) * 6.15;
        c.save();
        c.translate(x * X, y * Y);
        c.scale(1, 0.6);
        c.rotate(Math.PI / 4);
        const size = i % 4 ? 3 : 6;
        box(c, "#d49461", -size, -size, size * 2, size * 2);
        box(c, i % 4 ? "#fff3c2" : "#fff6cd", 1 - size, 1 - size, size * 2 - 2, size * 2 - 2);
        c.restore();
      }
      for (const dx of [-1, 1]) {
        path(40 + dx * 9 - 1.6, 29, 3.2, 10);
        rect(tiles, 40 + dx * 9 - 2, 32, 4, 3);
      }
      break;
    }
    case "academy_gate":
      pitch(5, 23, 14, 33);
      for (const x of [45, 53]) for (const y of [21, 42]) pitch(x, y, 6, 16, true);
      path(28, 0, 8, 80);
      path(4, 62, 56, 3);
      rect(tiles, 28, 58, 8, 11);
      path(0, 77, 64, 5, brick);
      path(0, 87, 64, 4);
      rect("#82838a", 0, 81, 64, 7);
      for (let i = 0; i < 64; i += 3) if (i < 28 || i > 35) rect("#fff9d3", i, 84.5, 1.5, 0.18);
      for (let j = 0; j < 9; j++) rect("#fff9db", 29, 81.2 + j * 0.78, 6, 0.42);
      path(29, 88, 6, 8);
      break;
    case "dormitory":
      path(45, 0, 6, 62);
      path(3, 25, 90, 6);
      path(3, 57, 90, 5);
      rect(tiles, 45, 20, 6, 42);
      for (const i of [14, 35, 61, 82]) for (const y of [23, 55]) rect(tiles, i - 2, y, 4, 5);
      break;
    case "shopping_street":
      rect(brick, 0, 12, 96, 26);
      path(0, 23, 96, 7);
      for (let i = 0; i < 96; i += 3) rect("#fbce86", i, 26.4, 1.5, 0.2);
      path(6, 40, 84, 3);
      path(44, 29, 6, 19);
      rect(tiles, 44, 23, 6, 7);
      break;
    case "station":
      rect(tiles, 0, 12, z.w, 35);
      path(33, 34, 6, 18);
      rect(brick, 20, 19, 32, 6);
      rect("#797785", 0, 27, z.w, 8);
      for (let i = 0; i < 72; i += 3) rect("#ffde94", i, 31, 1.5, 0.2);
      for (let j = 0; j < 10; j++) rect("#fcf6df", 32, 27.15 + j * 0.8, 6, 0.42);
      for (const y of [26, 35]) rect("#ffcf64", 0, y, z.w, 0.6);
      break;
    case "park":
      path(31, 12, 6, 20);
      path(0, 27, 68, 5);
      path(31, 30, 6, 26);
      roundel(34, 29, 7);
      roundel(23, 22, 7);
      roundel(45, 22, 7);
      rect(tiles, 17, 24, 33, 7);
      break;
    case "riverbank":
      path(51, 0, 6, 20);
      path(0, 17, 108, 6);
      for (let i = 0; i < 108; i += 4) rect("#fff9d9", i, 20, 1.5, 0.22);
      for (const x of [13, 54, 94]) rect("#fffcdd", x, 17, 0.26, 6);
      for (let i = 0; i < 7; i++)
        rect(
          ["#8ace54", "#7fc75c", "#7fbb52", "#60aa52", "#93b36d", "#bfa678", "#f7d699"][i]!,
          0,
          24 + i,
          108,
          1,
        );
      for (let i = 0; i < 20; i++)
        rect(
          ["#b7f3dd", "#83d9d6", "#61c7cc", "#4db8cd", "#4da8c1", "#419abb"][Math.min(i, 5)]!,
          0,
          31 + i,
          108,
          1,
        );
      for (let i = 0; i < 1800; i++)
        box(
          c,
          i % 3 ? "#92f6ff6a" : "#1677a755",
          rnd() * z.w * X,
          (31 + rnd() * 19) * Y,
          2 + rnd() * 28,
          1 + rnd() * 2,
        );
      for (let x = 0; x < z.w * X; x += 48) {
        box(c, "#597a71", x, 28 * Y - 17, 4, 24);
        box(c, "#fff5cc", x, 28 * Y - 17, 2, 24);
        for (const dy of [0, 10]) {
          box(c, "#618484", x, 28 * Y - 16 + dy, 48, 4);
          box(c, "#fff8df", x, 28 * Y - 16 + dy, 48, 2);
        }
      }
      break;
    case "shrine":
      rect(brick, 20, 15, 27, 17);
      path(30, 25, 6, 31);
      path(18, 31, 30, 3);
      for (let i = 0; i < 4; i++) {
        rect("#9e7966", 24 - i, 22 + i, 18 + i * 2, 1);
        rect("#f6d1a0", 24 - i, 22 + i, 18 + i * 2, 0.67);
      }
      break;
    case "racecourse":
    case "training_ground": {
      const tokyo = z.id === "racecourse";
      if (!tokyo) path(77, 0, 6, 19);
      else for (let y = 0; y < 74; y += 6) rect("#23684e32", 0, y, 160, 3);
      path(77, 70, 6, 27);
      path(32, 74, 96, 4);
      rect(tiles, 77, 72, 6, 12);
      c.save();
      c.scale(X, Y);
      function track(r: number, color: string, width: number) {
        c.beginPath();
        c.arc(46, 41.5, r, Math.PI / 2, (3 * Math.PI) / 2);
        c.arc(114, 41.5, r, -Math.PI / 2, Math.PI / 2);
        c.closePath();
        c.lineWidth = width;
        c.strokeStyle = color;
        c.stroke();
      }
      track(26.5, "#7cb756", 11);
      track(26.5, "#ffebbd", 7.5);
      track(26.5, tokyo ? "#429659" : "#c86b42", 7);
      for (let i = 0; i <= 5; i++) track(23 + i * 1.4, "#ffe1aa", 0.12);
      track(17.5, tokyo ? "#f7f5ce" : "#e0ba72", 1.4);
      track(18.5, "#85b848", 0.5);
      c.restore();
      // Short training loops and a white inside rail, interrupted at the field entrances.
      c.save();
      c.scale(X, Y);
      if (!tokyo)
        for (const x of [43, 68, 93, 118]) {
          c.beginPath();
          c.roundRect(x - 10, 36, 20, 11, 5.5);
          c.strokeStyle = "#e4c27c";
          c.lineWidth = 0.8;
          c.stroke();
        }
      c.restore();
      for (const x of [46, 114])
        for (const side of [-1, 1]) {
          const dir = x < 80 ? -1 : 1;
          const rail = Array.from({ length: 32 }, (_, i) => {
            const a = (i - 15) * 0.087;
            return {
              x: (x + dir * (i < 15 ? (i - 15) * 2 : 22 * Math.sin(a))) * X,
              y: (41.5 + side * (i < 15 ? 22 : 22 * Math.cos(a))) * Y,
            };
          });
          for (const [i, p] of rail.entries()) {
            if (i % 2 === 0) {
              box(c, "#3c8b7b", p.x - 2, p.y - 11, 4, 12);
              box(c, "#fffde3", p.x - 2, p.y - 11, 2, 10);
            }
          }
          for (const dy of [5, 13]) {
            for (const shade of [1, 0]) {
              c.beginPath();
              c.lineWidth = shade ? 4 : 2;
              c.strokeStyle = shade ? "#50998a" : "#fffefa";
              for (const p of rail) c.lineTo(p.x, p.y - dy + shade);
              c.stroke();
            }
          }
        }
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 2; j++)
          rect((i + j) % 2 ? "#fff6d8" : "#794836", 79.56 + j * 0.44, 64.5 + i * 0.7, 0.44, 0.7);
      for (let i = 0; i < 5; i++) {
        c.font = "bold 14px monospace";
        c.fillStyle = "#ffedcb";
        c.fillText(String(i + 1), 78.7 * X, (65.55 + i * 1.4) * Y);
      }
      break;
    }
    case "gym":
    case "infirmary":
    case "library":
    case "clubroom":
    case "cafeteria":
    case "office":
    case "council":
    case "pool":
    case "bakery_shop":
    case "corridor":
    case "classroom":
      woodRoom(c, z);
      if (z.id === "pool") {
        rect("#1d668b", 9.2, 14.9, 34.6, 13.2);
        rect("#b9f7fa", 9.3, 15.1, 34.4, 12.7);
        rect("#2aabc7", 9.5, 15.5, 34, 12);
        for (let j = 0; j < 4; j++) {
          const y = 15.5 + j * 3;
          rect(j % 2 ? "#32add2" : "#3bc2d3", 9.5, y, 34, 3);
          rect("#286992", 10.4, y + 1.44, 32, 0.23);
          for (const x of [10.4, 42.18]) rect("#286992", x, y + 0.71, 0.23, 1.65);
          for (let i = 0; i < 54; i++)
            rect(i % 2 ? "#fffdd3" : j % 2 ? "#fd6556" : "#ffbc44", 9.5 + i * 0.63, y, 0.6, 0.25);
        }
        for (let i = 0; i < 360; i++)
          rect("#e2fcfc85", 9.6 + rnd() * 33, 15.5 + rnd() * 11.9, 0.1 + rnd() * 0.7, 0.1);
      }
      if (z.id === "gym") {
        for (let i = 0; i < 4; i++) {
          rect(i % 2 ? "#399589" : "#4eaa9a", 6, 21 + i * 1.75, 39, 1.8);
          rect("#fffbd4", 6, 21 + i * 1.75, 39, 0.12);
          rect("#faeead", 15, 21 + i * 1.75, 0.16, 1.75);
        }
        rect("#fffbd4", 6, 28, 39, 0.12);
      }
      break;
    case "main_lobby": {
      rect("#443248", 0, 0, 64, 48);
      rect(c.createPattern(pavers(false, true), "repeat")!, 10, 10, 44, 30);
      for (const x of [10, 53.5]) {
        rect("#8f5841", x, 14, 1, 26);
        rect("#f2c585", x + 0.15, 14, 0.7, 26);
        rect("#ffefc9", x + 0.4, 14, 0.2, 26);
      }
      for (const x of [10, 35]) {
        rect("#5c3d3d", x, 39, 19, 2);
        rect("#b3714e", x, 39, 19, 0.44);
        rect("#fed69c", x, 39.5, 19, 0.2);
      }
      rect("#c4995d", 28.8, 25, 6.4, 15);
      rect("#ffce70", 29, 25, 6, 15);
      for (const dx of [29.4, 34.6]) rect("#fff2b2", dx, 25, 0.12, 15);
      oval(c, "#ffe8b4", 32 * X, 25 * Y, 5 * X, 5 * Y);
      for (const r of [3.6, 4.45, 5.05]) ellipseRing(c, 32, 25, r, 0.16, "#c39659");
      c.save();
      c.scale(X, Y);
      c.translate(32, 25);
      for (let i = 0; i < 12; i++) {
        c.rotate(tau / 12);
        c.fillStyle = i % 2 ? "#dcb574" : "#9ec7c6";
        c.beginPath();
        c.moveTo(0, 0.38);
        c.lineTo(0.44, 1.4);
        c.lineTo(0, 3.3);
        c.lineTo(-0.44, 1.4);
        c.fill();
      }
      c.restore();
      break;
    }
  }
  for (const p of z.props) {
    const x = p.x * X,
      y = p.y * Y;
    if (["cherry", "tree", "oak", "linden"].includes(p.kind)) {
      oval(c, "#34495d40", x + 6, y, 26, 9);
      for (let i = 0; i < 85; i++) {
        const a = rnd() * tau,
          r = Math.sqrt(rnd());
        oval(
          c,
          "#25435e13",
          x + 29 + Math.cos(a) * r * 63,
          y + 12 + Math.sin(a) * r * 27,
          6 + rnd() * 16,
          4 + rnd() * 8,
        );
      }
    } else if (p.kind === "fountain") {
      oval(c, "#85545260", x + 6, y + 10, 105, 53);
    } else if (p.kind === "lamp") {
      c.save();
      c.translate(x, y);
      c.rotate(0.48);
      box(c, "#44335d4d", 0, -2, 43, 4);
      oval(c, "#44335d3b", 42, 0, 8, 7);
      c.restore();
    } else if (!["flag", "arch", "hall"].includes(p.kind)) {
      oval(c, "#53305633", x + 4, y + 2, p.width * X * 0.55, 6);
    }
  }
  if (!indoors(z.id) && z.id !== "riverbank")
    for (let i = 0; i < z.w * z.h * 0.3; i++) {
      const x = rnd() * c.canvas.width,
        y = rnd() * c.canvas.height;
      box(c, "#af706345", x, y, 3, 1);
      box(c, i % 3 ? "#ffe1dc" : "#ffaab2", x, y - 1, 2, 1);
      if (rnd() < 0.45) box(c, "#fff4ed", x + 1, y - 2, 2, 1);
    }
  return c.canvas;
}

// The cutaway walls and thresholds use the same boundaries as room() in the world model.
function woodRoom(c: Brush, z: Zone) {
  const rnd = random(81);
  const x = 4.5 * X,
    y = 11.5 * Y,
    w = (z.w - 10) * X,
    h = (z.h - 17) * Y;
  box(c, "#443248", 0, 0, c.canvas.width, c.canvas.height);
  box(c, "#301e34", x - 14, y - 142, w + 28, h + 166);
  box(c, "#bd6843", x - 10, y - 140, w + 20, h + 154);
  box(c, "#ffeab1", x - 7, y - 137, w + 14, h + 145);
  box(c, "#a86744", x, y, w, h);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let j = 0; j < h; j += 14)
    for (let i = -(j % 84); i < w; i += 112) {
      const col = ["#d29159", "#dda260", "#e7af70", "#e3a763", "#f1ba79"][Math.floor(rnd() * 5)]!;
      box(c, col, x + i, y + j, 111, 13);
      box(c, "#fff1b879", x + i + 1, y + j, 110, 1);
      for (let t = 0; t < 7; t++)
        box(c, "#a0523326", x + i + 4 + rnd() * 82, y + j + 2 + rnd() * 9, rnd() * 22, 1);
    }
  if (["pool", "infirmary", "cafeteria"].includes(z.id)) {
    for (let i = 0; i < w; i += 36)
      for (let j = 0; j < h; j += 24) {
        box(c, "#8eaaaa", x + i, y + j, 36, 24);
        box(c, z.id === "cafeteria" ? "#ffebb7" : "#d9ede4", x + i, y + j, 35, 23);
        box(c, "#fffddb", x + i, y + j, 35, 2);
      }
  } else if (isRoom(z.id)) {
    drawBedroomFloor(c, z.id);
  } else if (!["classroom", "gym"].includes(z.id)) {
    const runner = z.id === "corridor" || isHall(z.id),
      dx = runner ? 0 : 132,
      dy = runner ? 42 : 62;
    for (const [b, color] of [
      [0, "#844348"],
      [3, "#fcd489"],
      [6, "#c75051"],
      [10, "#ffcf81"],
      [12, "#a63f46"],
    ] as const)
      box(
        c,
        b === 12
          ? ((
              {
                library: "#31675c",
                office: "#436276",
                council: "#634566",
                clubroom: "#476c52",
                miho_1f: "#386583",
                miho_2f: "#386583",
                miho_3f: "#386583",
                miho_4f: "#386583",
              } as Record<string, string>
            )[z.id] ?? color)
          : color,
        x + dx + b,
        y + dy + b,
        w - dx * 2 - b * 2,
        h - dy * 2 - b * 2,
      );
    for (let i = dx + 24; i < w - dx - 14; i += 23)
      for (const j of [dy + 18, h - dy - 18]) {
        box(c, "#ffd686", x + i - 3, y + j, 7, 1);
        box(c, "#ffd686", x + i, y + j - 3, 1, 7);
      }
  }
  for (const p of z.props)
    if (p.kind === "window") {
      for (let j = 0; j < 105; j++)
        for (const dx of [-42, 2]) box(c, "#fffed735", p.x * X + dx - j * 0.48, y + j, 40, 1);
    }
  c.restore();
  for (let i = 0; i < w; i += 12) {
    box(c, "#efcd98", x + i, y - 131, 12, 131);
    box(c, "#ffedc6", x + i, y - 131, 10, 131);
  }
  for (let i = 0; i < w; i += 24) {
    box(c, "#7e493a", x + i, y - 34, 24, 34);
    box(c, "#bd7952", x + i + 2, y - 31, 20, 26);
    box(c, "#a56244", x + i + 4, y - 29, 16, 22);
  }
  for (const j of [-131, -36, -4, h]) {
    box(c, "#7c4434", x, y + j, w, 6);
    box(c, "#dc9251", x, y + j, w, 3);
    box(c, "#ffe8a4", x, y + j, w, 1);
  }
  if (isRoom(z.id)) drawBedroomWall(c, z.id, x, y, w);
  for (const e of z.exits)
    if (e.face === "down") {
      box(c, "#6a3934", e.x * X - 48, y + h, 96, 14);
      for (let d = 0; d < 4; d++) box(c, "#d38d52", e.x * X - 44, y + h + d * 4, 88, 2);
    }
}

function drawBedroomFloor(c: Brush, id: Room) {
  const cool = houseOf(id) === "miho";
  for (const x of [11 * X, 25 * X]) {
    const edge = cool ? "#4a7e99" : "#7d78a4",
      fill = cool ? "#a6cdda" : "#bebce0";
    box(c, edge, x - 61, 156, 122, 119);
    box(c, "#fff9ee", x - 59, 156, 118, 117);
    box(c, fill, x - 55, 156, 110, 113);
    for (let i = -50; i < 52; i += 7) box(c, "#fffaf4", x + i, 265, 3, 1);
  }
  // A fan of sunlight falls across the floor below the arched window.
  for (let i = 0; i < 225; i++) {
    for (const d of [-1, 1]) {
      box(
        c,
        "rgba(255,253,209," + 0.21 * (1 - i / 225) + ")",
        18 * X - 52 - i * 0.48 + (d > 0 ? 54 : 0),
        161 + i,
        50,
        1,
      );
    }
  }
  const accent = cool ? "#44809f" : "#b7644b";
  for (const [inset, color] of [
    [0, "#854733"],
    [2, "#ffdb90"],
    [4, accent],
  ] as const)
    box(c, color, 18 * X - 48 + inset, 374 + inset, 96 - inset * 2, 24 - inset * 2);
}

function drawBedroomWall(c: Brush, id: Room, x: number, y: number, w: number) {
  const pattern = Number(roomNumber(id)) % 3;
  const wall = ["#daeadc", "#f1ecce", "#d7e7ea"][pattern]!;
  box(c, wall, x, y - 130, w, 124);
  box(c, "#7e7a7a33", x, y - 130, w, 5);
  for (let i = 0; i < w; i += 24) box(c, "#ffffff24", x + i, y - 125, 2, 119);
  box(c, "#af724b", x, y - 13, w, 9);
  box(c, "#ffe9b9", x, y - 13, w, 2);
  for (const s of [-1, 1]) {
    const wx = (18 + s * 7) * X - 38,
      wy = y - 116;
    box(c, "#9b998f", wx - 2, wy, 80, 59);
    box(c, "#fbf9ef", wx, wy, 76, 56);
    box(c, "#83909e", wx + 5, wy + 4, 66, 47);
    box(c, "#b9e6f2", wx + 7, wy + 6, 62, 42);
    for (let i = 0; i < 6; i++) {
      oval(c, i % 2 ? "#a7d69e" : "#d2eeb1", wx + 16 + i * 8, wy + 40 - (i % 3) * 4, 9, 7);
    }
    box(c, "#fcffff", wx + 4, wy + 35, 68, 4);
    box(c, "#e3e2df", wx + 29, wy + 40, 18, 4);
    box(c, "#758996", wx + 33, wy + 41, 10, 2);
    box(c, "#fffef2", wx - 3, wy + 53, 82, 5);
    const frame = (18 + s * 10) * X - 15;
    box(c, "#805036", frame, y - 96, 30, 34);
    box(c, "#fff8de", frame + 2, y - 94, 26, 30);
    box(c, ["#f2a393", "#7dbad0", "#8bb976"][(pattern + (s > 0 ? 1 : 0)) % 3]!, frame + 5, y - 91, 20, 24);
    for (let j = 0; j < 5; j++)
      oval(
        c,
        "#fff7de",
        frame + 15 + 5 * Math.cos((j * tau) / 5),
        y - 79 + 5 * Math.sin((j * tau) / 5),
        3,
        3,
      );
    oval(c, "#ffbe32", frame + 15, y - 79, 2, 2);
  }
}
