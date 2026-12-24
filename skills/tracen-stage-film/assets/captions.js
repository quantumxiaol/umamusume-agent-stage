// The dialogue layer is rendered at delivery resolution. It has no player DOM.
const card = document.createElement("canvas");
card.width = 3072;
card.height = 552;
const p = card.getContext("2d", { willReadFrequently: true });
const chinese = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const japanese = '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif';

function rect(x, y, w, h, rad, color) {
  p.fillStyle = color;
  p.beginPath();
  p.roundRect(x, y, w, h, rad);
  p.fill();
}
function wrap(text, width) {
  const result = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const letters = Array.from(paragraph.trim());
    while (letters.length) {
      let n = letters.length;
      while (n > 0 && p.measureText(letters.slice(0, n).join("")).width > width) n--;
      if (!n) throw Error("无法排版字幕");
      if (n < letters.length) {
        n = Math.min(n, Math.ceil(letters.length / Math.ceil(letters.length / n)));
        const earlier = Math.floor(n * 0.74);
        for (let j = n; j >= earlier; j--) {
          if (/[，、。！？…！？,.!? ]/u.test(letters[j - 1])) {
            n = j;
            break;
          }
        }
        while (
          n > 1 &&
          (/[‘“《「『（【]/u.test(letters[n - 1]) ||
            /[。，、”’」』】）！？，….,?!ぁぃぇぉっゃょゅー]/u.test(letters[n]))
        )
          n--;
      }
      result.push(letters.splice(0, n).join(""));
    }
  }
  return result;
}
function typeset(l) {
  const visible = !!(l.speaker || l.offstage);
  const left = visible ? 542 : 124;
  const width = card.width - left - (visible ? 94 : 124);
  for (let size = 72; size >= 48; size -= 2) {
    const ja = r(size * 0.8);
    const zhFont = "700 " + size + "px " + chinese;
    const jaFont = "500 " + ja + "px " + japanese;
    p.font = zhFont;
    const top = wrap(l.zh, width);
    p.font = jaFont;
    const bottom = wrap(l.ja, width);
    const lineZh = r(size * 1.36),
      lineJa = r(ja * 1.36);
    const height = top.length * lineZh + bottom.length * lineJa + 22;
    if (height > 425) continue;
    p.textAlign = visible ? "left" : "center";
    p.textBaseline = "middle";
    let y = (534 - height) / 2;
    for (const [rows, color, font, leading] of [
      [top, "#572b1e", zhFont, lineZh],
      [bottom, "#8b492c", jaFont, lineJa],
    ]) {
      p.fillStyle = color;
      p.font = font;
      for (const row of rows) {
        p.fillText(row, visible ? left : 1536, r(y + leading / 2));
        y += leading;
      }
      y += 22;
    }
    return;
  }
  throw Error(l.id + " 双语字幕太长，请按语义拆句");
}
function portrait(l, pose) {
  const [motion, n] = pose.split(":");
  const img = art.get(l.speaker + "/" + motion);
  rect(76, 48, 392, 438, 24, "#90411e");
  rect(85, 57, 374, 350, 16, "#fff9de");
  const fill = p.createLinearGradient(0, 60, 0, 405);
  fill.addColorStop(0, "#fff8cf");
  fill.addColorStop(1, "#ffd285");
  rect(93, 65, 358, 341, 10, fill);
  p.save();
  p.imageSmoothingEnabled = false;
  if (l.offstage) microphone();
  else if (img) p.drawImage(img, 0, Number(n) * 64, 64, 64, 102, 66, 340, 340);
  else p.drawImage(art.get("actor/" + l.speaker), Number(n) * 64, 0, 64, 64, 102, 66, 340, 340);
  if (l.costume) {
    p.translate(102, 66);
    p.scale(340 / 64, 340 / 64);
    clothes(p, l.costume, 32, 61, "down", false);
  }
  p.restore();
  rect(76, 396, 392, 67, 0, "#90411e");
  p.textAlign = "center";
  p.textBaseline = "middle";
  let size = 50;
  do {
    p.font = "700 " + size + "px " + chinese;
    size -= 2;
  } while (size >= 26 && p.measureText(l.offstage ?? l.label).width > 356);
  if (p.measureText(l.offstage ?? l.label).width > 356) throw Error(l.id + " 显示名太长");
  p.fillStyle = "#fff4cd";
  p.fillText(l.offstage ?? l.label, 272, 439);
}
function cardPng(index, pose) {
  const l = lines[index];
  p.clearRect(0, 0, 3072, 552);
  rect(0, 18, 3072, 534, 39, "#391c12cc");
  rect(0, 7, 3072, 534, 38, "#a65525");
  rect(0, 0, 3072, 531, 38, "#6c331b");
  rect(12, 12, 3048, 507, 29, "#e59a48");
  rect(20, 20, 3032, 491, 21, "#fff9da");
  const fill = p.createLinearGradient(0, 20, 0, 510);
  fill.addColorStop(0, "#fff1c7");
  fill.addColorStop(1, "#ffebbc");
  rect(28, 28, 3016, 475, 15, fill);
  if (l.speaker || l.offstage) portrait(l, pose);
  typeset(l);
  return card.toDataURL().split(",")[1];
}
