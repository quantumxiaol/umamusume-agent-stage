import { resolveObjectURL } from "node:buffer";
import { expect, it, vi } from "vitest";
import { saveString } from "../src/game/archive";
import { exportBackup, maxBackupBytes, readBackup } from "../src/game/backup";
import { rememberMoment } from "../src/game/community";
import { acceptInvitation } from "../src/game/invitations";
import { bond, roster } from "../src/game/life";
import { Campus } from "../src/game/simulation";
import { backupPanel, bindBackup } from "../src/ui/backup";
import { choose, go, talk } from "./helpers";

const id = "silence-suzuka";
function sample() {
  const g = new Campus();
  g.change("special-week", true);
  g.a.coins = 808;
  g.nextDay();
  g.waitUntil(770);
  bond(g.a, id, true);
  rememberMoment(g.a, "pin", id, "明天一起看比赛！<花火>");
  expect(acceptInvitation(g.a, { id, day: 3, kind: "meal", start: 690, end: 750 })).toBe(true);
  g.open("backup");
  return g;
}

it("moves the whole campus, notes and accepted invitations to a different game exactly once", () => {
  const source = sample();
  const file = exportBackup(source.a);
  expect(file).not.toMatch(/session_id|access_key|user_uuid|tracen\.stage\.owner/);
  const g = new Campus();
  g.speed = 10;
  g.open("backup");
  const previous = g.a;
  const saved: string[] = [];
  g.onSave = (a) => saved.push(saveString(a));
  const next = readBackup(file);
  expect(next).toEqual(source.a);
  expect(g.a).toBe(previous);
  expect(g.importBackup(next)).toBe(true);
  expect(g.page).toBeNull();
  expect(g.a).toEqual(source.a);
  expect(g.zone).toBe(source.zone);
  expect(g.speed).toBe(1);
  expect(g.importBackup(next)).toBe(false);
  expect(saved).toHaveLength(1);
  expect(new Campus(saved[0]).a).toEqual(source.a);
  expect(g.where(id)).toEqual(source.where(id));
});

it("round-trips all profiles, their rooms, compact journals and both free time decisions", () => {
  const g = new Campus();
  for (const key of Object.keys(roster)) g.change(key);
  for (let i = 0; i < 7; i++) g.nextDay();
  g.waitUntil(1365);
  expect(Object.keys(g.a.lives)).toHaveLength(138);
  expect(readBackup(exportBackup(g.a))).toEqual(g.a);
});

it("retains walking companions without resuming a stale path", () => {
  const g = new Campus();
  go(g, "main_lobby");
  talk(g);
  choose(g, "邀请同行");
  choose(g, "一起出发");
  g.a.companions[0]!.moving = true;
  g.open("backup");
  const after = readBackup(exportBackup(g.a));
  expect(after.companions[0]).toEqual({ ...g.a.companions[0], moving: false });
  expect(g.a.companions[0]!.moving).toBe(true);
});

it("rejects truncated files, unsupported formats and silent profile, diary or appointment loss", () => {
  const g = sample();
  const file = exportBackup(g.a);
  for (const raw of ["", "{}", file.slice(0, -1), saveString(g.a), "x".repeat(maxBackupBytes + 1)])
    expect(() => readBackup(raw)).toThrow();
  const data = JSON.parse(file);
  const { campus } = data;
  const fields = [
    [data, "version", 4],
    [campus, "coins", -10],
    [campus, "player", ["trainer"]],
    [campus, "session_id", "unused"],
    [campus.lives.trainer, "stamina", 199],
    [campus.town.archiveV1, "diaries", [null]],
    [campus.bookings[0], "id", "missing-student"],
    [campus.town.life.needs[id], "mood", -1],
  ] as const;
  for (const [obj, key, value] of fields) {
    const old = obj[key];
    obj[key] = value;
    expect(() => readBackup(JSON.stringify(data)), key).toThrow();
    obj[key] = old;
  }
  expect(() => readBackup(file.replace('"campus":{', '"campus":{"__proto__":{},'))).toThrow();
  expect(exportBackup(g.a)).toBe(file);
});

