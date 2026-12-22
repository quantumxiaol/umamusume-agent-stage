// Local authoring helper. Keep the crawler output outside the Vite graph.
import { createReadStream, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import students from "../src/game/students.json" with { type: "json" };
import cast from "./story-cast.json" with { type: "json" };

export async function chapters(file, speaker, selected) {
  const stream = createReadStream(file, { encoding: "utf8", highWaterMark: 4096 });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  const result = [];
  let personal = false;
  try {
    for await (const line of lines) {
      if (line.startsWith("## ")) {
        if (personal) break;
        personal = line.trim() === "## 个人剧情";
        continue;
      }
      if (!personal) continue;
      if (line.startsWith("### ")) {
        if (selected && result.length >= selected) break;
        result.push({ title: line.slice(4).trim(), samples: [] });
      }
      const current = result.at(-1);
      if (!current) continue;
      const id = /^- story_id=`(\d+)`/.exec(line);
      if (id) current.storyId = id[1];
      const prefix = "- **" + speaker + "**: ";
      if (selected === result.length && current.samples.length < 3 && line.startsWith(prefix)) {
        const text = line.slice(prefix.length).replaceAll("<br>", " ").trim();
        if (text.length >= 12) current.samples.push(text.slice(0, 100));
      }
    }
  } finally {
    lines.close();
    stream.destroy();
  }
  return result;
}

async function main([directory, query, chapter]) {
  const root = resolve(directory ?? "../umamusume-web-crawler/results/character_story");
  const manifest = JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8"));
  const byId = new Map(manifest.map((entry) => [entry.chara_id, entry]));
  const selected = chapter ? Number(chapter) : undefined;
  if (chapter && (!query || !Number.isSafeInteger(selected) || selected < 1)) throw Error("Invalid chapter");
  const missing = [];
  let covered = 0, total = 0;
  for (const [id, name] of Object.entries(students)) {
    const code = cast[id];
    if (query && ![id, name, String(code)].includes(query)) continue;
    const source = byId.get(code);
    if (code && !source) throw Error("Missing manifest entry for " + id);
    if (!source?.personal_story_count) {
      missing.push(name);
      continue;
    }
    if (!source.relative_path.startsWith(code + "-") || /[\\/]/.test(source.relative_path))
      throw Error("Unexpected source filename for " + id);
    const list = await chapters(resolve(root, source.relative_path), source.chara_name, selected);
    if ((!selected && list.length !== source.personal_story_count) || list.some((c) => !c.storyId))
      throw Error("Check chapter metadata for " + id);
    if (selected && !list[selected - 1]) throw Error("Chapter not found");
    covered++;
    total += list.length;
    if (query) {
      console.log(id, name, source.chara_name);
      list.forEach((c, i) => {
        if (selected && selected !== i + 1) return;
        console.log(i + 1, c.storyId, c.title);
        for (const sample of c.samples) console.log(" ", sample);
      });
    }
  }
  if (!covered && !missing.length) throw Error("Unknown student");
  if (!query) console.log(covered + " 位学生 · " + total + " 章");
  if (missing.length) console.log("无个人剧情 · " + missing.join("、"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2));
