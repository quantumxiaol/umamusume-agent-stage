import { readdirSync, readFileSync, existsSync, openSync, writeSync, closeSync, realpathSync } from "node:fs";
import { resolve, dirname, basename, extname, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { root, stageModule } from "./stage.mjs";

export { root };
const { cuts } = stageModule("./src/art/sprites.ts");
export const json = (file) => JSON.parse(readFileSync(file, "utf8"));
export const FPS = 60,
  RATE = 48000,
  STEP = RATE / FPS;
const roster = {
  ...json(resolve(root, "src/game/students.json")),
  ...json(resolve(root, "src/game/staff.json")),
  trainer: "训练员",
};
const specs = json(resolve(root, "src/art/motions.json"));
const slug = (s) => s.toLowerCase().replace(/[._ -]+/g, "-");
const nonempty = (v) => typeof v === "string" && v.trim().length > 0;
export function check(ok, message) {
  if (!ok) throw Error(message);
}

// Even when invoked via the installed skill in another project, keep
// untracked video and caches in the Stage workspace.
export function outputPath(scriptPath, projectId, options = {}) {
  if (options.out) return resolve(options.out);
  const stem = basename(scriptPath).replace(/(_script)?\.json$/i, "");
  const component = (s) =>
    String(s)
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, "-");
  const name = /^script$/i.test(stem)
    ? slug(component(projectId || basename(dirname(scriptPath))))
    : component(stem);
  const range = options.reel
    ? "-reel"
    : options.from || options.to
      ? "_" + component(options.from || "first") + "-" + component(options.to || "last")
      : "";
  return resolve(root, "outputs", name + (/(?:^|[_-])4k60$/i.test(name) ? "" : "_4k60") + range + ".mp4");
}
export function assetRoot(file) {
  const parent = dirname(resolve(file));
  for (let cursor = parent; cursor !== dirname(cursor); cursor = dirname(cursor)) {
    if (basename(cursor) === "draft") return dirname(cursor);
  }
  return parent;
}

// Production plans live outside the distributable skill, even for copied installs.
export function choosePlan(script, explicitPath, directory = resolve(root, "draft/films/plans")) {
  if (explicitPath) return json(resolve(explicitPath));
  if (!script.projectId || !existsSync(directory)) return {};
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".stage.json")) continue;
    const plan = json(resolve(directory, entry.name));
    if (plan.projectId === script.projectId) return plan;
  }
  return {};
}

// Match director.flatten_lines. An explicit line override wins over its scene.
export function flatten(script) {
  const list = Array.isArray(script.lines)
    ? script.lines
    : (script.scenes ?? []).flatMap((s, index) =>
        s.lines.map((l) => ({
          sceneId: s.sceneId ?? s.id ?? "scene-" + (index + 1),
          background: s.background,
          characters: s.characters,
          ...l,
        })),
      );
  check(list.length, "剧本没有台词");
  const ids = new Set();
  return list.map((l, i) => {
    check(nonempty(l.id) && !ids.has(l.id), "台词 ID 缺失或重复，第 " + (i + 1) + " 句 " + l.id);
    ids.add(l.id);
    check(nonempty(l.subtitleZh) && nonempty(l.subtitleJa), l.id + " 缺少中日双语字幕");
    check(l.type === "narration" || l.type === "dialogue", l.id + " 台词类型无效");
    return { ...l, sceneId: l.sceneId || l.background || "default" };
  });
}

export function localFile(base, file, label) {
  check(nonempty(file), label + " 路径为空");
  const path = resolve(base, file);
  check(
    path.startsWith(resolve(base) + sep) &&
      existsSync(path) &&
      realpathSync(path).startsWith(realpathSync(base) + sep),
    label + " 本机文件缺失或超出素材目录 " + file,
  );
  return path;
}
function dataUrl(file) {
  const mime = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp" }[extname(file).toLowerCase()];
  check(mime, "不支持的图片 " + file);
  return "data:image/" + mime + ";base64," + readFileSync(file).toString("base64");
}

function validateDirection(id, cue, bundles, pictures) {
  // Short lists apply to the first actors. A null slot leaves that actor at its default.
  for (const field of ["facing", "pose"]) {
    const list = cue[field];
    if (list === undefined) continue;
    check(
      Array.isArray(list) && list.length <= bundles.length,
      id + " " + field + " 必须按演员顺序填写数组，长度不能超过在场人数",
    );
    list.forEach((value, i) => {
      if (value === null) return;
      const location = id + " " + field + "[" + i + "]";
      if (field === "facing") check(["down", "left", "right", "up"].includes(value), location + " 朝向无效");
      else {
        const spec = nonempty(value) && Object.hasOwn(specs, value) && specs[value];
        check(
          spec && value !== "sleep" && spec.directions.length === 1 && spec.directions[0] === "down",
          location + " 需要单列正面动作，奔跑请使用 run",
        );
        check(pictures[bundles[i] + "/" + value], location + " 缺少动作图集 " + bundles[i] + "/" + value);
      }
    });
  }
  if (cue.item !== undefined || cue.holder !== undefined) {
    check(["four", "three", "sundae", "lipstick", "cake", "can"].includes(cue.item), id + " item 手持道具无效");
    const holder = cue.holder === undefined ? 0 : cue.holder;
    check(
      Number.isInteger(holder) && holder >= 0 && holder < bundles.length,
      id + " holder 必须是从 0 开始的在场演员下标",
    );
  }
}

