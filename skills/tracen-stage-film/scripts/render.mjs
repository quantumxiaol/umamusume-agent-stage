import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { withRenderLock } from "./lock.mjs";

const { values: opt } = parseArgs({
  options: {
    script: { type: "string" },
    root: { type: "string" },
    stage: { type: "string" },
    out: { type: "string" },
    preview: { type: "boolean" },
    reel: { type: "boolean" },
    from: { type: "string" },
    to: { type: "string" },
    gap: { type: "string" },
    stills: { type: "string" },
    replace: { type: "boolean" },
    encoder: { type: "string", default: "software" },
    help: { type: "boolean" },
  },
});
if (opt.help || !opt.script) {
  console.log(
    "node skills/tracen-stage-film/scripts/render.mjs --script FILE [--root ANIME_REPO] [--stage PLAN] [--out FILE.mp4]\n" +
      "  TRACEN_STAGE_ROOT   Stage repository root for standalone copies (--root sets the script asset directory)\n" +
      "  Local plans: <stage-repo>/draft/films/plans/*.stage.json (matched by projectId)\n" +
      "  Default output: <stage-repo>/outputs/   --reel   Render selected highlights in the plan\n" +
      "  --preview      Validate all lines, save sampled PNGs and timing without encoding\n" +
      "  --from ID --to ID   Inclusive clip    --stills ID,ID    --gap MS (default 100)\n" +
      "  --encoder software|hardware (macOS)    --replace    Replace an existing MP4 only after checks",
  );
  process.exit(opt.help ? 0 : 1);
}
const skill = fileURLToPath(new URL("../", import.meta.url));
const sample = resolve(opt.script);
const file = (name) => readFileSync(resolve(skill, name), "utf8");
const ensure = (path) => mkdirSync(path, { recursive: true });
const save = (path, obj) => writeFileSync(path, JSON.stringify(obj, null, 2) + "\n");
const png = (s) => Buffer.from(s, "base64");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function main() {
  const { stageModule } = await import("./stage.mjs");
  const { json, check, prepare, timeline, FPS, STEP, outputPath, assetRoot, choosePlan } = await import("./plan.mjs");
  const { cardRuns, poseAt, playlist, chunks, encode, mux } = await import("./encode.mjs");
  const { audit } = await import("./audit.mjs");
  const { chromium } = stageModule("playwright");
  const sharp = stageModule("sharp");
  const base = resolve(opt.root ?? assetRoot(sample));
  const script = json(sample);
  const target = outputPath(sample, script.projectId, opt);
  const work = target + (opt.preview ? ".preview" : ".work");
  check(/\.mp4$/i.test(target), "输出文件须以 .mp4 结尾");
  check(["software", "hardware"].includes(opt.encoder), "未知编码器");
  check(opt.preview || opt.replace || !existsSync(target), "输出已存在，请换文件名或明确指定 --replace");
  const plan = choosePlan(script, opt.stage);
  const pack = prepare(script, plan, base, opt);
  const seek = (id) => {
    const i = pack.rows.findIndex((l) => l.id === id);
    check(i >= 0, "找不到台词 " + id);
    return i;
  };
  const selection = pack.rows;
  const gap = Number(opt.gap ?? plan.gapMs ?? 100);
  const world = ["world", "pixel-sets", "stage-effects"].map((name) => file("assets/" + name + ".js")).join("\n"),
    captions = file("assets/captions.js");
  const dir = resolve(work, "render");
  ensure(dir);
  return withRenderLock(work, async (signal) => {
    let browser;
    const stop = () => browser?.close().catch(() => {});
    signal.addEventListener("abort", stop, { once: true });
    try {
      const { lines, frames, samples } = timeline(selection, resolve(dir, "voice.pcm"), gap);
      const groups = chunks(lines);
      const chapters = pack.chapters.map(({ index, title }) => ({ start: lines[index].startFrame, title }));
      const info = {
        chapters,
        projectId: script.projectId,
        frames,
        samples,
        fps: FPS,
        gapMs: gap,
        lines: lines.map(({ speech, ...l }) => l),
      };
      save(resolve(work, "timeline.json"), info);
      console.log(
        lines.length + " 句，" + frames + " 帧，" + (frames / FPS).toFixed(3) + " 秒，" + samples + " 采样",
      );
      const stills = opt.stills
        ? opt.stills.split(",").map(seek)
        : lines
            .map((l, i) => (i < 3 || i === lines.length - 1 || l.scene !== lines[i - 1]?.scene ? i : -1))
            .filter((i) => i >= 0);
      check(
        stills.every((i) => i >= 0 && i < lines.length),
        "抽帧超出片段",
      );
      signal.throwIfAborted();
      browser = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false });
      signal.throwIfAborted();
      const page = await browser.newPage({ offline: true });
      page.on("pageerror", (e) => console.error("绘图脚本错误", e));
      await page.addScriptTag({ content: world + "\n" + captions });
      const { pictures, props, specs, sets } = pack;
      await page.evaluate((data) => loadFilm(data), { pictures, props, specs, sets, lines });
      const signature = hash(
        JSON.stringify([
          world,
          captions,
          browser.version(),
          pictures,
          props,
          specs,
          sets,
          file("scripts/encode.mjs"),
          opt.encoder,
        ]),
      );
      const tasks = [],
        references = [];
      for (const seg of groups) {
        const runs = cardRuns(lines, seg.first, seg.last, pictures);
        const distinct = new Map(runs.map((run) => [run.name, run]));
        const fingerprint = createHash("sha256")
          .update(signature)
          .update(JSON.stringify(lines.slice(Math.max(0, seg.first - 1), seg.last + 2)));
        for (const { i, pose, name } of distinct.values()) {
          references[i] ??= name;
          const bytes = png(await page.evaluate(([index, key]) => cardPng(index, key), [i, pose]));
          fingerprint.update(bytes);
          writeFileSync(resolve(dir, name), bytes);
        }
        const name = "part-" + seg.start + "-" + fingerprint.digest("hex").slice(0, 20) + ".mp4";
        writeFileSync(resolve(dir, name + ".cards"), playlist(runs));
        tasks.push({ seg, name });
      }
      ensure(resolve(work, "stills"));
      for (const i of stills) {
        const line = lines[i];
        const frame = line.startFrame + Math.min(38, Math.floor((line.endFrame - line.startFrame) * 0.5));
        const small = png(await page.evaluate(([i, f]) => framePng(i, f), [i, frame]));
        const pose = poseAt(line, frame, pictures).replace(":", "-");
        const image = resolve(work, "stills", String(i + 1).padStart(4, "0") + ".png");
        await sharp(small)
          .resize(3840, 2160, { kernel: "nearest" })
          .composite([{ input: resolve(dir, "c" + i + "-" + pose + ".png"), left: 384, top: 1512 }])
          .png()
          .toFile(image);
      }
      console.log("字幕排版通过，分镜目录 " + resolve(work, "stills"));
      if (opt.preview) return;
      const started = Date.now();
      for (const [i, { seg, name }] of tasks.entries()) {
        const status = await encode(page, dir, seg, name, opt.encoder, signal);
        console.log(
          "[" +
            (i + 1) +
            "/" +
            tasks.length +
            "] " +
            status +
            " " +
            lines[seg.first].id +
            " … " +
            lines[seg.last].id +
            "，累计 " +
            (seg.start + seg.frames) +
            "/" +
            frames +
            " 帧，" +
            Math.round((Date.now() - started) / 1000) +
            " 秒",
        );
      }
      await browser.close();
      browser = null;
      signal.throwIfAborted();
      console.log("合并片段，检查音轨并解码核对总帧数…");
      const { temp, report } = mux(
        dir,
        tasks.map((t) => t.name),
        frames,
        chapters,
      );
      const review = await audit(temp, dir, lines, frames, samples, references, signal);
      save(resolve(work, "audit.json"), review);
      check(!review.failures, "有 " + review.failures + " 条需复查，详见 audit.json");
      console.log("核对 " + review.checks + " 个字幕时间点及 " + review.lines + " 条台词的音轨通过");
      signal.throwIfAborted();
      renameSync(temp, target);
      save(resolve(work, "verification.json"), {
        ...report,
        frames,
        samples,
        rate: FPS * STEP,
        parts: tasks.map((t) => t.name),
      });
      console.log("通过 " + target + " (" + report.format.size + " bytes)");
    } catch (error) {
      signal.throwIfAborted();
      throw error;
    } finally {
      signal.removeEventListener("abort", stop);
      await browser?.close();
    }
  });
}
main().catch((e) => {
  console.error(e.stack ?? e);
  process.exitCode ||= 1;
});
