import { execFileSync } from "node:child_process";
import { expect, it, vi } from "vitest";
import { StageError } from "../src/agent/client";
import { pendingLetter, requestLetter, supportsLetters } from "../src/agent/letter";
import { sceneFacts } from "../src/agent/scene";
import { saveString } from "../src/game/archive";
import { exportBackup, readBackup } from "../src/game/backup";
import { Coaching, settleCoaching } from "../src/game/coaching";
import { acceptInvitation, activities } from "../src/game/invitations";
import { shareBond, roster } from "../src/game/life";
import {
  claim, discard, letterEcho, queueLetter, readLetter, replyQuick, sendLetter, treasure, unread,
} from "../src/game/letters";
import { residents } from "../src/game/roles";
import { Campus } from "../src/game/simulation";
import { editTrainer, profile } from "../src/game/trainer";
import { addNote } from "../src/game/vignettes";
import { letterPage } from "../src/ui/mail";
import { visit, choose } from "./helpers";

const id = "silence-suzuka";
const coach = (g: Campus, seconds: number) => {
  const run = new Coaching(id, "race", 0);
  run.seconds = seconds;
  settleCoaching(g.a, run);
};

it("delivers first records, weekend qualifications, bonds and promotions once on the next morning", () => {
  const g = new Campus(), a = g.a;
  a.day = 6;
  a.team.lead = id;
  a.fitness = 3; a.knowledge = 9; a.partners[id] = 4;
  a.week.enrolled = true;
  a.hearts[id] = 45;
  coach(g, 39);
  shareBond(a, id, 30);
  expect(unread(a)).toBe(0);
  g.nextDay();
  expect([a.day, a.minute]).toEqual([7, 420]);
  expect(g.notice).toContain("无声铃鹿");
  expect(a.mail!.box.map(l => l.kind).sort()).toEqual(["close", "promotion", "race", "record", "trust"]);
  const record = a.mail!.box.find(l => l.kind === "record")!;
  expect(claim(a, record)).toBe(false);
  readLetter(a, record);
  expect(a.town.books[id]?.events.at(-1)?.kind).toBe("letter");
  expect(a.town.books.trainer?.events.at(-1)?.kind).toBe("letter");
  const count = a.bag.seed;
  expect(claim(a, record)).toBe(true);
  expect(claim(a, record)).toBe(false);
  expect(a.bag.seed).toBe(count + 1);
  const mood = a.town.life.needs[id]!.mood;
  expect(replyQuick(a, record, 1)).toBe(true);
  expect(replyQuick(a, record, 0)).toBe(false);
  expect(a.town.life.needs[id]!.mood).toBe(Math.min(mood + 6, 100));
  expect(a.hearts[id]).toBe(87);
  expect(letterEcho(a, id)).toContain("谢谢你的回信");
  const restored = readBackup(exportBackup(a));
  expect(restored.mail).toEqual(a.mail);
  expect(claim(restored, restored.mail!.box.find(l => l.kind === "record")!)).toBe(false);
  const again = new Campus(saveString(restored));
  again.nextDay();
  again.a.day = 13;
  again.a.week.enrolled = true;
  coach(again, 38);
  again.nextDay();
  expect(again.a.mail?.box).toHaveLength(5);
});