export function prepare(script, plan, base, { from, to, reel } = {}) {
  const lines = flatten(script);
  if (plan.projectId) check(plan.projectId === script.projectId, "剧本与演出方案的 projectId 不一致");
  for (const id of Object.keys(plan.cues ?? {}))
    check(
      lines.some((l) => l.id === id),
      "演出引用了未知台词 " + id,
    );
  for (const id of Object.keys(plan.scenes ?? {}))
    check(
      lines.some((l) => l.sceneId === id),
      "演出引用了未知场景 " + id,
    );
  const shots = (plan.shots ?? []).map(({ startLineId, endLineId, ...cue }) => {
    const first = lines.findIndex((l) => l.id === startLineId),
      last = lines.findIndex((l) => l.id === endLineId);
    check(first >= 0 && last >= first, "镜头范围无效 " + startLineId + " 至 " + endLineId);
    return { first, last, cue };
  });
  const first = from ? lines.findIndex((l) => l.id === from) : 0;
  const last = to ? lines.findIndex((l) => l.id === to) : lines.length - 1;
  check(first >= 0 && last >= first, "片段台词范围无效 " + (from ?? "开头") + " 至 " + (to ?? "结尾"));
  const catalogFile = resolve(base, "scripts/background_catalog.json");
  const catalog = existsSync(catalogFile) ? json(catalogFile) : {};
  const pictures = { props: dataUrl(resolve(root, "content/scenery/props.webp")) };
  const locations = new Map();
  const props = {};
  const source = {
    stage: "town",
    shops: "town",
    dorms: "town",
    station: "fuchu",
    park: "fuchu",
    bridge: "fuchu",
  };
  function loadProp(key) {
    check(Object.hasOwn(cuts, key), "未知像素素材 " + key);
    const [sheet, ...crop] = cuts[key];
    const name = source[sheet] ?? sheet;
    props[key] = [name, ...crop];
    pictures[name] ??= dataUrl(resolve(root, "content/scenery", name + ".webp"));
  }
  ["bench", "plant", "lamp", "roses"].forEach(loadProp);
  const sets = plan.sets ?? {};
  for (const [name, set] of Object.entries(sets)) {
    check(
      !["rail", "bench", "door", "backdrop"].includes(name) && Array.isArray(set.layers) && set.layers.length,
      name + " 布景未指定图层或与内置名称冲突",
    );
    check(["day", "dusk", "night", "snow", undefined].includes(set.light), name + " 未知光线");
    for (const part of [...set.layers, ...(set.foreground ?? [])]) {
      if (part?.prop) loadProp(part.prop);
    }
  }
  const cast = new Set();
  function actor(id, lineId, outfits) {
    check(nonempty(id), lineId + " 缺少演员 ID");

    const key = slug(id);
    check(/^[a-z0-9-]+$/.test(key) || Object.hasOwn(outfits, id), lineId + " 请为 " + id + " 指定 cast");
    const bundle = Object.hasOwn(outfits, id)
      ? outfits[id]
      : existsSync(resolve(root, "content/characters", key + "-uniform", "atlas.png"))
        ? key + "-uniform"
        : key;
    check(typeof bundle === "string" && /^[a-z0-9-]+$/.test(bundle), lineId + " 无效角色 " + id);
    if (cast.has(bundle)) return bundle;
    const file = resolve(root, "content/characters", bundle, "atlas.png");
    check(existsSync(file), lineId + " 找不到 " + id + " 的图集，请在 cast 指定外观");
    pictures["actor/" + bundle] ??= dataUrl(file);
    for (const motion of Object.keys(specs)) {
      const clip = resolve(root, "src/art/motions", bundle, motion + ".png");
      if (existsSync(clip)) pictures[bundle + "/" + motion] ??= dataUrl(clip);
    }
    cast.add(bundle);
    return bundle;
  }
  const markers = (plan.chapters ?? []).map(({ startLineId, title }) => {
    const at = lines.findIndex((l) => l.id === startLineId);
    check(at >= 0 && nonempty(title) && !/[\r\n]/.test(title), "章节无效 " + startLineId);
    return { at, title };
  });
  check(
    markers.every(({ at }, i) => (i === 0 ? at === 0 : at > markers[i - 1].at)),
    "章节应从第一句开始，按剧本顺序排列",
  );
  const chapters = reel
    ? []
    : markers
        .filter(({ at }, i) => at <= last && (markers[i + 1]?.at ?? Infinity) > first)
        .map(({ at, title }) => ({ index: Math.max(at - first, 0), title }));
  let selected = lines.slice(first, last + 1);
  if (reel) {
    check(
      !from && !to && Array.isArray(plan.reel) && plan.reel.length,
      "试看片需提供 reel 台词范围，不能同时指定 from 或 to",
    );
    selected = plan.reel.flatMap((pair) => {
      check(Array.isArray(pair) && pair.length === 2, "reel 需包含首末两句的 ID");
      const a = lines.findIndex((l) => l.id === pair[0]);
      const b = lines.findIndex((l) => l.id === pair[1]);
      check(a >= 0 && b >= a, "试看片台词范围无效 " + pair.join(" 至 "));
      return lines.slice(a, b + 1);
    });
    check(new Set(selected).size === selected.length, "试看片范围重复");
  }
  const rows = selected.map((l) => {
    const i = lines.indexOf(l);
    const sc = plan.scenes?.[l.sceneId] ?? plan.defaultScene ?? {};
    const cue = Object.assign(
      {},
      sc.cue,
      ...shots.filter((s) => s.first <= i && i <= s.last).map((s) => s.cue),
      plan.cues?.[l.id],
    );
    const set = sc.set ?? "backdrop";
    check(
      Object.hasOwn(sets, set) || ["rail", "bench", "door", "backdrop"].includes(set),
      l.id + " 未知布景 " + set,
    );
    let backdrop;
    if (set === "backdrop") {
      const key = sc.background ?? l.background;
      const file = localFile(base, catalog[key]?.source ?? key, l.id + " 背景");
      if (!locations.has(file)) {
        const label = "set/" + locations.size;
        locations.set(file, label);
        pictures[label] = dataUrl(file);
      }
      backdrop = locations.get(file);
    }
    const outfits = { ...plan.cast, ...sc.cast, ...cue.cast };
    if (cue.replayActor !== undefined) {
      cue.replayActor = actor(cue.replayActor, l.id, outfits);
      check(pictures[cue.replayActor + "/run"], l.id + " 回放角色缺少奔跑图集 " + cue.replayActor);
    } else if (sets[set]?.effects?.includes("replay") && !cue.powerOff) {
      throw Error(l.id + " 电视回放缺少 replayActor。要关闭电视请设置 powerOff");
    }
    const offstage =
      l.type === "dialogue" && l.showSpeaker !== false && (plan.offstage ?? []).includes(l.speakerId);
    const narration = l.type === "narration" || ["voice-over", "narrator"].includes(slug(l.speakerId ?? ""));
    const visible = !narration && !offstage && l.showSpeaker !== false;
    const speaker = visible ? actor(l.speakerId, l.id, outfits) : null;
    const name = visible ? l.speakerLabel || roster[slug(l.speakerId)] || l.speakerId : "";
    const actors =
      cue.actors ?? sc.actors ?? l.characters?.map((c) => c.speakerId) ?? Object.keys(plan.cast ?? {});
    check(Array.isArray(actors), l.id + " 演员表无效");
    const ids = actors.filter(
      (id) =>
        nonempty(id) &&
        !(plan.offstage ?? []).includes(id) &&
        slug(id) !== "voice-over" &&
        slug(id) !== "narrator",
    );
    if (!ids.length && speaker && !cue.actors && !sc.actors) ids.push(l.speakerId);
    check(ids.length <= 5 && new Set(ids).size === ids.length, l.id + " 请在场景 actors 指定最多五位不同的演员");
    check(
      !visible || ids.includes(l.speakerId),
      l.id + " 发言人 " + l.speakerId + " 未列入 actors。画外角色请在 offstage 指定",
    );
    const bundles = ids.map((id) => actor(id, l.id, outfits));
    validateDirection(l.id, cue, bundles, pictures);
    const garment = (id) => cue.wardrobe?.[id] ?? sc.wardrobe?.[id] ?? null;
    for (const id of [...ids, l.speakerId])
      check(
        [null, "gingham", "track", "violet", "yukata"].includes(garment(id)),
        l.id + " 未知衣装 " + garment(id),
      );
    if (cue.run) {
      check(
        Array.isArray(cue.run) &&
          ids.length > 0 &&
          cue.run.length === ids.length &&
          cue.run.every(
            (pair) =>
              Array.isArray(pair) &&
              pair.length === 2 &&
              pair.every((x) => Number.isFinite(x) && x >= -32 && x <= 512),
          ),
        l.id + " 跑动轨迹须对应在场角色",
      );
      check(
        bundles.every((bundle) => pictures[bundle + "/run"]),
        l.id + " 角色缺少奔跑图集",
      );
    }
    const motion = l.characters?.find((a) => a.speakerId === l.speakerId)?.motion;
    if (motion && ["jump", "tilt", "nod"].includes(motion.type)) cue.gesture ??= motion;
    const seatFaces = sc.seatFaces ?? {};
    for (const anchor of Object.values(seatFaces)) {
      check(
        Array.isArray(anchor) &&
          anchor.length === 2 &&
          anchor.every((n) => Number.isInteger(n) && Math.abs(n) <= 8),
        l.id + " 长椅表情偏移须为两个小整数",
      );
    }
    const distance = cue.distance ?? sc.distance ?? 54;
    check(Number.isFinite(distance) && distance >= 26 && distance <= 100, l.id + " 演员间距需在 26 至 100 之间");
    check((ids.length - 1) * distance <= 410, l.id + " 站位超出画面，缩小 distance");
    if (set === "bench" || cue.seated) check(ids.length <= 2, l.id + " 双人长椅只能坐两人");
    if (cue.reaction)
      check(
        ["happy", "sad", "angry", "surprised", "blink", "ear_twitch"].includes(cue.reaction),
        l.id + " 未知表情 " + cue.reaction,
      );
    return {
      clothes: ids.map(garment),
      costume: speaker ? garment(l.speakerId) : null,
      offstage: offstage ? l.speakerLabel || l.speakerId : null,
      faces: ids.map((id) => seatFaces[id] ?? null),
      id: l.id,
      scene: l.sceneId,
      set,
      backdrop,
      actors: bundles,
      speaker,
      talking: visible ? ids.indexOf(l.speakerId) : -1,
      label: visible && slug(l.speakerId) === "trainer" ? (plan.trainerLabel ?? "训练员 · 我") : name,
      zh: l.subtitleZh.trim(),
      ja: l.subtitleJa.trim(),
      cue,
      distance,
      audio: l.audio ? localFile(base, l.audio, l.id + " 音频") : null,
      silenceMs: cue.silenceMs,
    };
  });
  return { rows, pictures, props, specs, sets, chapters };
}

