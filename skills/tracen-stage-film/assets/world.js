// All scene state is derived from the absolute output frame. Seeking or
// resuming any chunk must yield exactly the same image as a straight pass.
const canvas = document.createElement("canvas");
const W = (canvas.width = 480),
  H = (canvas.height = 270),
  X = W / 2,
  Y = 169,
  board = Y - 17;
let c = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
c.imageSmoothingEnabled = false;
const { sin, cos, round: r, PI: pi } = Math;
const art = new Map();
let seed, seconds, props, lines, specs, sets;
async function loadFilm(data) {
  ({ props, lines, specs, sets } = data);
  validateSets();
  await Promise.all(
    Object.entries(data.pictures).map(async ([key, src]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      if (key.startsWith("actor/") && (image.width !== 320 || image.height !== 256))
        throw Error("Invalid atlas " + key);
      art.set(key, image);
    }),
  );
  await document.fonts.ready;
}
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
function box(col, x, y, w, h) {
  c.fillStyle = col;
  c.fillRect(r(x), r(y), r(w), r(h));
}
function band(top, height, a, b) {
  const gr = c.createLinearGradient(0, top, 0, top + height);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  box(gr, 0, top, W, height);
}
function glow(x, y, rad, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, col);
  g.addColorStop(1, "#ffae3400");
  box(g, x - rad, y - rad, rad * 2, rad * 2);
}
function oval(x, y, u, v, color) {
  for (let j = -v; j <= v; j++) {
    const radius = r(u * Math.sqrt(Math.max(0, 1 - (j * j) / (v * v))));
    box(color, x - radius, y + j, 2 * radius + 1, 1);
  }
}
function glint(x, y, n, col) {
  box(col, x - n, y, n * 2 + 1, 1);
  box(col, x, y - n - 1, 1, n * 2 + 3);
}
function coast(t) {
  const horizon = Math.max(10, r((board - 36) * 0.62)),
    bottom = board + 10;
  band(0, horizon, "#091331", "#43548d");
  seed = 9410;
  for (let i = 0; i < W * 0.36; i++) {
    let x = rand() * W,
      y = rand() * horizon * 0.95;
    const a = sin(t * (0.7 + rand()) + x * 2);
    box(a > 0.43 ? "#e6f6ff" : "#8297bd", x, y, 1, 1);
    if (a > 0.92 && i % 5 === 2) glint(x, y, 1, "#ffffce");
  }
  const moonX = X + Math.min(W * 0.23, 101),
    moonY = Math.max(14, horizon * 0.42);
  glow(moonX, moonY, 36, "#ffd68540");
  oval(moonX, moonY, 9, 9, "#ffebb1");
  oval(moonX - 3, moonY - 3, 8, 8, "#263967");
  for (let i = 0; i < 11; i++) {
    const x = rand() * W,
      y = horizon * (0.42 + rand() * 0.52);
    for (let j = 0; j < 4; j++)
      box("#ab95ca17", x + rand() * 30 - 15, y + rand() * 6, 11 + rand() * 33, 1 + rand() * 2);
  }
  for (let x = 0; x < W; x++) {
    let y = horizon - 9 + sin(x * 0.046) * 3 + sin(x * 0.018 + 0.2) * 6 + sin(x * 0.129) * 1.5 + rand();
    box("#293769", x, y, 1, horizon - y + 1);
    y = horizon - 6 + sin(x * 0.031 + 2) * 4 + sin(x * 0.082) * 2 + rand();
    box("#1d2956", x, y, 1, horizon - y + 1);
  }
  band(horizon, bottom - horizon, "#1c2e5a", "#17456a");
  for (let x = -11; x < W; x += 3 + Math.floor(rand() * 15)) {
    let w = r(3 + rand() * 12),
      h = r(rand() * 10) + 2;
    if (x > W * 0.66 && x < W * 0.84) h = 2;
    box("#182344", x, horizon - h, w, h);
    box("#35446b", x, horizon - h, w, 1);
    let color = rand() > 0.3 ? "#ffbe70" : "#fff3ab";
    for (let k = x + 1; k < x + w - 1; k += 3)
      for (let j = horizon - 2; j > horizon - h + 1; j -= 3)
        if (rand() > 0.46) box(rand() > 0.86 ? "#a2cbfa" : color, k, j, 1 + rand(), 1);
  }
  box("#131d40", 0, horizon, W, 2);
  for (let i = 0; i < W * 1.6; i++) {
    let x = rand() * W,
      j = rand();
    box(
      i % 3 ? "#5798c338" : "#0d1d4559",
      x + sin(t * 0.9 + x) * 2,
      horizon + 2 + j * (bottom - horizon),
      2 + rand() * 9 * j,
      1,
    );
  }
  for (let k = 0; k < 16; k++) {
    const x = k === 0 ? moonX : rand() * W,
      span = r((bottom - horizon) * (k === 0 ? 1.15 : 0.2 + rand() * 0.8));
    let col = k === 0 ? "#fff4bd" : k % 3 ? "#ffb459" : "#adcfff";
    glow(x, horizon, 10, "#ffb05166");
    box(col, x - 2, horizon - 2, 4, 1);
    for (let j = 0; j < span; j += 1 + Math.floor(rand() * 3)) {
      const v = j / span;
      const u = rand() * 5 * (1 + v),
        diff = rand() > 0.46;
      box(col + (diff ? "b9" : "70"), x - u / 2 + sin(j * 7 + t * 1.8 + k) * (1 + v * 5), horizon + 2 + j, u, 1);
      if (v < 0.7 && sin(j + k + t * 2) > 0.995) glint(x + 3, horizon + 2 + j, 1, "#fffac9");
    }
  }
}
function deck() {
  band(board, H - board, "#8b5345", "#654242");
  seed = 7883;
  let y = board,
    n = 0;
  while (y < H) {
    const h = 10 + r(n * 0.56);
    box(["#aa664a", "#b57353", "#a16148", "#ac6c50"][n % 4], 0, y, W, h);
    box("#56373a", 0, y, W, 1);
    box("#db9060", 0, y + 1, W, 1);
    for (let i = 0; i < W * 0.17; i++) {
      let k = r(1 + rand() * (h - 2));
      box(i % 3 ? "#5b313728" : "#fdb76b40", rand() * W, y + k, rand() * 20 + 2, 1);
    }
    for (let x = -((n * 77 + 39) % 130); x < W; x += 130) {
      box("#633a33", x, y, 1, h);
      for (let e of [-3, 3]) box("#704337", x + e, y + 4, 1, 1);
    }
    n++;
    y += h;
  }
  band(board, H - board, "#1b153c1a", "#1a163880");
  for (let a = 0; a < 2; a++) {
    let y = board - 20 - a * 16;
    box("#25223c", 0, y, W, 6);
    box("#9295a7", 0, y + 1, W, 3);
    box("#eddbc2", 0, y + 1, W, 1);
  }
  box("#33263e", 0, board - 9, W, 12);
  box("#9693a0", 0, board - 8, W, 8);
  box("#d5bead", 0, board - 8, W, 2);
  for (let x = X - 36 * Math.ceil(W / 72) * 2 - 36; x < W; x += 72) {
    box("#2b2841", x - 4, board - 52, 9, 53);
    box("#88889a", x - 3, board - 50, 7, 49);
    box("#ece1cb", x - 3, board - 50, 3, 49);
    box("#34304a", x - 6, board - 6, 13, 9);
    box("#aaa6ac", x - 5, board - 5, 11, 5);
    box("#eddfc9", x - 5, board - 5, 11, 1);
  }
  box("#201c34", 0, board - 52, W, 9);
  box("#a05238", 0, board - 51, W, 6);
  box("#e89856", 0, board - 51, W, 2);
  box("#713c33", 0, board - 47, W, 2);
  for (let x = X - 36 * Math.ceil(W / 72) * 2 - 36; x < W; x += 72) {
    box("#533539", x - 4, board - 52, 9, 9);
    box("#d08944", x - 3, board - 52, 7, 8);
    box("#ffe6a1", x - 2, board - 51, 5, 2);
  }
}
function prop(id, x, y, w, h) {
  const [key, bw, bh, ...rect] = props[id];
  if (!rect.length) rect.push(0, 0, art.get(key).width, art.get(key).height);
  c.drawImage(art.get(key), ...rect, r(x - (w || bw) * 0.5), r(y - (h || bh)), w || bw, h || bh);
}
function ring(x, y) {
  for (let j = -17; j <= 17; j++)
    for (let i = -17; i <= 17; i++) {
      let d = Math.hypot(i, j),
        k = Math.min(Math.abs(i), Math.abs(j)) < 5;
      if (d < 10 || d > 17) continue;
      let col =
        d < 11 || d > 16 ? "#45232a" : k ? (j > 6 ? "#ab4030" : "#fa6740") : j > 6 ? "#cdb3a7" : "#ffedce";
      box(col, x + i, y + j, 1, 1);
    }
  box("#eeb568", x - 1, y - 22, 3, 7);
}
function canopy() {
  const pillar = Math.min(119, r(W * 0.36));
  box("#281f36", X - pillar - 10, 0, pillar * 2 + 20, 13);
  for (let j = 0; j < 2 * pillar + 16; j += 12)
    box(j % 24 ? "#934345" : "#b98263", X - pillar + j - 8, 0, 12, 10);
  for (const a of [-1, 1]) {
    let x = X + pillar * a;
    box("#2c2439", x - 6, 9, 13, board);
    box("#985442", x - 4, 10, 9, board - 3);
    box("#e2965f", x - 3, 10, 2, board - 4);
    for (let y of [15, board - 61, board - 2]) {
      box("#422a37", x - 7, y, 15, 9);
      box("#cd8647", x - 6, y + 1, 13, 6);
      box("#ffd08a", x - 6, y + 1, 13, 2);
    }
  }
  for (let i = -pillar; i <= pillar; i++) {
    const y = 11 + r(13 * cos((i * pi) / (pillar * 2)));
    box("#3c2837", X + i, y, 1, 2);
    if (i % 16 === 0) {
      box("#503039", X + i - 1, y + 1, 3, 3);
      box("#ffb84e", X + i - 2, y + 4, 5, 4);
      box("#fff3ab", X + i - 1, y + 4, 3, 3);
      glow(X + i, y + 5, 12, "#ffd59080");
    }
  }
}
function doorway(x) {
  const u = x - 55;
  box("#28213d", u, 0, W - u, board + 3);
  box("#b59680", u + 3, 0, W - u, board - 2);
  for (let y = board - 5; y > 0; y -= 14) {
    box("#80646a", u + 3, y, W - u, 1);
    box("#d2b899", u + 3, y + 1, W - u, 1);
  }
  box("#6e4341", u + 4, board - 13, W - u, 12);
  box("#30243a", x - 38, board - 111, 77, 111);
  box("#d5904c", x - 35, board - 108, 71, 108);
  box("#624143", x - 30, board - 104, 61, 104);
  for (let i = -27; i <= 27; i += 7) box("#894533", x + i, board - 100, 6, 98);
  for (const [size, col] of [
    [22, "#512b31"],
    [20, "#ffca72"],
    [17, "#793e2e"],
    [15, "#fff0b8"],
  ])
    oval(x, board - 68, size, size, col);
  box("#a9663b", x - 1, board - 83, 3, 30);
  box("#a9663b", x - 15, board - 69, 31, 3);
  box("#c17845", x - 24, board - 31, 48, 23);
  box("#643632", x - 22, board - 29, 44, 19);
  box("#482837", x - 24, board - 44, 8, 11);
  box("#f9c777", x - 23, board - 43, 6, 5);
  box("#462e38", x - 37, board - 2, 74, 6);
  box("#d2a07a", x - 36, board - 2, 72, 2);
  glow(x, board - 68, 54, "#ffcd7177");
}

