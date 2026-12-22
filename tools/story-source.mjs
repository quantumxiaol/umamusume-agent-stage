import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import cast from "./story-cast.json" with { type: "json" };
import students from "../src/game/students.json" with { type: "json" };

// The crawler periodically replaces a single file without refreshing manifest.json.
export function storyFiles(root) {
  const files = new Map();
  for (const file of readdirSync(root)) {
    const match = /^(\d{4})-(.+)\.md$/.exec(file);
    if (!match) continue;
    const id = Number(match[1]);
    if (files.has(id)) throw Error("Ambiguous character file " + id);
    files.set(id, { file: join(root, file), name: match[2] });
  }
  return files;
}

const clean = (s) => s.replace(/<br\s*\/?>|[\r\n]/gi, "").trim();
const labels = { newYear: "新年の抱負", valentine: "バレンタイン", onsen: "温泉旅行" };

// Resolve the actual story IDs from the local game catalog. Costume-specific
// events and support cards can have the same titles as base training events.
function catalog(db) {
  const personal = db.prepare(`
    SELECT s.story_id AS id, t.text AS title FROM chara_story_data s
    JOIN text_data t ON t.category=92 AND t."index"=s.story_id
    WHERE s.chara_id=? AND s.episode_index=7`);
  const training = db.prepare(`
    SELECT s.story_id AS id, t.text AS title FROM single_mode_story_data s
    JOIN text_data t ON t.category=181 AND t."index"=s.story_id
    WHERE s.card_chara_id=? AND s.card_id=0 AND s.event_category=2 AND t.text=?`);
  return (id) => {
    const one = (rows, title) => {
      if (rows.length !== 1) throw Error("Check master.mdb " + id + " / " + title);
      return rows[0];
    };
    const scenes = { personal: one(personal.all(id), "episode 7") };
    for (const [key, title] of Object.entries(labels))
      scenes[key] = one(training.all(id, title), title);
    return scenes;
  };
}

export function readScenes(file, name, id, targets) {
  const text = readFileSync(file, "utf8");
  if (!text.startsWith("# " + name + " (`" + id + "`)")) throw Error("Header mismatch " + file);
  const wanted = new Map(Object.entries(targets).map(([key, t]) => [t.id, key]));
  const scenes = {};
  let current, row, title, section;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("## ")) section = line.slice(3);
    if (line.startsWith("##")) {
      if (Object.keys(scenes).length === wanted.size) break;
      current = row = undefined;
      title = line.slice(4);
    }
    const source = /^- story_id=`(\d+)`/.exec(line);
    if (source) {
      const key = wanted.get(Number(source[1]));
      if (!key) continue;
      if (scenes[key] || title !== targets[key].title || section !== (key === "personal" ? "个人剧情" : "育成事件"))
        throw Error("Unexpected scene " + source[1]);
      current = scenes[key] = { storyId: Number(source[1]), title, blocks: [] };
    }
    if (!current) continue;
    const talk = /^- \*\*(.*?)\*\*: (.*)/.exec(line);
    const data = /<sub>block=(\d+) \/ cue_id=(-?\d+) \/ next_block=(-?\d+)<\/sub>/.exec(line);
    const choice = /^  - choice: (.+) -> next_block=`(-?\d+)`/.exec(line);
    if (talk) {
      row = { speaker: talk[1], text: clean(talk[2]) };
      current.blocks.push(row);
    } else if (data && row) {
      Object.assign(row, { block: Number(data[1]), cue: Number(data[2]), next: Number(data[3]) });
    } else if (choice && row) {
      (row.choices ??= []).push({ text: clean(choice[1]), next: Number(choice[2]) });
    }
  }
  for (const key of Object.keys(targets)) {
    const rows = scenes[key]?.blocks;
    if (!rows?.some((b) => b.speaker === name) || rows.some((b) => !b.block) ||
      new Set(rows.map((r) => r.block)).size !== rows.length) throw Error("Incomplete " + key + " for " + file);
  }
  return scenes;
}

// Male and female trainer wordings may target the same block. Follow edges,
// not physical line order, and stop where the paths merge.
export function branches(scene) {
  const byId = new Map(scene.blocks.map((r) => [r.block, r]));
  const forks = scene.blocks.filter((b) => new Set(b.choices?.map((c) => c.next)).size > 1);
  const fork = forks[0];
  const targets = (b) => [...new Set(b.choices.map((c) => c.next))];
  if (!fork || targets(fork).length !== 3 || forks.some((b) => targets(b).join() !== targets(fork).join()))
    throw Error("Check New Year choices " + scene.storyId);
  const routes = targets(fork).map((next) => {
    const path = new Set();
    let cursor = next;
    while (cursor > 0) {
      const line = byId.get(cursor);
      if (!line || path.has(cursor)) throw Error("Broken branch " + scene.storyId + "/" + cursor);
      path.add(cursor);
      cursor = line.choices?.[0].next ?? line.next;
    }
    return { option: fork.choices.find((c) => c.next === next).text, next, path };
  });
  return routes.map(({ option, next, path }) => ({
    option, next, fork: fork.block,
    replies: [...path].filter((n) => !routes.some((other) => other.path !== path && other.path.has(n)))
      .map((n) => byId.get(n)),
  }));
}

