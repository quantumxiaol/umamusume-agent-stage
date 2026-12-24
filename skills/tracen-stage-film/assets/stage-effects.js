// Effects use only cue time or the output clock. No wall time or random IO.
function microphone() {
  p.save();
  p.translate(273, 221);
  p.scale(8, 8);
  const sq = (col, x, y, w, h) => {
    p.fillStyle = col;
    p.fillRect(x, y, w, h);
  };
  for (let side of [-1, 1]) {
    for (let j = 0; j < 8; j++) sq("#d28947", r(side * (11 + sin((j * pi) / 7) * 2)), -9 + j * 2, 1, 2);
    for (let j = 0; j < 5; j++) sq("#8e4a32", r(side * (8 + sin((j * pi) / 4) * 1.6)), -6 + j * 2, 1, 2);
  }
  sq("#653938", -1, 6, 3, 9);
  sq("#653938", -6, 14, 13, 2);
  sq("#653938", -5, -11, 11, 15);
  sq("#653938", -3, -13, 7, 19);
  sq("#4a7786", -4, -10, 9, 13);
  sq("#f4b657", -3, -11, 7, 6);
  for (let j = -9; j < 1; j += 3) sq("#684137", -4, j, 9, 1);
  p.restore();
}
function playPose(l, i, key, x, y) {
  const spec = specs[key],
    phase = Math.floor(seconds * spec.fps) % spec.frame_count;
  c.drawImage(art.get(l.actors[i] + "/" + key), 0, phase * 64, 64, 64, x - 32, y - 61, 64, 64);
}
function gesture(g, age, x, y) {
  if (!g) return;
  const t = (age * 1000 - (g.startMs ?? 0)) / (g.durationMs || 650);
  if (t < 0 || t > 1) return;
  if (g.type === "jump") c.translate(0, -r(4 * t * (1 - t) * 12));
  if (g.type === "nod") c.translate(0, r(Math.sin(t * 2 * pi) ** 2 * 3));
  if (g.type === "tilt") {
    c.translate(x, y);
    c.rotate(sin(t * pi) * (g.direction === "left" ? -0.105 : 0.105));
    c.translate(-x, -y);
  }
}
// Small cloth details are drawn over the torso in both the world and the
// speaking portrait. Keep the authored hair, ears, face, hands and footwear.
function clothes(ctx, look, x, y, face, sitting) {
  if (face === "up") return;
  const side = face === "right" ? 1 : face === "left" ? -1 : 0;
  const mid = x + (side ? side * 5 : -1),
    top = y - 28 + (sitting ? 3 : 0),
    w = side ? 4 : 6;
  const dot = (col, dx, dy, u = 1, v = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(mid + dx, top + dy, u, v);
  };
  if (look === "track" || look === "violet") {
    const dark = look === "track" ? "#90233d" : "#412679",
      accent = look === "track" ? "#d62f48" : "#7144bf";
    dot(dark, -w, 1, w * 2 + 1, 13);
    dot("#fffbef", -w + 1, 1, w * 2 - 1, 8);
    dot(accent, -w, 4, w * 2 + 1, 2);
    dot("#806583", side * 2, 0, 1, 9);
    dot(accent, -w + 1, 10, w * 2 - 1, 3);
    dot(plain, -w + 2, 9, 1, 4);
    dot(dark, 0, 11, 1, 3);
    return;
  }
  if (look === "gingham") {
    for (let j = 0; j < 14; j++) {
      const radius = w + (j > 8 ? r((j - 7) / 2) : 0);
      dot("#86412d", -radius, j, radius * 2 + 1);
      dot(j % 4 === 0 ? "#ffd375" : "#ef994a", -radius + 1, j, radius * 2 - 1);
      for (let u = -radius + 2; u < radius; u++) if (u % 4 === 0) dot(j % 4 === 0 ? "#fff9bd" : "#ffcb60", u, j);
    }
    dot("#9e4b2a", -w, 6, 2 * w + 1, 1);
    dot("#fffbef", -1, 0, 3, 2);
    dot("#8e4236", 0, 2, 1, 3);
  }
  if (look === "yukata") {
    const hem = sitting ? 14 : 24;
    for (let j = 0; j < hem; j++) {
      const radius = w + (j > 10 ? 2 : 0);
      dot("#956245", -radius - 1, j, radius * 2 + 3);
      dot(j === hem - 1 ? "#df9871" : "#fff0c9", -radius, j, 2 * radius + 1);
      dot("#eebb85", r(w * (1 - j / 12)), j);
      if (j % 6 === 1) {
        let v = Math.min(w - 1, (j % 5) - 2);
        dot("#ee7540", v - 1, j, 3);
        dot("#ee7540", v, j - 1, 1, 3);
        dot("#ffcb37", v, j);
      }
    }
    dot("#aa3e32", -w, 6, w * 2 + 1, 5);
    dot("#ee6341", -w, 7, w * 2 + 1, 2);
    dot("#ffce61", -w, 8, w * 2 + 1);
  }
}
function ice(x, y, count) {
  for (let i = 0; i < 12; i++) {
    const w = 5 - r(i * 0.41);
    box("#60383e", x - w, y - 11 + i, w * 2 + 1, 1);
    box(i % 3 ? "#ffa84f" : "#c86836", x - w + 1, y - 11 + i, Math.max(1, 2 * w - 1), 1);
  }
  for (let i = 0; i < count; i++) {
    const h = y - 13 - 7 * i;
    oval(x, h, 6, 5, "#623345");
    oval(x, h, 5, 4, ["#925045", "#ff91a0", "#fff2be", "#ffc550"][i]);
    box("#fffadb", x - 3, h - 2, 3, 1);
    box("#fffadb", x - 3, h - 1, 1, 1);
  }
}
function handProp(item, x, y, face) {
  const reach = ["three", "four", "sundae"].includes(item) ? 21 : 13;
  const oldX = x;
  x += face === "left" ? -reach : reach;
  y -= 14;
  if (reach > 13) {
    const u = face === "left" ? -1 : 1;
    line(oldX + u * 9, y - 1, x, y - 3, "#694035", 4);
    line(oldX + u * 9 + 1, y - 1, x, y - 3, plain, 2);
    oval(x + 1, y - 2, 2, 2, "#ffd0a4");
  }
  if (item === "four" || item === "three" || item === "sundae")
    ice(x, y + 2, item === "three" ? 3 : item === "four" ? 4 : 2);
  if (item === "lipstick") {
    bevel(x - 2, y - 16, 5, 9, "#c7425e", gold);
    box("#ff6281", x - 1, y - 19, 3, 4);
    glint(x + 3, y - 18, 1, plain);
  }
  if (item === "cake") {
    bevel(x - 5, y - 6, 11, 7, "#c96c48", "#733c3b");
    oval(x, y - 8, 6, 3, "#fef4d8");
    oval(x, y - 11, 2, 2, "#f15a60");
  }
  if (item === "can") bevel(x - 3, y - 8, 7, 10, "#8e3348", plain);
}
function movingTrack(l, age) {
  seed = 3905;
  for (let i = 0; i < 240; i++) {
    const y = 129 + rand() * 80;
    let x = (rand() * 520 - seconds * (105 + (y - 124) * 1.4)) % 520;
    if (x < 0) x += 520;
    box(i % 6 ? "#fff69b9b" : "#52713e89", x - 20, y, 4 + rand() * 16, 1);
  }

  if (l.cue.finish) finishLine(l, age, false);
}
function finishLine(l, age, front) {
  const t = age / ((l.endFrame - l.startFrame) / 60);
  const x = 242 - 940 * (t - 0.83);
  if (x < -38 || x > 518) return;
  if (front) {
    for (let j = 0; j < 7; j++) bevel(x + 7, 179 + j * 7, 8, 8, j % 2 ? plain : "#e44e44", "#f8aa88");
  } else {
    line(x - 5, 119, x + 12, 224, "#fffacf", 4);
    for (let j = 0; j < 12; j++) box(j % 2 ? plain : "#dd4045", x - 10, 48 + 6 * j, 9, 6);
    bevel(x - 27, 35, 47, 16, "#b53745", plain);
    placard("GOAL", x - 4, 47);
  }
}
function runners(l, age, frame) {
  const t = smooth(age / ((l.endFrame - l.startFrame) / 60));
  // Draw the far lane first so the near runner can pass in front.
  for (let i = l.actors.length - 1; i >= 0; i--) {
    const [u, v] = l.cue.run[i],
      x = r(u + (v - u) * t + sin(seconds * 3 + i) * 1.8);
    const y = Y + 6 - i * 18;
    const n = Math.floor(seconds * specs.run.fps + i * 1.7) % 4;
    oval(x - 4, y, 20, 3, "#12263556");
    for (let k = 0; k < 5; k++)
      box("#fff5c4ac", x - 13 - ((frame + 6 * k) % 35), y - ((frame + 6 * k) % 9), 3, 1);
    c.drawImage(art.get(l.actors[i] + "/run"), 128, n * 64, 64, 64, x - 32, y - 61, 64, 64);
    if (l.clothes[i]) clothes(c, l.clothes[i], x - 3, y, "right", false);
  }
}
function snowfall() {
  seed = 3257;
  for (let i = 0; i < 98; i++) {
    const x = rand() * 480 + sin(seconds + rand() * 60) * 5,
      y = (rand() * 289 + seconds * (8 + rand() * 20)) % 289;
    box("#fffaffcd", x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  }
}
function windowSnow() {
  c.save();
  c.beginPath();
  c.rect(147, 23, 186, 91);
  c.clip();
  snowfall();
  c.restore();
}
function jet(l, age) {
  const lift = !!l.cue.takeoff;
  const q = lift ? Math.max(0, Math.min(1, age / ((l.endFrame - l.startFrame) / 60))) : (seconds % 25) / 25;
  const x = lift ? 68 + q * 388 : -75 + 630 * q,
    y = lift ? 103 - 93 * q * q : 101;
  if (lift) for (let j = 0; j < 22; j++) box("#ffebaf6e", x - 40 - j * 4, y + 3 + j * 1.4, 5, 1);
  c.save();
  c.translate(r(x), r(y));
  if (lift) c.rotate(-q * 0.41);
  if (seconds % 1.15 < 0.2) glint(-32, -12, 1, "#ff4a42");
  for (let k = 0; k < 14; k++) box("#19649a", -37 + r(k * 0.5), -14 + k, 7 + k, 1);
  oval(0, 0, 39, 8, "#5e7591");
  oval(1, -2, 38, 8, "#f5faf2");
  oval(23, -4, 14, 7, "#fffdea");
  box("#4b9ec5", -27, 2, 58, 2);
  box("#204e75", 26, -3, 10, 2);
  for (let j = 0; j < 8; j++) box("#3f6382", j * 4 - 17, -2, 2, 2);
  for (let i = 0; i < 12; i++) box(i === 11 ? "#2b6899" : "#bacbd6", 1 - 2 * i, 2 + i, 10 - r(0.5 * i), 1);
  oval(6, 7, 7, 3, "#547394");
  oval(7, 6, 7, 2, "#f4ece5");
  box("#26405b", 12, 5, 2, 4);
  c.restore();
}
function paperPlane(l, age) {
  if (!l.cue.paper) return;
  const t = Math.min(age / 3.4, 1);
  const x = 107 + t * 206,
    y = 109 - sin(t * pi) * 60;
  for (let j = 0; j < 8; j++) box(j > 4 ? "#899cc0" : plain, x + j, y + j, 24 - j * 3, 1);
}
function waters() {
  seed = 4549;
  for (let i = 0; i < 164; i++) {
    const x = rand() * W,
      y = rand() * 42 + 85;
    box("#ffe4a8a2", x + sin(seconds * 1.5 + y) * 3, y, 1 + rand() * 7, 1);
  }
  for (let x = 0; x < W; x += 3) box("#fff2ccba", x, 134 + sin(seconds * 2 + x * 0.04) * 2, 3, 1);
}
function fireworks(l, age) {
  const t = l.cue.burst ? age + 0.3 : seconds;
  for (let i = 0; i < 4; i++) {
    const a = (t + i * 1.71) % 4.7;
    if (a > 2.05) continue;
    const color = ["#ffcd5c", "#fb8184", "#74ffe0", "#ffbc80"][i];
    const x = [146, 359, 48, 267][i],
      y = [41, 30, 51, 34][i];
    if (a < 0.46) {
      glint(x, y + 85 - 185 * a, 2, plain);
      continue;
    }
    const q = (a - 0.46) / 1.59;
    c.save();
    c.globalAlpha = 1 - q * q;
    glow(x, y, 58, color + "77");
    for (let k = 0; k < 40; k++) {
      const angle = (k * pi) / 20 + i;
      for (let j = 0; j < 4; j++) {
        const z = (1 - (1 - q) ** 3) * (k % 2 ? 47 : 27) * (1 - j * 0.09);
        box(j ? color : plain, x + cos(angle) * z, y + sin(angle) * z + 21 * q * q, j ? 1 : 2, j ? 1 : 2);
      }
    }
    for (let k = 0; k < 12; k++) box(color, x + sin(k * 7 + t) * 10, 87 + k * 3, 3 + (k % 4), 1);
    c.restore();
  }
}
function lightsOn() {
  for (let x of [44, 436]) {
    glow(x, 85, 43, "#ffab499a");
    glow(x, 155, 44, "#ffab4957");
  }
}
function sparks() {
  seed = 1028;
  for (let k = 0; k < 61; k++) {
    const x = rand() * W,
      y = rand() * 88;
    if (sin(seconds * 2 + k * 1.34) > 0.92) glint(x, y, 1, plain);
  }
}
function raffle(l, age) {
  if (!l.cue.roll) return;
  const x = 93 + 18 * sin(age * 9),
    y = 87 + 18 * cos(age * 9);
  line(93, 87, x, y, "#ffdb88", 3);
  oval(x, y, 3, 3, "#bf3030");
  if (age > 2) {
    oval(118, 111, 4, 4, gold);
    glint(117, 109, 2, plain);
    glow(118, 111, 15, "#ffcc6899");
  }
}
function cheers() {
  seed = 19754;
  for (let j = 0; j < 32; j++) {
    const x = rand() * 480,
      y = 49 + rand() * 56 + 5 * sin(seconds * 6 + j);
    box("#513952", x, y, 1, 11);
    box(j % 2 ? plain : "#f2734c", x, y, 6, 5);
  }
}
function petals() {
  seed = 123;
  for (let i = 0; i < 32; i++) {
    const x = (rand() * W + seconds * 16) % W,
      y = (rand() * 280 + seconds * (10 + rand() * 12)) % 280;
    box("#fff3f0da", x + sin(y / 7) * 5, y, 2, 1);
    box("#ffabc5", x + 1 + sin(y / 7) * 5, y + 1, 2, 1);
  }
}
function replay(l) {
  bevel(88, 73, 76, 47, "#333251", "#cda777");
  bevel(114, 119, 23, 15, "#4d3358", gold);
  box("#31203a", 97, 132, 57, 3);
  box("#152434", 92, 78, 68, 35);
  if (l.cue.powerOff) return;
  box("#5f98dd", 92, 78, 68, 20);
  box("#6b9537", 92, 98, 68, 15);
  for (let x = 0; x < 70; x += 18) box(plain, 93 + ((x + 60 - (r(seconds * 50) % 60)) % 60), 94, 1, 9);
  box(plain, 92, 94, 68, 1);
  const img = art.get(l.cue.replayActor + "/run");
  if (img) c.drawImage(img, 128, (Math.floor(seconds * 10) % 4) * 64, 64, 64, 111, 82, 27, 27);
  glow(123, 90, 32, "#cbdacc4a");
}
const effects = {
  snowfall,
  windowSnow,
  replay,
  jet,
  paperPlane,
  waters,
  fireworks,
  lightsOn,
  sparks,
  raffle,
  cheers,
  petals,
};