function lamp(x, y) {
  oval(x, y - 2, 16, 4, "#211b3659");
  prop("lamp", x, y, 25, 91);
  glow(x, y - 68, 43, "#ffb54f63");
  glow(x, y - 68, 19, "#ffe3836e");
  glow(x, y, 54, "#ffc66b44");
}
function bubble(x, y, active) {
  x = r(x);
  y = r(y + sin(seconds * 3));
  for (let n = 0; n < 2; n++) {
    let col = n ? "#fff1bc" : "#65351d",
      b = 14 - 2 * n,
      h = 8 - 2 * n;
    box(col, x - b, y - h + 2, b * 2 + 1, h * 2 - 3);
    box(col, x - b + 2, y - h, b * 2 - 3, h * 2 + 1);
    box(col, x - 3 + n, y + h, 7 - 2 * n, 4);
  }
  for (let i = -1; i < 2; i++)
    box("#733e28", x + i * 6 - 1, y - 1 - Number(active && sin(seconds * 9 - i * 2) > 0.3) * 2, 3, 3);
}

function paintSet(l) {
  if (l.backdrop) {
    const image = art.get(l.backdrop);
    const k = Math.max(W / image.width, H / image.height);
    c.drawImage(
      image,
      r((W - image.width * k) / 2),
      r((H - image.height * k) / 2),
      r(image.width * k),
      r(image.height * k),
    );
    return;
  }
  if (Object.hasOwn(sets, l.set)) return paintPixelSet(l);
  coast(seconds);
  deck();
  const span = 157;
  if (l.set === "rail") {
    ring(X - span + 30, board - 29);
    prop("bench", X + span + 64, Y - 12, 76, 44);
  }
  if (l.set === "bench") canopy();
  if (l.set === "door") doorway(X + 91);
  for (const s of [-1, 1]) {
    prop("roses", X + s * (span + 59), Y + 8);
    prop("plant", X + s * (span + 23), Y + 11);
    lamp(X + s * span + (s === 1 && l.set === "door" ? 6 : 0), Y - (s === 1 && l.set === "door" ? 3 : 7));
    prop("plant", X + s * (span - 16), Y + 48);
    prop("roses", X + s * (span + 30), Y + 56);
  }
}

