// Local authoring helper. Keep the crawler output outside the Vite graph.
import { createReadStream } from "node:fs";
import { storyFiles } from "./story-source.mjs";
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
  const byId = storyFiles(root);
  const selected = chapter ? Number(chapter) : undefined;
  if (chapter && (!query || !Number.isSafeInteger(selected) || selected < 1)) throw Error("Invalid chapter");
  const missing = [];
  let covered = 0, total = 0;
  for (const [id, name] of Object.entries(students)) {
    const code = cast[id];
    if (query && ![id, name, String(code)].includes(query)) continue;
    const source = byId.get(code);
    if (!source) throw Error("Missing story file for " + id);
    const list = await chapters(source.file, source.name, selected);
    if (!list.length) {
      missing.push(name);
      continue;
    }
    if (list.some((c, i) => c.storyId !== "4" + code + String(i + 1).padStart(3, "0")))
      throw Error("Check chapter metadata for " + id);
    if (selected && !list[selected - 1]) throw Error("Chapter not found");
    covered++;
    total += list.length;
    if (query) {
      console.log(id, name, source.name);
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