it("keeps the original slot and paused panel on storage failure", () => {
  const g = new Campus();
  g.open("backup");
  const previous = g.a;
  const original = saveString(g.a);
  g.onSave = () => { throw Error("quota"); };
  expect(g.importBackup(sample().a)).toBe(false);
  expect(g.a).toBe(previous);
  expect(saveString(g.a)).toBe(original);
  expect(g.page).toBe("backup");
  expect(() => g.save()).not.toThrow();
});

it("downloads a self-contained JSON blob with a descriptive name, then releases the URL", async () => {
  const g = sample();
  const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
  const download = { onclick: () => {} };
  const panel = {
    querySelector: (s: string) => s === "[data-export]" ? download : {},
  } as unknown as HTMLElement;
  vi.useFakeTimers();
  vi.stubGlobal("document", { createElement: () => link, body: { append: vi.fn() } });
  try {
    bindBackup(panel, g);
    download.onclick();
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.download).toMatch(/^tracen-campus-day2-\d{8}\.json$/);
    const blob = resolveObjectURL(link.href)!;
    expect(blob.type).toBe("application/json");
    expect(readBackup(await blob.text())).toEqual(g.a);
    expect(link.remove).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(30_000);
    expect(resolveObjectURL(link.href)).toBeUndefined();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("requires an active preview and explicit confirmation, even if a file finishes reading after closing", async () => {
  const g = new Campus();
  g.open("backup");
  const file = exportBackup(sample().a);
  const chosen = { size: file.length, text: async () => file };
  const input = { isConnected: true, files: [chosen], onchange: async () => {} };
  const confirm = { onclick: () => {} };
  const cancel = { onclick: () => {}, focus: vi.fn() };
  const label = { textContent: "" };
  const preview = { hidden: true, querySelector: () => label };
  const panel = {
    querySelector: (s: string) => s.includes("input") ? input : s.includes("confirm") ? confirm
      : s.includes("cancel") ? cancel : s === ".save-preview" ? preview : { focus: vi.fn() },
  } as unknown as HTMLElement;
  expect(backupPanel(g)).toContain("导出本地存档");
  bindBackup(panel, g);
  await input.onchange();
  expect(label.textContent).toContain("特别周");
  expect(label.textContent).toContain("已解锁角色档 2 个");
  expect(preview.hidden).toBe(false);
  expect(g.a.player).toBe("trainer");
  cancel.onclick();
  confirm.onclick();
  expect(g.a.player).toBe("trainer");
  const slow = input.onchange();
  g.open(null);
  g.open("backup");
  await slow;
  confirm.onclick();
  expect(preview.hidden).toBe(true);
  expect(g.a.player).toBe("trainer");
  bindBackup(panel, g);
  await input.onchange();
  confirm.onclick();
  expect(g.a.player).toBe("special-week");
});

it("migrates older defaults and door positions without forgiving corrupt values", () => {
  const g = sample();
  const file = JSON.parse(exportBackup(g.a));
  file.version = 1;
  const door = g.zone.exits[0]!;
  file.campus.pos = { x: door.x, y: door.y };
  delete file.campus.lives.trainer.tokyoBest;
  delete file.campus.town.life.needs[id];
  const old = readBackup(JSON.stringify(file));
  expect(old.pos).toEqual(door.spawn);
  expect(old.lives.trainer!.tokyoBest).toBe(0);
  expect(old.town.life.needs[id]).toBeDefined();
  file.campus.coins = -1;
  expect(() => readBackup(JSON.stringify(file))).toThrow();
});

it("keeps a teammate recruited on a door on immediate reload and export", () => {
  const g = new Campus();
  go(g, "main_lobby");
  const w = g.walkers.find((w) => w.id === id)!;
  const door = g.zone.exits[0]!;
  g.a.pos = { ...door.spawn };
  Object.assign(w, { x: door.x, y: door.y });
  g.stageFocus = w;
  expect(g.join(id)).toBe(true);
  expect(g.a.companions[0]).toMatchObject(door.spawn);
  expect(readBackup(exportBackup(g.a)).companions).toEqual(g.a.companions);
  Object.assign(g.a.companions[0]!, { x: door.x, y: door.y });
  expect(new Campus(saveString(g.a)).a.companions[0]).toMatchObject(door.spawn);
});