it("handles a gift, an offline reply, daily limits, HTML and deliberate model failure without losing progress", async () => {
  const g = new Campus(), a = g.a;
  expect(sendLetter(a, id, "致谢", "初次来信")).toBe(false);
  shareBond(a, id, 10);
  expect(sendLetter(a, id, "致谢", "太".repeat(101))).toBe(false);
  expect(sendLetter(a, id, "致谢", "<script>一封信</script>", "rose")).toBe(true);
  expect(sendLetter(a, id, "致谢", "重复", "rose")).toBe(false);
  expect(a.bag.rose).toBe(1);
  expect(a.hearts[id]).toBe(13);
  expect(a.lives[id]!.hearts.trainer).toBe(13);
  const fetch = vi.fn(() => { throw Error("unexpected request"); });
  vi.stubGlobal("fetch", fetch);
  try {
    g.waitUntil(1400);
    g.nextDay();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
  const letter = a.mail!.box[0]!;
  expect(letter.text).toContain("粉玫瑰");
  expect(letterPage(letter)).not.toContain("<script>");
  const fallback = letter.text;
  const api = vi.fn().mockRejectedValue(new StageError(429, "限流", 12));
  expect(await requestLetter(g, letter, api)).toMatchObject({ ok: false, reason: expect.stringContaining("12 秒") });
  expect(unread(a)).toBe(1);
  expect(letter.text).toBe(fallback);
  expect(a.bag.rose).toBe(1);
  expect(a.hearts[id]).toBe(13);
  expect(readBackup(exportBackup(a))).toEqual(a);
});

it("sends only correspondence with a single default title and ignores actions", async () => {
  const g = new Campus(), a = g.a;
  shareBond(a, id, 12);
  addNote(a, 1, "manual", undefined, "私密文字");
  sendLetter(a, id, "日常问候", "训练之后吃了草莓。");
  g.nextDay();
  const l = a.mail!.box[0]!;
  const api = vi.fn().mockResolvedValue({ text: "<b>我也想尝尝。</b>", actions: [{ type: "actor.follow" }] });
  expect(await requestLetter(g, l, api)).toEqual({ ok: true });
  expect(await requestLetter(g, l, api)).toMatchObject({ ok: false });
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0]![0]).toBe("letter");
  expect(api.mock.calls[0]![2].sender).toBe("训练员");
  const python = process.env.TRACEN_AGENT_PYTHON;
  if (python) execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
    input: JSON.stringify({ letter: api.mock.calls[0]![2] }), encoding: "utf8",
  });
  expect(JSON.stringify(api.mock.calls)).not.toContain("私密文字");
  expect(letterPage(l)).toContain("&lt;b&gt;");
  expect(a.companions).toHaveLength(0);
  expect(sceneFacts(g, id).letter).toContain("草莓");
  expect(sceneFacts(g, "special-week").letter).toBe("");
  expect(readBackup(exportBackup(a)).mail!.box[0]!.text).toBe(l.text);
});

function pendingReply() {
  const g = new Campus();
  editTrainer(g.a, { ...profile(g.a), name: "北原" });
  shareBond(g.a, id, 12);
  sendLetter(g.a, id, "日常问候", "今天训练怎么样？");
  g.nextDay();
  const l = g.a.mail!.box[0]!;
  const api = vi.fn().mockResolvedValue({ text: "刚刚跑完最后一圈。" });
  g.open("mail");
  const task = requestLetter(g, l, api);
  return { g, l, api, task };
}

it("keeps one unread reply on the original profile across mailbox reopens and identity changes", async () => {
  const { g, l, api, task } = pendingReply();
  g.open("journal");
  g.open("mail");
  expect(pendingLetter(l)).toBe(task);
  expect(requestLetter(g, l, api)).toBe(task);
  g.change("special-week");
  expect(await task).toEqual({ ok: true });
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0]![2].sender).toBe("训练员 · 北原");
  expect(pendingLetter(l)).toBeUndefined();
  expect(unread(g.a)).toBe(0);
  const owner = readBackup(exportBackup(g.a)).lives.trainer!;
  expect(unread(owner)).toBe(1);
  expect(owner.mail!.box[0]).toMatchObject({ ai: true, text: "刚刚跑完最后一圈。" });
  g.change("trainer");
  expect(await requestLetter(g, l, api)).toMatchObject({ ok: false });
  expect(api).toHaveBeenCalledTimes(1);
});

it.each(["reset", "import", "read", "discard"])("ignores stale replies after %s", async action => {
  const { g, l, task } = pendingReply();
  if (action === "reset") g.reset();
  if (action === "import") {
    g.open("backup");
    expect(g.importBackup(readBackup(exportBackup(g.a)))).toBe(true);
  }
  if (action === "read") readLetter(g.a, l);
  if (action === "discard") discard(g.a, l);
  const saved = saveString(g.a);
  expect(await task).toMatchObject({ ok: false });
  expect(pendingLetter(l)).toBeUndefined();
  expect(l.ai).toBeUndefined();
  expect(saveString(g.a)).toBe(saved);
});

