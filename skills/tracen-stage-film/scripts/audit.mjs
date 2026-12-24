import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { check, STEP } from "./plan.mjs";

function correlation(a, b) {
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
  return (xy - (x * y) / n) / Math.sqrt((xx - (x * x) / n) * (yy - (y * y) / n));
}

// Compare actual encoded dialogue with the intended text, excluding animated
// portraits. Probe the first, middle and last frames of every subtitle.
export async function audit(file, dir, lines, frames, samples, cards) {
  check(samples === frames * STEP, "时间轴采样数错误");
  const points = lines.map((l) => [
    l.startFrame,
    Math.floor((l.startFrame + l.endFrame - 1) / 2),
    l.endFrame - 1,
  ]);
  const indices = [...new Set(points.flat())];
  // Keep the expression tree shallow for long episodes.
  function select(ns) {
    if (ns.length === 1) return "eq(n," + ns[0] + ")";
    const mid = Math.floor(ns.length / 2);
    return "(" + select(ns.slice(0, mid)) + "+" + select(ns.slice(mid)) + ")";
  }
  const vf = "select='" + select(indices) + "',crop=2496:440:896:1560,scale=624:110:flags=area,format=gray";
  const pixels = 624 * 110;
  const decoded = execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-i",
      file,
      "-an",
      "-vf",
      vf,
      "-fps_mode",
      "passthrough",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { maxBuffer: pixels * indices.length + 1024 * 1024 },
  );
  check(decoded.length === pixels * indices.length, "成片缺少抽检帧");
  const voice = readFileSync(resolve(dir, "voice.pcm"));
  const track = execFileSync(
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
    { maxBuffer: voice.length + 1024 * 1024 },
  );
  check(voice.length === samples * 2 && track.length >= voice.length - 96, "音轨不完整");
  const slice = (pcm, start, end) => new Int16Array(pcm.buffer, pcm.byteOffset + start * 2, end - start);
  const details = [];
  for (const [i, line] of lines.entries()) {
    const card = cards[i];
    const reference = await sharp(resolve(dir, card))
      .extract({ left: 512, top: 48, width: 2496, height: 440 })
      .removeAlpha()
      .resize(624, 110)
      .greyscale()
      .raw()
      .toBuffer();
    const text = points[i].map((f) => {
      const pos = indices.indexOf(f) * pixels;
      return correlation(reference, decoded.subarray(pos, pos + pixels));
    });
    const end = Math.min(line.end, track.length / 2);
    const original = slice(voice, line.start, end);
    const audio = original.some((s) => s !== 0) ? correlation(original, slice(track, line.start, end)) : null;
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