function body(bundle, face, x, y, moving, phase) {
  const dir = { down: 0, left: 2, right: 4, up: 6 }[face];
  const cell = (moving ? 12 : 0) + dir + phase;
  const lift = moving ? r(Math.abs(sin(seconds * 6 * pi)) * 2) : 0;
  c.drawImage(
    art.get("actor/" + bundle),
    (cell % 5) * 64,
    Math.floor(cell / 5) * 64,
    64,
    64,
    x - 32,
    y - 61 - lift,
    64,
    64,
  );
}

// The classic trainer has no seated atlas. Use the original jacket and shoes,
// a shortened lower leg and bent knees resting over the front of the bench.
function seatedTrainer(x, y, phase) {
  const a = art.get("actor/trainer"),
    sx = phase * 64;
  c.drawImage(a, sx, 0, 64, 44, x - 32, y - 59, 64, 44);
  for (const s of [-1, 1]) {
    const knee = x + (s < 0 ? -10 : 1);
    box("#151221", knee, y - 19, 9, 12);
    box("#292831", knee + 1, y - 18, 7, 10);
    box("#4a4751", knee + 1, y - 18, 6, 2);
    box("#373840", knee + 1, y - 16, 2, 7);
    c.drawImage(a, sx + (s < 0 ? 21 : 32), 53, 11, 9, x + (s < 0 ? -12 : 1), y - 9, 11, 9);
  }
}