// A translation is reviewed against this precise source fragment. Never
// silently pair it with a new line if a future export changes the numbering.
export function verifyExcerpts(actor, story) {
  const { scenes, name, key, home } = actor;
  function check(ok, ref) {
    if (!ok) throw Error("Review " + key + " / " + ref);
  }
  function quote(row, blocks, expectedSpeaker) {
    const block = blocks.find((entry) => entry.block === row.block);
    check(block && block.speaker === expectedSpeaker && block.text === row.ja, "block " + row.block);
  }
  check(story.original === scenes.personal.title, "episode 7");
  for (const [key, scene] of Object.entries(scenes)) {
    const row = story[key];
    check(row.storyId === scene.storyId && !row.speaker, scene.storyId);
    quote(row, scene.blocks, name);
  }
  const event = story.newYear;
  const routes = branches(scenes.newYear);
  check(event.routes.length === routes.length && event.block <= event.fork, "choice prompt");
  routes.forEach(({ fork, next, option, replies }, i) => {
    const route = event.routes[i];
    check(event.fork === fork && route.next === next && route.ja === option, "choice " + next);
    quote(route.reply, replies, route.reply.speaker || name);
  });
  check(story.home.length === home.length && home.every((line, i) =>
    story.home[i].voiceId === line.voiceId && story.home[i].text === line.text), "spring voices");
}

export async function collect(dpkg, directory, visit) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dpkg, "uma_extract/master.mdb"), { readOnly: true });
  try {
    const primary = storyFiles(directory);
    const fallback = storyFiles(join(dpkg, "exports/character"));
    const matchName = db.prepare('SELECT text FROM text_data WHERE category=170 AND "index"=?');
    const lookup = catalog(db);
    const spring = db.prepare("SELECT voice_id, text FROM character_system_text WHERE character_id=? AND voice_id IN (90006,91012) AND cue_sheet LIKE 'snd_voi_home_%' ORDER BY voice_id");
    for (const [key, id] of Object.entries(cast).sort((a, b) => a[1] - b[1])) {
      const name = matchName.get(id)?.text;
      const targets = lookup(id);
      const files = [primary.get(id), fallback.get(id)].filter(Boolean);
      let scenes, file;
      for (const entry of files) {
        if (name !== entry.name) throw Error("Wrong character " + entry.file);
        try {
          scenes = readScenes(entry.file, name, id, targets);
          file = entry.file;
          break;
        } catch (err) {
          if (entry === files.at(-1)) throw err;
          console.warn(err.message + " — checking dpkg export");
        }
      }
      if (!scenes) throw Error("Missing story export " + id);
      const home = spring.all(id).map(({ voice_id, text }) => ({ voiceId: voice_id, text: clean(text) }));
      if (home.length !== 2) throw Error("Missing spring lines " + id);
      visit({ key, id, name, student: students[key], file, home, scenes });
    }
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checkOnly = process.argv.includes("--check");
  const args = process.argv.slice(2).filter((arg) => arg !== "--check");
  const dpkg = args[0] ?? process.env.UMAMUSUME_DPKG;
  if (!dpkg) throw Error("Pass the local umamusume-dpkg directory.");
  const directory = args[1] ?? join(dpkg, "exports/character");
  const out = resolve("draft/story-source");
  const album = checkOnly && JSON.parse(readFileSync(new URL("../src/game/text/album.json", import.meta.url), "utf8"));
  if (!checkOnly) mkdirSync(out, { recursive: true });
  const index = [];
  await collect(dpkg, directory, (actor) => {
    const routes = branches(actor.scenes.newYear);
    index.push({ id: actor.id, key: actor.key, student: actor.student, name: actor.name,
      ...Object.fromEntries(Object.entries(actor.scenes).map(([k, v]) => [k, v.storyId])),
      choices: routes.map((r) => r.next), file: actor.file });
    if (checkOnly) verifyExcerpts(actor, album[actor.key]);
    else writeFileSync(join(out, actor.id + ".json"), JSON.stringify(actor, null, 2) + "\n");
  });
  if (!checkOnly) writeFileSync(join(out, "index.json"), JSON.stringify(index, null, 2) + "\n");
  console.log(index.length + " 位学生 · " + index.length * 4 + " 段剧情 · " + index.length * 3 +
    " 条分支 · " + index.length * 2 + " 句春季大厅台词" + (checkOnly ? " · 来源校验通过" : " → " + out));
}
