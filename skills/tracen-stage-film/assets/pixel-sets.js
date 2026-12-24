// A stage plan is data only. Compose a 480 x 270 world from back to front.
// Keep the two flattened, stationary planes of the current set in memory.
const plain = "#fff4ce",
  ink = "#392440",
  gold = "#ffa747";
const times = {
  day: ["#4095df", "#acecff", "#fff9d7", "#82bbbd", "#55969c", "#3c6f84"],
  dusk: ["#545392", "#ef908a", "#ffe49d", "#b48087", "#8d6883", "#564369"],
  night: ["#0a1034", "#2c3572", "#89679b", "#373e78", "#292b62", "#121d41"],
  snow: ["#879ec2", "#d2e4fb", "#ffebd6", "#a2b9d4", "#758fae", "#475879"],
};
let light, tone;
function line(x, y, u, v, color, width = 1) {
  const n = Math.max(1, Math.abs(r(u - x)), Math.abs(r(v - y)));
  for (let k = 0; k <= n; k++) box(color, x + ((u - x) * k) / n, y + ((v - y) * k) / n, width, width);
}
function bevel(x, y, w, h, base, top, border = ink) {
  box(border, x, y, w, h);
  box(base, x + 1, y + 1, w - 2, h - 2);
  box(top, x + 1, y + 1, w - 2, Math.min(2, h - 2));
}
function pin(x, y) {
  box("#4c2737", x - 1, y, 3, 5);
  oval(x, y + 7, 3, 4, "#f2832f");
  oval(x, y + 6, 2, 3, "#fff9a0");
  glow(x, y + 7, 17, "#ffbc5c92");
}
function festoon(x, u, y, depth, stride = 16) {
  for (let k = x; k <= u; k++) {
    const py = r(y + depth * sin(((k - x) * pi) / (u - x)));
    box("#5c3947", k, py, 1, 2);
    if ((k - x) % stride === 0) pin(k, py);
  }
}
function placard(text, x, y, col = plain, size = 9) {
  c.fillStyle = col;
  c.font = "bold " + size + "px monospace";
  c.textAlign = "center";
  c.fillText(text, r(x), r(y));
}
function sky() {
  band(0, 55, tone[0], tone[1]);
  band(55, 95, tone[1], tone[2]);
  if (light === "night") {
    for (let i = 0; i < 310; i++) box(i % 3 ? "#fff3ed97" : "#a9c5ff", rand() * W, rand() * 110, 1, 1);
    glow(377, 32, 37, "#ffe9b946");
    oval(377, 32, 9, 9, "#ffe8c9");
    oval(373, 28, 8, 8, "#222b5e");
  } else if (light !== "snow") {
    const h = light === "day" ? 23 : 65;
    glow(110, h, 76, "#ffefad90");
    oval(110, h, 12, 12, light === "day" ? "#ffffe6" : "#fff4bd");
  }
  for (let i = 0; i < 12; i++) {
    let x = rand() * W,
      y = rand() * 64 + 11;
    const col = light === "night" ? "#9d91d924" : light === "dusk" ? "#ffbc974d" : "#fffad785";
    for (let j = 0; j < 7; j++) {
      const u = rand() * 51 + x;
      const h = r(rand() * 6);
      box(col, u, y - h, rand() * 18 + 8, 1 + h);
      box(col, u - 2, y + 4 + rand() * 4, rand() * 19 + 4, 1);
    }
  }
}
function hills() {
  for (let j = 0; j < 3; j++) {
    for (let x = 0; x < W; x++) {
      const y = r(
        69 + 15 * j + sin(x * 0.044 + j * 1.9) * 6 + sin(x * 0.017 + j) * 12 + sin(x * 0.12) * 1.4 + rand() * 1.5,
      );
      box(tone[3 + j], x, y, 1, 149 - y);
      if (light === "snow" || (j === 0 && y < 61)) box("#fffaf585", x, y, 1, r(rand() * 5) + 2);
    }
  }
}
function city() {
  for (let x = -8; x < W; ) {
    const w = r(rand() * 18) + 8,
      h = 24 + r(rand() * 40),
      y = 130 - h;
    box(tone[4], x, y, w, h);
    box(tone[5], x + w - 5, y, 5, h);
    box(tone[4], x + 3, y - 5, 4, 6);
    box(tone[5], x + 4, y - 10, 1, 6);
    for (let i = x + 2; i < x + w - 3; i += 4)
      for (let j = y + 3; j < 126; j += 5)
        if (rand() < 0.6)
          box(light === "night" ? (rand() > 0.34 ? "#ffcb7e" : "#a1e0ff") : "#fffae580", i, j, 2, 2);
    x += w + 2;
  }
}
function floorTiles(a, b, strip, start = 137) {
  band(start, H - start, a, b);
  let y = start,
    n = 0;
  while (y < H) {
    const h = 9 + n;
    box(strip, 0, y, W, 1);
    box("#fff7df5c", 0, y + 1, W, 1);
    for (let x = n % 2 ? 0 : -22; x < W; x += 44) {
      box(strip, x, y, 1, h);
      box("#fff8d45f", x + 1, y + 1, 1, h - 1);
      if (rand() < 0.3) box("#ffffff1b", x + 2, y + 2, 42, h - 2);
      for (let j = 0; j < 5; j++) box("#573c4822", x + rand() * 33, y + 1 + rand() * (h - 2), rand() * 7 + 2, 1);
    }
    y += h;
    n++;
  }
}
function meadow() {
  band(103, 167, "#afcf46", "#509849");
  for (let i = 0; i < 2000; i++)
    box(i % 3 ? "#1f6b4f52" : "#fffe9e70", rand() * W, rand() * 150 + 105, rand() * 5 + 1, 1);
  for (let i = 0; i < 130; i++) {
    const x = rand() * W,
      y = 110 + rand() * 22;
    box("#43854a", x, y, 1, 4);
    box(["#fff3bb", "#fffaf2", "#f37978"][i % 3], x - 1, y, 3, 2);
  }
}
function fence(y, steel = false) {
  const base = steel ? "#8696b9" : "#efefe1",
    edge = steel ? "#26345c" : "#467077";
  for (let x = 9; x < W; x += 51) bevel(x, y, 7, 36, base, "#ffffff", edge);
  for (let j of [20, 0]) bevel(-2, y + j, W + 4, j ? 4 : 7, base, "#fffbeb", edge);
}
function crowd(y, count, step) {
  const palette = ["#e5a856", "#ae555a", "#54416e", "#6498b5", "#e6dbbc", "#69986e", "#7e4c46", "#572f50"];
  for (let row = 0; row < count; row++)
    for (let x = -4 + (row % 2) * 4; x < W; x += step) {
      const t = y + row * step - r(rand() * 3),
        w = step * 0.35;
      const pick = () => palette[Math.floor(rand() * palette.length)];
      const hair = pick();
      if (rand() > 0.4) box(hair, x - w, t - 2 - r(w), 2, 4);
      box(hair, x - w, t - w, 2 * w, 2 * w);
      box("#ffc796", x - w + 1, t, 2 * w - 2, w);
      box(pick(), x - w - 1, t + w, 2 * w + 2, step * 0.64);
      if (rand() < 0.16) box("#fff8d4", x - w, t + w, 2 * w, 2);
    }
}
function standsClose() {
  band(0, 150, "#435374", "#2e3554");
  for (let j = 0; j < 5; j++) {
    const y = 28 + j * 22;
    for (let x = -3 + (j % 2) * 9; x < W; x += 18) {
      const y0 = y + r(rand() * 4 - 2),
        colors = ["#6d3445", "#874947", "#462744", "#3a3556", "#b67346", "#36304d"];
      const hair = colors[r(rand() * 5)];
      const shirt = ["#d15358", "#5687b3", "#769a84", "#825486", "#f6b951", "#ded8c2"][r(rand() * 5)];
      oval(x, y0 - 4, 7, 8, "#1d2238");
      oval(x, y0 - 4, 6, 7, hair);
      if (rand() > 0.5)
        for (const s of [-1, 1]) {
          box(hair, x + 4 * s - 1, y0 - 14, 3, 7);
          box("#e59f8e", x + 4 * s, y0 - 12, 1, 4);
        }
      oval(x, y0 - 3, 5, 5, "#efb386");
      for (const s of [-1, 1]) {
        box("#332036", x + s * 2, y0 - 4, 1, 2);
        box(hair, x + s * 5, y0 - 8, 1, 5);
      }
      box(hair, x - 5, y0 - 9, 10, 2);
      box(hair, x - 1, y0 - 8, 3, 2);
      box("#a24853", x - 1, y0 - 1, 2, 1);
      oval(x, y0 + 8, 8, 6, shirt);
      box("#fee5bc", x - 2, y0 + 2, 4, 2);
      if (rand() < 0.45) {
        line(x + 6, y0 + 6, x + 8, y0 - 4, plain, 2);
        box(gold, x + 7, y0 - 6, 3, 5);
      }
    }
    bevel(-1, y + 12, 482, 4, "#627a94", "#bfd9ed");
  }
  fence(119, true);
}
function lodge() {
  for (let x of [30, 420]) {
    bevel(x, 52, 31, 92, "#6d3f3a", "#fbca81");
    for (let j = 0; j < 5; j++) box("#ffa374", x + 5 + j * 4, 64, 2, 63);
  }
  bevel(71, 51, 338, 92, "#663940", gold);
  for (let x = 76; x < 399; x += 16) bevel(x, 72, 16, 62, "#ffcc81", "#ffebaf");
  for (let i = 0; i < 5; i++) bevel(161 + i * 32, 67, 32, 38, "#31516d", "#e4b769");
  panelRoof(48, 35, 384);
  for (let k = 0; k < 398; k++) box("#fffbf4", 41 + k, 32, 1, 5 + rand() * 2);
  for (let x of [111, 369]) lampion(x, 75);
  bevel(196, 46, 88, 24, "#854132", gold);
  placard("♨", 240, 65, plain, 18);
}
function lowTable() {
  for (let y = 0; y < 18; y++) {
    const dx = r(y * 0.75);
    box("#832f3e", 178 - dx, 166 + y, 124 + dx * 2, 1);
    for (let x = 179 - dx; x < 301 + dx; x += 14) box(y % 6 ? "#bc4f42" : "#fa9759", x, 166 + y, 12, 1);
  }
  bevel(174, 157, 132, 16, "#834335", "#d98e50");
  for (let x of [192, 206, 216, 251, 262, 285]) bevel(x, 154 + 3 * sin(x * 6), 9, 6, plain, "#d34a50");
  bevel(234, 148, 9, 11, "#45667a", plain);
}
function track() {
  band(98, 172, "#b6d738", "#529438");
  for (let y of [109, 123, 158, 199, 229]) box("#e6e27945", 0, y, W, 8);
  for (let n = 0; n < 2450; n++)
    box(n % 3 ? "#4a842454" : "#f1f29f66", W * rand(), 103 + rand() * 166, 1 + rand() * 8, 1);
  fence(90);
}
function trackSeats() {
  box("#238a7c", 0, 81, W, 20);
  crowd(53, 6, 6);
  for (let x = 0; x < W; x += 126) {
    bevel(x, 29, 6, 68, "#508f9f", "#c1efee");
    bevel(x + 6, 39, 120, 12, "#487189", "#c7f0ef");
    box("#e5cd89", x + 6, 40, 120, 2);
    bevel(x + 1, 23, 124, 12, "#32637a", "#e4fcfa");
    box("#bbe7ea", x + 2, 26, 123, 2);
    for (let j = 1; j < 23; j += 5) box("#ffc958", x + 10 + j * 4, 44, 11, 2);
  }
  for (let x = 57; x < W; x += 126) {
    box("#2d5266", x, 8, 1, 15);
    box("#f0575c", x + 1, 8, 14, 7);
    box("#fff1a6", x + 3, 10, 3, 3);
  }
}
function starting() {
  for (let i = 0; i < 9; i++) {
    let x = 6 + i * 52;
    bevel(x, 53, 51, 92, "#154451", "#8fd5b9", "#19304d");
    for (let w = 3; w < 49; w += 4) box("#426373", x + w, 84, 1, 55);
    bevel(x, 58, 5, 90, "#46a276", "#aeebba");
    bevel(x + 46, 58, 5, 90, "#46a276", "#aeebba");
    bevel(x + 12, 33, 27, 21, "#ffcb53", "#fff1be", "#644146");
    placard(i + 1, x + 25, 50, "#56313b", 16);
    bevel(x + 1, 53, 50, 12, "#38a56c", "#dbefb3");
    box("#1b634a", x + 3, 62, 46, 3);
    pin(x + 26, 67);
  }
}
function panelRoof(x, y, w) {
  for (let j = 0; j < 18; j++) {
    let dx = r(j * 0.79 + (j > 14 ? 3 : 0));
    box(j > 14 ? "#35334e" : j % 3 ? "#455d80" : "#7291a8", x - dx, y + j, w + 2 * dx, 1);
  }
  for (let i = -14; i < w + 15; i += 6) box("#a5b6af", x + i, y + 13, 2, 3);
  box("#311f33", x - 14, y + 18, w + 27, 5);
  box("#ce8650", x - 14, y + 19, w + 27, 1);
}
function lampion(x, y) {
  box("#42243e", x - 1, y - 13, 2, 16);
  bevel(x - 5, y - 5, 11, 25, "#734035", "#e8a850");
  oval(x, y + 6, 9, 10, "#6f3034");
  oval(x, y + 6, 8, 9, "#db4343");
  oval(x, y + 5, 4, 8, "#ffb849");
  for (let a = -1; a <= 13; a += 4) box("#ac313c90", x - 7, y + a, 15, 1);
  box("#ffc14e", x - 1, y + 20, 2, 6);
  glow(x, y + 6, 25, "#ffb44976");
}
function temple() {
  for (let i = 0; i < 8; i++) bevel(53 - i * 8, 99 + i * 6, 374 + i * 16, 8, "#908da5", "#fff6e1", "#665871");
  for (const x of [92, 373]) {
    bevel(x, 29, 16, 90, "#af3236", "#fcbe69");
    bevel(x - 4, 111, 24, 12, "#48374b", "#ffc972");
  }
  bevel(58, 17, 366, 14, "#d75737", "#ffeaa8");
  bevel(47, 8, 386, 12, "#373248", plain);
  bevel(76, 45, 331, 9, "#d45332", "#ec9b4e");
  bevel(229, 18, 24, 33, "#2a4561", gold);
  placard("✦", 241, 40, "#ffda84", 13);
  for (let x of [136, 344]) lampion(x, 69);
}
function clock(x, y) {
  for (const [radius, col] of [
    [16, "#473044"],
    [14, "#cb8241"],
    [12, plain],
  ])
    oval(x, y, radius, radius, col);
  for (let k = 0; k < 12; k++) box("#74453a", x + 10 * sin((k * pi) / 6), y + 10 * cos((k * pi) / 6), 1, 2);
  line(x, y, x - 4, y - 4, "#633945", 2);
  line(x, y, x + 5, y - 7, "#633945", 2);
}
function tunnel() {
  // Layered arches recede toward the bright turf.
  for (let i = 0; i < 5; i++) {
    const l = 157 - i * 31,
      h = 68 - i * 20;
    const base = ["#9bbcc4", "#7296a9", "#52698d", "#434973", "#242848"][i];
    for (let x = 0; x <= W / 2; x++) {
      const dx = (240 - x) / (240 - l),
        y = dx >= 1 ? 150 : h + 42 - 42 * Math.sqrt(1 - dx * dx);
      box(base, x, 0, 1, y);
      box(base, W - x, 0, 1, y);
    }
    for (const x of [l - 9, W - l + 3]) {
      box("#9ecee260", x, 53, 4, 94);
      box("#161e4140", x - 6, 54, 2, 93);
    }
    if (h > 5) bevel(193, h - 10, 94, 8, "#daffff", "#ffffff");
  }
  for (const dir of [-1, 1]) {
    const x = dir < 0 ? 0 : 480;
    line(x, 131, 240 + dir * 102, 110, "#34567a", 6);
    line(x, 131, 240 + dir * 102, 110, "#d1ebf2", 2);
    for (let i = 0; i < 4; i++) box("#abb6c4", x - dir * i * 39, 132 - i * 6, 4, 24);
  }
}
function tower() {
  bevel(330, 64, 22, 48, "#bfc9d2", "#f6d6af");
  bevel(324, 42, 34, 25, "#7c8caa", "#e7f0ec");
  for (let i = 0; i < 5; i++) bevel(324 + i * 7, 45, 7, 12, "#164771", "#84cce9");
  box("#48506e", 340, 24, 2, 18);
  box("#ef6b50", 339, 22, 4, 3);
  bevel(-3, 86, 165, 30, "#b7c9d2", "#fffafa");
  for (let x = 0; x < 151; x += 9) box("#3f7295", x, 94, 7, 11);
  band(108, 40, "#93bb71", "#46657d");
  box("#577081", 0, 116, 480, 10);
  for (let x = 0; x < W; x += 23) {
    box("#fff6d5", x, 121, 11, 1);
    box(gold, x, 126, 2, 1);
  }
}
function hallWall() {
  band(0, 152, "#d6a682", "#fff2c4");
  for (let x = 0; x < W; x += 8) box("#cc925527", x, 10, 1, 103);
  bevel(-2, 95, W + 4, 59, "#895344", "#e4a858", "#553146");
  for (let x = -19; x < W; x += 38) bevel(x, 102, 36, 46, "#9f6348", "#bd7f55", "#633542");
  for (let y of [1, 10, 145]) bevel(-1, y, W + 2, 8, "#814234", "#e6a369", "#553444");
}
function windowFrame(x, y, w, h) {
  // A window is drawn over an actual outdoor skyline.
  for (let j = 0; j < 4; j++) box(j % 2 ? "#ffedba42" : "#e4f9fb21", x + (j * w) / 4, y, w / 4, h);
  for (let i = 0; i < 5; i++) bevel(x - 3 + (w / 4) * i, y, 6, h, "#7c4842", "#fce1a6");
  for (let j of [y, y + h * 0.32, y + h - 2]) bevel(x - 5, j, w + 10, 6, "#8a5245", "#ffcf80");
  for (let side of [-1, 1])
    for (let k = 0; k < h; k++) {
      let dx = r(6 + 13 * (1 - sin((pi * 0.84 * k) / h)));
      const xx = side < 0 ? x - 6 : x + w + 6 - dx;
      box("#374569", xx, y + k, dx, 1);
      box("#5683a3", xx + 2, y + k, dx - 4, 1);
      box("#d3e9dd", xx + 4, y + k, 1, 1);
    }
}
function indoor() {
  const w = 214,
    x = 133;
  box("#facd8d", 0, 0, x, 144);
  box("#facd8d", x + w, 0, x, 144);
  for (const [u, v] of [
    [0, x],
    [x + w, x],
  ]) {
    for (let j = 0; j < v; j += 7) box("#ce97554a", u + j, 0, 2, 119);
    for (let j of [0, v - 9]) bevel(u + j, 0, 9, 151, "#935142", "#ffa957");
  }
  bevel(x, 0, w, 23, "#b5714c", "#ffda7a");
  bevel(-3, 116, 490, 35, "#8d5247", "#fac377");
  for (let j = 0; j < 490; j += 20) bevel(j, 121, 19, 24, "#a6634c", "#db9258", "#764143");
  windowFrame(x, 17, w, 97);
  bevel(-2, 0, W + 4, 9, "#955544", "#ffcf7f");
  clock(65, 41);
}
function shopSign(x, y, w, label, color) {
  bevel(x, y, w, 24, color, plain);
  placard(label, x + w / 2, y + 16, plain, 11);
  for (let j = 0; j < w; j += 9) bevel(x + j, y + 24, 10, 9, j % 18 ? "#ffe8b5" : "#c54c47", plain, "#824049");
}
function noren() {
  box("#663c37", 0, 0, W, 150);
  for (let x = 0; x < W; x += 60) {
    bevel(x, 23, 61, 119, "#f4bd75", "#ffffbf");
    for (let j = 0; j < 12; j++) box("#8a4537", x + 1, 33 + j * 9, 57, 1);
    for (let j = 0; j < 4; j++) box("#824537", x + 6 + j * 14, 23, 2, 115);
    box("#ffcf6e52", x, 25, 59, 107);
  }
  for (let i = 0; i < 5; i++) bevel(158 + i * 33, 36, 32, 52, "#365875", "#efaf61");
  for (let x of [173, 305]) {
    oval(x, 62, 10, 10, plain);
    placard("✿", x, 66, "#477583", 12);
  }
  panelRoof(12, -3, 456);
  for (let u of [108, 372]) lampion(u, 47);
}
function shelfWall() {
  for (let x = 0; x < W; x += 80) {
    bevel(x, 0, 81, 146, "#552947", "#cd935e");
    for (let j = 0; j < 5; j++) {
      const y = 30 + j * 27;
      for (let u = 5; u < 72; ) {
        const w = 3 + r(rand() * 6),
          h = 12 + r(rand() * 10);
        const color = ["#32727f", "#ac453e", "#e6a14c", "#677481", "#996078", "#608955"][r(rand() * 5)];
        bevel(x + u, y - h, w, h, color, "#ffca68", "#522946");
        box(plain, x + u + 1, y - 5, w - 2, 1);
        u += w;
      }
      bevel(x, y, 81, 7, "#895041", "#ffc881");
    }
    bevel(x, 0, 5, 144, "#854733", "#ffe4ae");
  }
}
function cinema() {
  band(0, 152, "#331941", "#a33542");
  for (let x = 0; x < W; x += 10) box("#ff8b531b", x, 10, 5, 138);
  bevel(90, 0, 300, 130, "#341931", "#dd9150");
  bevel(96, 6, 288, 111, "#305482", gold);
  for (let i = 0; i < 68; i++) box(plain, 98 + rand() * 282, 12 + rand() * 84, 1, 1);
  oval(238, 55, 29, 29, "#ffdc9e");
  oval(247, 49, 26, 26, "#305482");
  for (let i = 0; i < 5; i++) glint(151 + i * 42, 54 + sin(i * 5) * 20, 2, plain);
  for (let x of [46, 434]) {
    glow(x, 46, 43, "#ef793f88");
    bevel(x - 25, 27, 50, 49, "#482542", gold);
    placard("★", x, 60, plain, 24);
  }
  festoon(12, 468, 2, 11, 15);
}
function stageWall() {
  band(0, 150, "#132f65", "#467899");
  for (let x = -5; x < W; x += 45)
    for (let j = 0; j < 4; j++) {
      const y = 18 + 29 * j;
      if ((r((x + 5) / 45) + j) % 2 === 0) box("#dfeddcaa", x, y, 45, 29);
      placard("✦", x + 22, y + 20, plain, 14);
    }
  for (let x of [35, 445]) {
    bevel(x - 5, 0, 11, 147, "#c7b3aa", plain);
    for (let y = 18; y < 125; y += 21) pin(x, y);
  }
  bevel(119, 5, 242, 29, "#303466", "#e9ba66");
  placard("★   TWINKLE   SERIES   ★", 240, 25, "#ffde94", 14);
}
function nightLights() {
  for (const u of [51, 413]) {
    bevel(u - 6, 89, 13, 59, "#854139", gold);
    for (let j = 0; j < 5; j++) {
      const radius = 10 + j * 6,
        y = 22 + j * 18;
      for (let i = 0; i < 35; i++) {
        let dx = radius * (i / 34);
        box(i % 5 ? "#105257" : "#206858", u - dx, y + i, 2 * dx + 1, 1);
      }
      for (let i = 0; i < 9; i++) {
        const x = u + ((i - 4) * radius) / 5;
        oval(x, y + 23 + sin(i) * 2, 1, 1, i % 3 ? plain : "#ff6653");
        glow(x, y + 24, 6, "#ffb43a84");
      }
    }
    glint(u, 20, 5, "#ffef76");
    glow(u, 20, 23, "#ffe786bd");
  }
  for (let j = 0; j < 3; j++) festoon(j * 160, 160 + j * 160, 0, 21, 10);
}
function foodStall() {
  shopSign(308, 32, 126, "GELATO", "#a4504b");
  bevel(315, 66, 111, 81, "#b56745", "#ffbf76");
  bevel(323, 68, 95, 52, "#668a99", "#e5e2cb");
  for (let i = 0; i < 6; i++) ice(332 + 15 * i, 107, 1 + (i % 3));
  bevel(308, 106, 126, 12, "#a44842", "#ffcf7f");
  bevel(319, 119, 103, 24, "#de905d", "#f7ba75");
  placard("✦    ✦    ✦", 371, 136, plain, 12);
}
function lottery() {
  shopSign(35, 38, 117, "LUCKY", "#9e383e");
  bevel(46, 113, 97, 32, "#a4493c", gold);
  bevel(39, 110, 111, 9, "#894435", "#ffde71");
  for (const [w, col] of [
    [22, "#571d32"],
    [20, gold],
    [16, "#ae4537"],
    [12, "#ed9564"],
  ])
    oval(93, 87, w, w, col);
  for (let side of [-1, 1]) bevel(93 + side * 26, 77, 5, 34, "#744642", "#f4ce76");
  for (let i = 0; i < 5; i++) pin(56 + 20 * i, 19);
}
function coffeeTable(x, y) {
  bevel(x - 43, y - 5, 8, 21, "#794342", "#ffdf87");
  bevel(x + 35, y - 5, 8, 21, "#794342", "#ffdf87");
  bevel(x - 50, y - 12, 100, 14, "#a95537", "#ffe197");
  for (let a of [-29, 29]) {
    oval(x + a, y - 14, 10, 2, plain);
    bevel(x + a - 5, y - 22, 11, 9, "#8f5148", "#fff0c4");
  }
}
const layers = {
  sky,
  hills,
  city,
  meadow,
  track,
  crowd: standsClose,
  lodge,
  lowTable,
  grandstand: trackSeats,
  gates: starting,
  shrine: temple,
  pavement: () => floorTiles("#f7d9ac", "#c38b71", "#ac8069"),
  brick: () => floorTiles("#e89975", "#79414a", "#9d5544"),
  wood: () => floorTiles("#d49564", "#935337", "#75433d", 148),
  tatami: () => {
    floorTiles("#e5c87f", "#bb945b", "#a68758", 144);
    for (let x = 36; x < W; x += 82) box("#4a745a", x, 144, 4, 126);
  },
  stone: () => floorTiles("#ddd4c9", "#8f8795", "#928294"),
  sand: () => {
    band(128, 142, "#f1ce99", "#9e6163");
    for (let i = 0; i < 1100; i++) box("#be835a87", rand() * W, rand() * 131 + 139, rand() * 2 + 1, 1);
  },
  snow: () => {
    band(130, 140, "#fff4f1", "#928dbc");
    for (let i = 0; i < 820; i++) box("#cdd9fa", rand() * W, rand() * 128 + 136, rand() * 4, 1);
  },
  rail: () => fence(115),
  fence: () => fence(99, true),
  cinder: () => {
    band(124, 146, "#dc8255", "#9a4f3f");
    for (let y of [127, 149, 178, 215, 258]) box(plain, 0, y, W, 2);
  },
  runway: tower,
  tunnel,
  wall: hallWall,
  office: indoor,
  noren,
  bookcases: shelfWall,
  cinema,
  press: stageWall,
  christmas: nightLights,
  gelato: foodStall,
  lottery,
  lanterns: () => {
    for (let x of [103, 379]) lampion(x, 33);
  },
  lights: () => festoon(0, W, 3, 16),
  clock: () => clock(240, 48),
  table: () => coffeeTable(109, 145),
  hut: () => {
    panelRoof(20, -7, 440);
    for (let x of [38, 437]) bevel(x, 14, 10, 135, "#693c3e", "#ffbb68");
  },
  sea: () => {
    band(83, 55, light === "night" ? "#1a2b52" : "#4d8fa4", light === "night" ? "#194664" : "#9adace");
    for (let i = 0; i < 630; i++) box("#ffe1d049", rand() * W, 85 + rand() * 48, rand() * 7 + 1, 1);
  },
  steps: () => {
    for (let y = 0; y < 10; y++) bevel(77 - y * 6, 40 + y * 10, 326 + 12 * y, 14, "#926c59", "#f4d694");
  },
  trackStage: () => {
    for (const x of [33, 447]) {
      bevel(x - 4, 2, 9, 142, "#a66441", "#ffb748");
      bevel(x - 22, 12, 46, 93, "#902f4b", gold);
      placard("★", x, 66, plain, 25);
    }
    festoon(40, 440, 0, 24);
  },
};
function validLayer(entry) {
  if (typeof entry === "string") return Object.hasOwn(layers, entry);
  if (!entry || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) return false;
  if (entry.prop)
    return (
      Object.hasOwn(props, entry.prop) && [entry.w, entry.h].every((v) => v === undefined || (v > 0 && v <= 2048))
    );
  if (entry.fill)
    return /^#[\da-f]{6,8}$/i.test(entry.fill) && Number.isFinite(entry.w) && Number.isFinite(entry.h);
  return (
    Array.isArray(entry.pixels) &&
    entry.pixels.length > 0 &&
    entry.pixels.every(
      (row) =>
        typeof row === "string" && [...row].every((k) => k === "." || /^#[\da-f]{6}$/i.test(entry.palette?.[k])),
    ) &&
    Number.isInteger(entry.scale ?? 1) &&
    (entry.scale ?? 1) > 0
  );
}
function validateSets() {
  for (const [name, set] of Object.entries(sets)) {
    for (const entry of [...set.layers, ...(set.foreground ?? [])])
      if (!validLayer(entry)) throw Error(name + " 未知图层 " + JSON.stringify(entry).slice(0, 100));
    for (const fx of set.effects ?? []) if (!Object.hasOwn(effects, fx)) throw Error(name + " 未知特效 " + fx);
  }
}
function drawLayer(layer) {
  if (typeof layer === "string") return layers[layer]();
  const { x, y, w, h, prop: key, fill, pixels, palette, scale = 1 } = layer;
  if (key) return prop(key, x, y, w, h);
  if (fill) return box(fill, x, y, w, h);
  pixels.forEach((row, j) =>
    [...row].forEach((k, i) => {
      if (k !== ".") box(palette[k], x + i * scale, y + j * scale, scale, scale);
    }),
  );
}
function plane(list, base) {
  const saved = c,
    el = document.createElement("canvas");
  el.width = W;
  el.height = H;
  c = el.getContext("2d");
  c.imageSmoothingEnabled = false;
  seed = 83179;
  try {
    if (base) box(tone[1], 0, 0, W, H);
    for (const layer of list) drawLayer(layer);
    if (base && light !== "day") {
      const tint = { snow: "#667ba42b", night: "#0d194f77", dusk: "#ab424433" }[light];
      if (light !== "snow") band(82, 188, "#0c165200", tint);
      box(light === "night" ? "#19155527" : tint, 0, 0, W, H);
    }
    return el;
  } finally {
    c = saved;
  }
}
let cached;
function paintPixelSet(l) {
  const spec = sets[l.set];
  light = spec.light ?? "day";
  tone = times[light];
  if (cached?.key !== l.set) {
    cached = { key: l.set, world: plane(spec.layers, true), front: plane(spec.foreground ?? [], false) };
  }
  c.drawImage(cached.world, 0, 0);
  if (l.cue.run && spec.layers.includes("track")) {
    // Lateral tracking. Keep the horizon still, move the rails and turf faster.
    const strip = (y, h, speed) => {
      const x = r(seconds * speed) % W;
      for (const dx of [-x, W - x]) c.drawImage(cached.world, 0, y, W, h, dx, y, W, h);
    };
    if (spec.layers.includes("grandstand")) strip(24, 66, 36);
    strip(90, 37, 106);
    strip(127, H - 127, 173);
  }
  const time = seconds - l.startFrame / 60;
  for (const k of spec.effects ?? []) effects[k](l, time);
  if (l.cue.run) movingTrack(l, time);
}
function paintFront(l, age) {
  c.drawImage(cached.front, 0, 0);
  if (l.cue.finish) finishLine(l, age, true);
  if (l.cue.flash && age < 0.65)
    box(
      "#fff9ce" +
        Math.round(213 * (1 - smooth(age / 0.65)))
          .toString(16)
          .padStart(2, "0"),
      0,
      0,
      W,
      H,
    );
  band(174, 96, "#23153700", "#2516374d");
}