it("keeps unread and treasured mail under pressure, with delivery after freeing space", () => {
  const g = new Campus(), a = g.a;
  for (const key of residents.slice(0, 17)) queueLetter(a, 1, key, "trust");
  g.nextDay();
  const box = a.mail!.box;
  expect(unread(a)).toBe(16);
  expect(a.mail!.pending).toHaveLength(1);
  for (const l of box.slice(0, 8)) expect(treasure(a, l)).toBe(true);
  expect(treasure(a, box[8]!)).toBe(false);
  readLetter(a, box[0]!);
  readLetter(a, box[9]!);
  const evicted = box[9]!;
  g.nextDay();
  expect(box).not.toContain(evicted);
  expect(box[0]!.star).toBe(true);
  expect(box).toHaveLength(16);
  discard(a, box[0]!);
  expect(box).toHaveLength(15);
  expect(readBackup(exportBackup(a)).mail).toEqual(a.mail);
});

it("delivers missed meetings to the right identity and opens the office mail desk", () => {
  const g = new Campus();
  expect(acceptInvitation(g.a, { id, day: 1, kind: "meal" })).toBe(true);
  g.waitUntil(1350);
  expect(g.a.notebook?.entries.at(-1)?.kind).toBe("missed");
  g.nextDay();
  expect(g.a.mail!.box[0]!.kind).toBe("missed");
  expect(g.a.notebook?.entries.at(-1)?.kind).toBe("missed");
  visit(g, "office", "planning");
  choose(g, "信匣");
  expect(g.page).toBe("mail");
  g.change("special-week");
  expect(unread(g.a)).toBe(0);
  expect(unread(readBackup(exportBackup(g.a)).lives.trainer!)).toBe(1);
});

it("round trips packed mail, gifts and private notebooks on all 139 playable profiles", () => {
  const g = new Campus();
  for (const key of Object.keys(roster)) {
    g.change(key);
    const peer = key === id ? "special-week" : id;
    g.a.hearts[peer] = 10;
    sendLetter(g.a, peer, "日常问候", "今天也加油", "bun");
    addNote(g.a, 1, "manual", undefined, "留一张小纸条");
  }
  g.nextDay();
  const file = exportBackup(g.a);
  expect(JSON.parse(file).campus.mailV1.box[0][1]).toBeTypeOf("number");
  expect(readBackup(file)).toEqual(g.a);
});

for (const kind of ["shopping", "home"] as const) {
  it.each(["clock", "wait", "sleep"])("does not report a missed " + kind + " after meeting up (%s)", mode => {
    const g = new Campus();
    const { end } = activities[kind];
    g.a.minute = end - 1;
    g.a.bookings = [{ id, day: g.a.day, kind, together: true }];
    const loaded = new Campus(saveString(g.a));
    expect(loaded.a.bookings[0]?.together).toBe(true);
    if (mode === "clock") loaded.tick(1);
    if (mode === "wait") loaded.waitUntil(end);
    if (mode !== "sleep") expect(sceneFacts(loaded, id).plans).toContain("已碰面");
    loaded.nextDay();
    expect(loaded.a.bookings).toHaveLength(0);
    expect(loaded.a.mail?.box.some(l => l.kind === "missed")).not.toBe(true);
    expect(loaded.a.notebook?.entries.some(n => n.kind === "missed")).not.toBe(true);
  });
}

it("requires the Stage letter protocol, preserves unread local text on errors and retries on demand", async () => {
  const api = vi.fn().mockRejectedValueOnce(new StageError(503, "服务未就绪"))
    .mockResolvedValueOnce({}).mockResolvedValueOnce({ letter_reply: "1" })
    .mockResolvedValueOnce({ letter_reply: 1 });
  for (const expected of [false, false, false, true]) expect(await supportsLetters(api)).toBe(expected);
  expect(api.mock.calls.map(([route]) => route)).toEqual(Array(4).fill("capabilities"));
  const g = new Campus(), a = g.a;
  shareBond(a, id, 10);
  sendLetter(a, id, "日常问候", "在吗？");
  g.nextDay();
  const l = a.mail!.box[0]!, saved = saveString(a);
  api.mockRejectedValueOnce(new StageError(504, "超时")).mockResolvedValueOnce({ text: " " })
    .mockResolvedValueOnce({ text: "收到来信了！" });
  for (let n = 0; n < 2; n++) {
    expect(await requestLetter(g, l, api)).toMatchObject({ ok: false });
    expect(saveString(a)).toBe(saved);
  }
  const retry = requestLetter(g, l, api);
  expect(requestLetter(g, l, api)).toBe(retry);
  expect(await retry).toEqual({ ok: true });
  expect(l).toMatchObject({ text: "收到来信了！", ai: true });
  expect(api).toHaveBeenCalledTimes(7);
});
