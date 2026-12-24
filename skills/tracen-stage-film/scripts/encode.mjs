import { execFileSync, spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { resolve } from "node:path";
import { writeFileSync, renameSync, existsSync } from "node:fs";
import { FPS, STEP, RATE, check } from "./plan.mjs";

export function poseAt(l, frame, art) {
  if (!l.speaker) return "base:0";
  const age = frame - l.startFrame;
  const reaction = l.cue.reaction;
  const has = (motion) => !!art[l.speaker + "/" + motion];
  if (reaction && age < 49 && has(reaction)) return reaction + ":" + Number(age >= 11 && age < 39);
  const voiced = l.speech[Math.floor(age / 5)] === "1" || (l.silenceMs && age < 90);
  if (voiced && has("talk")) return "talk:" + (Math.floor(age / 6) % 2);
  if (age % 216 >= 204 && has("blink")) return "blink:1";
  return "base:0";
}

// A 4K text plate changes only when the phrase or facial expression changes.
// Keep its sparse timestamps on the same 60 Hz time base as the scene stream.
export function cardRuns(lines, first, last, pictures) {
  const runs = [];
  for (let i = first; i <= last; i++) {
    const l = lines[i];
    for (let f = l.startFrame; f < l.endFrame; f++) {
      const pose = poseAt(l, f, pictures);
      const name = "c" + i + "-" + pose.replace(":", "-") + ".png";
      if (runs.at(-1)?.name === name) runs.at(-1).frames++;
      else runs.push({ i, pose, name, frames: 1 });
    }
  }
  return runs;
}
export function playlist(runs) {
  let text = "ffconcat version 1.0\n",
    elapsed = 0;
  for (const run of runs) {
    const us = Math.round(((elapsed + run.frames) * 1e6) / FPS) - Math.round((elapsed * 1e6) / FPS);
    text += "file " + run.name + "\noption framerate 60\nduration " + (us / 1e6).toFixed(6) + "\n";
    elapsed += run.frames;
  }
  return text;
}
function probe(file, count = false) {
  return JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        ...(count ? ["-count_frames"] : []),
        "-show_entries",
        "stream=codec_name,codec_type,width,height,pix_fmt,avg_frame_rate,r_frame_rate,nb_frames,nb_read_frames,start_time,sample_rate,channels,time_base,duration_ts,duration:format=duration,size",
        "-of",
        "json",
        file,
      ],
      { encoding: "utf8" },
    ),
  );
}
export function verify(file, frames, final = false) {
  const info = probe(file, final);
  const v = info.streams.find((s) => s.codec_type === "video");
  const a = info.streams.find((s) => s.codec_type === "audio");
  check(
    v &&
      v.codec_name === "h264" &&
      v.width === 3840 &&
      v.height === 2160 &&
      v.pix_fmt === "yuv420p" &&
      v.avg_frame_rate === "60/1" &&
      v.r_frame_rate === "60/1" &&
      Number(v.nb_frames) === frames &&
      Math.abs(Number(v.start_time)) < 0.001 &&
      Math.abs(Number(v.duration) - frames / FPS) < 0.001,
    "视频尺寸、帧率或时间轴错误 " + JSON.stringify(v),
  );
  if (final) {
    check(Number(v.nb_read_frames) === frames, "视频未完整解码");
    check(
      a?.codec_name === "aac" &&
        Number(a.sample_rate) === RATE &&
        a.channels === 2 &&
        a.time_base === "1/48000" &&
        Math.abs(Number(a.start_time)) < 0.001 &&
        Math.abs(Number(a.duration_ts) - frames * STEP) <= 48,
      "音轨与画面未对齐 " + JSON.stringify(a),
    );
    execFileSync("ffmpeg", [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-i",
      file,
      "-map",
      "0:a:0",
      "-f",
      "null",
      "-",
    ]);
  }
  return info;
}
export function chunks(lines, seconds = 30) {
  const out = [];
  for (let first = 0; first < lines.length; ) {
    let last = first;
    const start = lines[first].startFrame;
    while (
      last + 1 < lines.length &&
      lines[last + 1].endFrame - start <= seconds * FPS &&
      lines[last + 1].scene === lines[first].scene
    )
      last++;
    out.push({ first, last, start, frames: lines[last].endFrame - start });
    first = last + 1;
  }
  return out;
}
// pipeline listens for errors and premature close during backpressure.
// Observe the child immediately, even while Chromium is producing a batch.
export async function pipeFrames(proc, batches, label, signal) {
  let launchError;
  proc.once("error", (error) => {
    launchError = error;
  });
  const closed = new Promise((resolve) => proc.once("close", (code, reason) => resolve({ code, reason })));
  try {
    await pipeline(batches, proc.stdin, { signal });
    const { code, reason } = await closed;
    if (launchError) throw launchError;
    check(code === 0, "FFmpeg 编码失败 " + label + "，退出码 " + (reason ?? code));
  } catch (error) {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill();
    const { code, reason } = await closed;
    signal?.throwIfAborted();
    if (launchError) throw launchError;
    if (error.code === "ERR_STREAM_PREMATURE_CLOSE" || error.code === "EPIPE")
      throw new Error("FFmpeg 提前退出 " + label + " (" + (reason ?? code) + ")", { cause: error });
    throw error;
  }
}
export async function encode(page, dir, seg, name, encoder, signal) {
  signal?.throwIfAborted();
  const { first, start, frames } = seg;
  const movie = resolve(dir, name);
  if (existsSync(movie)) {
    try {
      verify(movie, frames);
      return "复用";
    } catch {
      /* rebuild just this segment */
    }
  }
  const codec =
    encoder === "hardware"
      ? ["-c:v", "h264_videotoolbox", "-b:v", "38M", "-profile:v", "high"]
      : ["-c:v", "libx264", "-threads", "8", "-preset", "veryfast", "-crf", "15", "-profile:v", "high"];
  const temp = name + ".partial.mp4";
  const args = [
    "-nostdin",
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-filter_complex_threads",
    "4",
    "-framerate",
    "60",
    "-f",
    "image2pipe",
    "-c:v",
    "png",
    "-i",
    "pipe:0",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    name + ".cards",
    "-filter_complex",
    "[0:v]scale=3840:2160:flags=neighbor:out_color_matrix=bt709:out_range=tv,format=yuv420p[scene];" +
      "[1:v]scale=iw:ih:out_color_matrix=bt709:out_range=tv,format=yuva420p[paper];" +
      "[scene][paper]overlay=384:1512:eof_action=repeat:format=yuv420[out]",
    "-map",
    "[out]",
    "-an",
    "-frames:v",
    String(frames),
    "-fps_mode",
    "cfr",
    "-r",
    "60",
    ...codec,
    "-g",
    "120",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-pix_fmt",
    "yuv420p",
    "-video_track_timescale",
    "60000",
    "-movie_timescale",
    "60000",
    temp,
  ];
  async function* batches() {
    for (let pos = 0; pos < frames; pos += 12) {
      signal?.throwIfAborted();
      const count = Math.min(12, frames - pos);
      const images = await page.evaluate((params) => renderBatch(params), {
        index: first,
        start: start + pos,
        count,
      });
      yield Buffer.concat(images.map((s) => Buffer.from(s, "base64")));
    }
  }
  const proc = spawn("ffmpeg", args, { cwd: dir, stdio: ["pipe", "ignore", "inherit"], signal });
  await pipeFrames(proc, batches(), name, signal);
  verify(resolve(dir, temp), frames);
  renameSync(resolve(dir, temp), movie);
  return "完成";
}

