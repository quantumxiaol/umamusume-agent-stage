import { stageModule } from "./stage.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { check, STEP } from "./plan.mjs";

const sharp = stageModule("sharp");
const execute = promisify(execFile);

export function correlation(a, b) {
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < a.length; i++) {
    x += a[i];
    y += b[i];
    xx += a[i] * a[i];
    yy += b[i] * b[i];
    xy += a[i] * b[i];
  }
  const n = a.length;
  const vx = xx - (x * x) / n,
    vy = yy - (y * y) / n;
  if (!(vx > 0 && vy > 0)) return 0;
  return (xy - (x * y) / n) / Math.sqrt(vx * vy);
}

export function pcm16(bytes) {
  check(bytes.byteLength % 2 === 0, "PCM 数据包含不完整的采样");
  const data = bytes.byteOffset % 2 ? Uint8Array.from(bytes) : bytes;
  return new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
}

// A lazy binary search visits one branch per decoded frame. A file keeps
// large expressions off argv, whose per-argument size is platform-dependent.
export function probeFilter(indices, dir) {
  check(indices.length > 0, "没有字幕抽检帧");
  function select(start, end) {
    if (end - start === 1) return "eq(n," + indices[start] + ")";
    const mid = Math.floor((start + end) / 2);
    return "if(lt(n," + indices[mid] + ")," + select(start, mid) + "," + select(mid, end) + ")";
  }
  const vf =
    "select='" + select(0, indices.length) + "',crop=2496:440:896:1560,scale=624:110:flags=area,format=gray";
  if (vf.length < 16384) return ["-vf", vf];
  const path = resolve(dir, "subtitle-probes.ffgraph");
  writeFileSync(path, vf);
  return ["-/filter:v", path];
}

// Compare actual encoded dialogue with the intended text, excluding animated
// portraits. Probe the first, middle and last frames of every subtitle.
export async function audit(file, dir, lines, frames, samples, cards, signal) {
  check(samples === frames * STEP, "时间轴采样数错误");
  const points = lines.map((l) => [
    l.startFrame,
    Math.floor((l.startFrame + l.endFrame - 1) / 2),
    l.endFrame - 1,
  ]);
  const indices = [...new Set(points.flat())];
  const pixels = 624 * 110;
  const positions = new Map(indices.map((index, i) => [index, i * pixels]));
  const { stdout: decoded } = await execute(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-i",
      file,
      "-an",
      ...probeFilter(indices, dir),
      "-fps_mode",
      "passthrough",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { encoding: "buffer", signal, maxBuffer: pixels * indices.length + 1024 * 1024 },
  );
  check(decoded.length === pixels * indices.length, "成片缺少抽检帧");
  const voice = pcm16(readFileSync(resolve(dir, "voice.pcm")));
  const { stdout: trackBytes } = await execute(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-i",
      file,
      "-vn",
      "-af",
      "pan=mono|c0=c0",
      "-ar",
      "48000",
      "-f",
      "s16le",
      "pipe:1",
    ],
    { encoding: "buffer", signal, maxBuffer: voice.byteLength + 1024 * 1024 },
  );
  const track = pcm16(trackBytes);
  check(voice.length === samples && track.length >= voice.length - 48, "音轨不完整");
  const details = [];
  for (const [i, line] of lines.entries()) {
    signal?.throwIfAborted();
    const card = cards[i];
    const reference = await sharp(resolve(dir, card))
      .extract({ left: 512, top: 48, width: 2496, height: 440 })
      .removeAlpha()
      .resize(624, 110)
      .greyscale()
      .raw()
      .toBuffer();
    const text = points[i].map((f) => {
      const pos = positions.get(f);
      return correlation(reference, decoded.subarray(pos, pos + pixels));
    });
    const end = Math.min(line.end, track.length);
    const original = voice.subarray(line.start, end);
    const audio = original.some((s) => s !== 0) ? correlation(original, track.subarray(line.start, end)) : null;
    const ok = text.every((r) => r > 0.9) && (audio === null || audio > 0.9);
    if (!ok) console.error(line.id, text, audio);
    details.push({ id: line.id, text, audio, ok });
  }
  const failures = details.filter((d) => !d.ok).length;
  const report = {
    frames,
    samples,
    lines: details.length,
    checks: indices.length,
    failures,
    minimumText: Math.min(...details.flatMap((d) => d.text)),
    minimumAudio: Math.min(...details.map((d) => d.audio ?? 1)),
  };
  return { ...report, details };
}