function smooth(n) {
  n = Math.max(0, Math.min(n, 1));
  return n * n * (3 - 2 * n);
}
// A seated sheet can move the face relative to the standing talk/eye frames.
// Only use the optional overlay when the director has aligned these sheets.
function seatedActor(l, i, sit, x, y, age, frame) {
  const phase = Math.floor(seconds * specs.sit.fps) % 2;
  c.drawImage(sit, 0, phase * 64, 64, 64, x - 32, y - 64, 64, 64);
  if (!l.faces[i]) return;
  const [dx, dy] = l.faces[i],
    id = l.actors[i];
  const tx = x - 32 + dx,
    ty = y - 64 + dy - phase;
  const speaking = i === l.talking && l.speech[Math.floor((frame - l.startFrame) / 5)] === "1";
  const reaction = (i === l.talking || (l.talking < 0 && i === 0)) && age < 1.15 && l.cue.reaction;
  const expression = reaction || ((seconds + i * 1.7) % 4.3 < 0.13 ? "blink" : null);
  const face = art.get(id + "/" + expression),
    mouth = art.get(id + "/talk");
  if (face) c.drawImage(face, 23, 64 + 22, 13, 7, tx + 23, ty + 22, 13, 7);
  if (reaction === "sad" && face) c.drawImage(face, 32, 64 + 28, 1, 3, tx + 32, ty + 28, 1, 3);
  if (mouth && speaking && Math.floor(age * 10) % 2 === 1)
    c.drawImage(mouth, 28, 64 + 29, 3, 2, tx + 28, ty + 29, 3, 2);
}
function drawActors(l, prev, age, frame) {
  const seated = l.set === "bench" || l.cue.seated;
  const cue = l.cue;
  if (cue.run) return runners(l, age, frame);
  const enter = cue.enter && age < 1.35;
  const walking = cue.walk && age < 3.1;
  const many = l.actors.length;
  const halfway = (many - 1) / 2;
  const from = prev?.scene === l.scene ? prev.distance : l.distance;
  const distance = from + (l.distance - from) * smooth(age / 0.65);
  if (seated) {
    oval(X, Y + 1, 59, 6, "#30192d69");
    prop("bench", X, Y + 3, 119, 57);
  }
  for (const [i, id] of l.actors.entries()) {
    const offset = (i - halfway) * distance;
    const shift = walking ? -92 * (1 - age / 3.1) : enter ? -43 * (1 - age / 1.35) : 0;
    const x = r(X + offset + shift + (cue.x ?? 0));
    const y = Y + (walking ? i * 3 : 0) + (enter ? r((1 - age / 1.35) * 7) : 0);
    const phase = Number((seconds + i * 1.12) % 3.8 < 0.16);
    const sit = art.get(id + "/sit");
    if (!seated || enter) oval(x, y, 19, 4, "#21183672");
    c.save();
    const facing = many === 1 || seated ? "down" : i < halfway ? "right" : "left";
    const face = cue.facing?.[i] ?? (cue.gaze === "sea" && age < 2.7 + i * 0.55 ? "up" : facing);
    if (i === l.talking) gesture(cue.gesture, age, x, y);
    const pose = cue.pose?.[i];
    if (pose && art.has(id + "/" + pose)) {
      playPose(l, i, pose, x, y);
    } else if (enter || walking) body(id, "right", x, y, true, Math.floor(6 * seconds + i) % 2);
    else if (seated && sit) seatedActor(l, i, sit, x, y - 3, age, frame);
    else if (seated && id === "trainer") seatedTrainer(x, y - 3, phase);
    else {
      const speech =
        i === l.talking &&
        (l.speech[Math.floor((frame - l.startFrame) / 5)] === "1" || (l.silenceMs && age < 1.5));
      const pose =
        age < 1.1 && (i === l.talking || (l.talking === -1 && !i)) && cue.reaction
          ? cue.reaction
          : speech
            ? "talk"
            : phase
              ? "blink"
              : null;
      if (face === "down" && pose && art.has(id + "/" + pose)) playPose(l, i, pose, x, y);
      else body(id, face, x, y, false, phase);
    }
    if (l.clothes[i]) clothes(c, l.clothes[i], x, y, enter || walking ? "right" : face, seated && !enter);
    if (cue.item && (cue.holder ?? 0) === i) handProp(cue.item, x, y, face);
    c.restore();
    if (i === l.talking && cue.bubble !== false && !l.silenceMs) {
      const level = l.speech[Math.floor((frame - l.startFrame) / 5)];
      bubble(x, y - 71, level === "1");
    }
  }
}

function framePng(i, frame) {
  const l = lines[i],
    prev = lines[i - 1],
    next = lines[i + 1];
  seconds = frame / 60;
  const age = (frame - l.startFrame) / 60;
  c.save();
  if (l.cue.close) {
    c.translate(X, Y);
    c.scale(1.125, 1.125);
    c.translate(-X, -Y);
  }
  paintSet(l);
  drawActors(l, prev, age, frame);
  if (Object.hasOwn(sets, l.set)) paintFront(l, age);
  c.restore();
  const fadeIn = prev && prev.scene !== l.scene ? 1 - smooth(age / 0.5) : 0;
  const fadeOut = next && next.scene !== l.scene ? 1 - smooth((l.endFrame - frame) / 24) : 0;
  const fade = 0.81 * Math.max(fadeIn, fadeOut);
  if (fade > 0) box("rgba(11,16,44," + fade + ")", 0, 0, W, H);
  return canvas.toDataURL().split(",")[1];
}
function renderBatch({ index, start, count }) {
  return Array.from({ length: count }, (_, n) => {
    const f = start + n;
    while (f >= lines[index].endFrame) index++;
    return framePng(index, f);
  });
}