export function chapterMetadata(chapters, frames) {
  const escape = (s) => s.replace(/[\\;=#]/g, (m) => "\\" + m);
  return (
    ";FFMETADATA1\n" +
    chapters
      .map(
        ({ title, start }, i) =>
          "[CHAPTER]\nTIMEBASE=1/" +
          FPS +
          "\nSTART=" +
          start +
          "\nEND=" +
          (chapters[i + 1]?.start ?? frames) +
          "\ntitle=" +
          escape(title) +
          "\n",
      )
      .join("")
  );
}
export function mux(dir, parts, frames, chapters = []) {
  if (chapters.length) writeFileSync(resolve(dir, "chapters.txt"), chapterMetadata(chapters, frames));
  const temp = resolve(dir, "movie.partial.mp4");
  writeFileSync(
    resolve(dir, "parts.txt"),
    "ffconcat version 1.0\n" + parts.map((name) => "file " + name + "\n").join(""),
  );
  execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "1",
      "-i",
      "parts.txt",
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "1",
      "-i",
      "voice.pcm",
      ...(chapters.length ? ["-f", "ffmetadata", "-i", "chapters.txt", "-map_chapters", "2"] : []),
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-af",
      "pan=stereo|c0=c0|c1=c0",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      "-video_track_timescale",
      "60000",
      "-movie_timescale",
      "48000",
      temp,
    ],
    { cwd: dir, stdio: "inherit" },
  );
  const report = verify(temp, frames, true);
  if (chapters.length) {
    const found = JSON.parse(
      execFileSync("ffprobe", ["-v", "error", "-show_chapters", "-of", "json", temp], { encoding: "utf8" }),
    ).chapters;
    check(
      found.length === chapters.length &&
        chapters.every(
          ({ start, title }, i) =>
            found[i].tags?.title === title && Math.abs(Number(found[i].start_time) - start / FPS) < 0.002,
        ),
      "章节位置或标题不匹配",
    );
    report.chapters = found;
  }
  return { temp, report };
}
