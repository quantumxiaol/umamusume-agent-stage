// Hand-drawn 32 px pixel patterns scaled to Chibi Weaver's 64 px cells.
// Reuse only the existing frame layout and playback metadata.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const root = "content/characters/";
const meta = (key) => JSON.parse(readFileSync(root + "trainer/" + key + ".json", "utf8"));
const atlas = meta("atlas");
const palette = {
  x: "312235", d: "462839", h: "653840", H: "91504a", l: "c67c63",
  s: "ffdbb0", t: "dc8f77", a: "ff9f89", e: "32736f", w: "fff8e6",
  c: "d7dcec", g: "8692b1", v: "313b5a", b: "525b77", y: "ffcb53", r: "bd3955", p: "65c5b1",
};

for (const woman of [false, true]) {
  const key = woman ? "trainer-woman" : "trainer-man";
  const dir = root + key;
  mkdirSync(dir, { recursive: true });
  const pixels = Buffer.alloc(320 * 256 * 4);
  const ink = Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, Buffer.from(v+"ff","hex")]));
  if (!woman) Object.assign(ink, { d: ink.x, h: ink.v, H: ink.b, l: ink.g, e: ink.H });
  for (const [name, { frame }] of Object.entries(atlas.frames)) {
    const [state, face, phase] = name.split("/");
    const walk = state === "walk", blink = state === "idle" && phase === "001";
    const step = walk ? (phase === "000" ? -1 : 1) : 0;
    const side = face === "left" || face === "right", back = face === "up";
    function fill(x, y, w, h, color) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        const offset = (frame.y + j*2)*320 + frame.x + (face === "right" ? 31-i : i)*2;
        for (const delta of [0,1,320,321]) ink[color].copy(pixels, (offset+delta)*4);
      }
    }
    function pattern(x, y, lines) {
      lines.forEach((s,j) => [...s].forEach((c,i) => { if (ink[c]) fill(x+i,y+j,1,1,c); }));
    }
    const top = walk ? 0 : 1;
    if (woman && side) pattern(20,5+top,[
      "..xxxx","xxrrHHx","xrHHhhhx","xyhllHhx","xrHHhhhx","xxhhdhhx","..xddhhx",
      "...xhhHx","...xhhHx","...xhhhx","...xhhHx","..xhhhxx","..xhdx","..xx",
    ]);
    // Shoes, trouser creases and the near leg swap on the two strides.
    for (const i of [-1,1]) {
      const x = 14 + (side ? (1+Math.abs(step)*2)*i : 2*i);
      const lift = step === i ? 1 : 0;
      fill(x,22-lift,4,9,"x");
      fill(x+1,23-lift,2,6,woman?"v":i===1?"b":"v");
      fill(x+1,29-lift,2,1,"h");
      if (side || i===-1) fill(x-1,29-lift,1,2,"x");
      else fill(x+4,29-lift,1,2,"x");
    }
    if (side) {
      pattern(11,13+top,["..xxxxxx",".xcsscgx","xwwccwgcx","xwcwwwcgx","xcwwwccgx","xwwwwccgx","xcwwcccgx",
        "xgxxggxxx","xcwwcccgx","xcwwcccgx","xcccggggx","xxxxxxxxx"]);
      pattern(14+step*2,15+top,[".xxx","xwwcx","xwwcx","xwccx","xwccx","xgggx","xvvyx","xtssx",".xxx"]);
    } else {
      pattern(10,13+top,["..xxxxxxxx..",".xwwcsscwwx.","xwwcwrrwcwwx","xwcwcvrwcwcx","xwcwcvrwcwcx",
        "xwcwwvvcwwcx","xwcwyvvcwwcx","xgcwwvvcwwgx","xvxxvvvvxxvx","xsxcwbbwcxsx",".xxcwvvwcxx.","..xggxxggx..","..xxx..xxx.."]);
      if (back) {
        fill(12,15+top,8,7,"c");
        fill(13,15+top,6,5,"w");
        fill(12,20+top,8,1,"g");
        fill(13,22+top,6,2,"c");
      } else {
        fill(18,17+top,2,1,"y");
        if (woman) {
          fill(13,16+top,6,2,"r");
          fill(15,16+top,2,1,"y");
          fill(13,22+top,6,2,"v");
        }
      }
      if (walk) fill(10+(step>0?10:0),20+top,2,2,"s");
    }
    if (side) {
      pattern(8,top,["......xxxxxx","....xxHHHHhhxx","...xHHHHHhhhhdx","..xHHllHHHhhhdx",".xxHlHHHHHhhhhdx",
        ".xHHHhhHHhhhhhxx","xHHhhthhHHhhhdx","xxhtsshhhtshhdx",".xstssshhstdhxx","..xsssshhtshdx",
        ".xssasssshddx","..xssssssddx","..xssssstxx","...xxxxxx"]);
      pattern(11,8+top,blink?["...","xx."]:["xxx","xw.","xe."]);
    } else {
      pattern(8,top,[".....xxxxxx","...xxHHHHhhxx","..xHHHHHHhhhxx",".xHHHllHHHHhhxx",".xHlHHhhHHHhhhx",
        "xHHHhhhtthHhhhdx","xHHhhttsssthHhdx","xhhstssssstshhdx","xhssssssssssshdx","xtsssssssssssstx",
        ".xtsasssssssasx",".xxssssssssssxx","...xtssrrsstx","....xxssssxx","......xxxx"]);
      for (const x of [11,18]) pattern(x,8+top,blink?["sss","xxx","sss"]:["xxx","xwe","xex"]);
      if (back) pattern(8,5+top,["xHHHHHHHHHhhhhdx","xHHHhhHHHhhhhhdx","xhhhhhhhhhhhhhdx",
        "xhhhhhdhhhhhdhdx","xhdhhhdhhhdhhdxx",".xdhhddddhhdddx",".xxddhhddhddxx","...xdddddddx","....xxxxxxx"]);
      if (woman && back) pattern(13,6+top,["xxrrxx","xryyrx","xxhhxx","xHHhhx","xHlHhhx",
        "xHHHhhx","xhhhhdx","xhhhdx","xhhhdx","xhhhdx","xhhdx",".xhdx","..xx"]);
      if (woman && !back) pattern(20,5+top,[".rrx","ryyr",".rrx",".xhx",".xhx",".xhx",".xhx",".xx"]);
      if (!woman) pattern(9,top,[".x...x","..xHHx",".xHHHx","xHHHHx"]);
    }
  }
  const actor = { ...meta("actor"), actor_id: key, display_name: woman ? "女训练员" : "男训练员", outfit_id: key };
  for (const [file, value] of Object.entries({ actor, atlas }))
    writeFileSync(dir + "/" + file + ".json", JSON.stringify(value, null, 2)+"\n");
  await sharp(pixels, { raw: { width: 320, height: 256, channels: 4 } }).png().toFile(dir + "/atlas.png");
}