// Native samples, independent of browser clocks and codec priming. Each output
// frame consumes exactly 800 samples. Only the final frame gets tail padding.
export function timeline(rows, pcmFile, gapMs, decode = decodeLine) {
  const gap = Math.round((RATE * gapMs) / 1000);
  check(Number.isSafeInteger(gap) && gap >= 0 && gap <= 10 * RATE, "句间停顿需在 0 至 10000 毫秒之间");
  const fd = openSync(pcmFile, "w");
  let offset = 0;
  const entries = [];
  try {
    for (const [i, row] of rows.entries()) {
      const { audio, silenceMs, ...line } = row;
      let pcm;
      if (audio) pcm = decode(audio);
      else {
        check(
          Number.isFinite(silenceMs) && silenceMs >= 100 && silenceMs <= 60000,
          line.id + " 缺少配音。无声台词请显式设置 cues 中的 silenceMs",
        );
        pcm = Buffer.alloc(Math.round((silenceMs * RATE) / 1000) * 2);
      }
      check(pcm.length >= STEP * 2 && !(pcm.length % 2), line.id + " 音频太短或解码失败");
      const end = offset + pcm.length / 2;
      const startFrame = Math.round(offset / STEP);
      const boundary = i < rows.length - 1 ? end + gap : Math.ceil(end / STEP) * STEP;
      const endFrame = Math.round(boundary / STEP);
      const envelope = [];
      for (let sample = 0; sample < pcm.length / 2; sample += STEP * 5) {
        let sum = 0;
        const to = Math.min(pcm.length / 2, sample + STEP * 5);
        for (let k = sample; k < to; k++) sum += pcm.readInt16LE(k * 2) ** 2;
        envelope.push(Math.sqrt(sum / (to - sample)));
      }
      const peak = Math.max(...envelope);
      check(!audio || peak > 1, line.id + " 配音没有有效信号");
      const speech = envelope.map((v) => Number(v > Math.max(25, peak * 0.092))).join("");
      entries.push({ ...line, start: offset, end, startFrame, endFrame, speech });
      writeSync(fd, pcm);
      writeSync(fd, Buffer.alloc((boundary - end) * 2));
      offset = boundary;
    }
  } finally {
    closeSync(fd);
  }
  return { lines: entries, frames: offset / STEP, samples: offset };
}
function decodeLine(file) {
  return execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-i",
      file,
      "-map",
      "0:a:0",
      "-ar",
      String(RATE),
      "-ac",
      "1",
      "-c:a",
      "pcm_s16le",
      "-f",
      "s16le",
      "pipe:1",
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}
