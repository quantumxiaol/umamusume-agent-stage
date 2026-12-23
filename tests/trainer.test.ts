import { it, expect } from "vitest";
import { exportBackup, readBackup } from "../src/game/backup";
import { Campus } from "../src/game/simulation";
import { displayName, editTrainer, profile, rank, salute } from "../src/game/trainer";
import { residents } from "../src/game/roles";
import { trainerPanel, career } from "../src/ui/trainer";
import { sceneFacts } from "../src/agent/scene";
import { journalPanel } from "../src/ui/journal";
import { backupPanel } from "../src/ui/backup";
import { motionGallery } from "../src/ui/motions";
import { matchesStudent } from "../src/ui/directory";
import { choose, visit } from "./helpers";

const card = { name: "前辈", gender: "female", ageGroup: "25-29", bio: "</textarea><script>", look: "trainer-woman" };

it("keeps a trainer card isolated, renders it as text and uses it in Stage", () => {
  const g = new Campus();
  expect(editTrainer(g.a, { ...card, name: "超".repeat(13) })).toBe(false);
  expect(editTrainer(g.a, card)).toBe(true);
  expect(trainerPanel(g.a) + career(g.a)).not.toContain("<script>");
  const role = sceneFacts(g, "special-week").role;
  for (const value of ["前辈", "女", "25–29 岁", card.bio]) expect(role).toContain(value);
  expect(role).not.toContain("方针");
  expect(readBackup(exportBackup(g.a)).trainerProfile).toMatchObject(card);
  g.a.hearts["special-week"] = 40;
  expect(salute(g.a, "special-week")).toContain("前辈");
  g.change("special-week");
  expect(g.a.trainerProfile).toBeUndefined();
  expect(displayName(g.a, "trainer")).toBe("前辈");
  expect(sceneFacts(g, "silence-suzuka").role).not.toContain(card.bio);
  expect(editTrainer(g.a, card)).toBe(false);
  expect(readBackup(exportBackup(g.a)).lives.trainer?.trainerProfile?.look).toBe("trainer-woman");
  g.change("trainer");
  expect(editTrainer(g.a, { ...card, name: " ", look: "trainer-man" })).toBe(true);
  expect(g.a.trainerProfile?.name).toBe("训练员");
});

it("shares a single daily solo jog between the flag and river, even without a lead", () => {
  const g = new Campus();
  visit(g, "training_ground", "practice");
  const { minute, stamina } = g.a;
  choose(g, "自主慢跑");
  expect(g.a).toMatchObject({ minute: minute + 25, stamina: stamina - 15, fitness: 1 });
  visit(g, "riverbank", "long_run");
  choose(g, "今日已慢跑");
  expect(g.a.fitness).toBe(1);
  g.nextDay();
  visit(g, "riverbank", "long_run");
  choose(g, "自主慢跑");
  expect(g.a.fitness).toBe(2);
});

it("computes certification from lifetime totals rather than the recent log", () => {
  const a = new Campus().a;
  expect(rank(a)).toBe(0);
  a.knowledge = 10; a.fitness = 3; a.partners["special-week"] = 5;
  expect(rank(a)).toBe(1);
  a.knowledge = 25; a.fitness = 8; a.partners["special-week"] = 15;
  residents.slice(0, 3).forEach(id => a.hearts[id] = 40);
  expect(rank(a)).toBe(2);
  a.knowledge = 45; a.partners["special-week"] = 30;
  residents.slice(0, 8).forEach(id => a.hearts[id] = 60);
  editTrainer(a, card);
  a.trainerProfile!.records = 3;
  a.trainerProfile!.qualified = 2;
  expect(rank(a)).toBe(3);
  a.fitness = 7;
  expect(rank(a)).toBe(1);
  a.fitness = 0;
  expect(rank(a)).toBe(0);
});

it("separates appearance and identity, escapes headings and validates every field", () => {
  const g = new Campus(), a = g.a;
  for (const invalid of [{ gender: "x" }, { ageGroup: "19" }, { bio: "字".repeat(121) }, { look: "toString" }])
    expect(editTrainer(a, { ...card, ...invalid })).toBe(false);
  expect(a.trainerProfile).toBeUndefined();
  expect(editTrainer(a, { ...card, look: "trainer", name: "<i>A&B</i>", bio: "🌱".repeat(120) })).toBe(true);
  expect(profile(a).gender).toBe("female");
  for (const page of [journalPanel(g), backupPanel(g), career(a), trainerPanel(a)]) {
    expect(page).toContain("&lt;i&gt;A&amp;B&lt;/i&gt;");
    expect(page).not.toContain("<i>A");
  }
  const file = JSON.parse(exportBackup(a));
  file.campus.trainerProfile.gender = "unknown";
  expect(() => readBackup(JSON.stringify(file))).toThrow();
});

it.each([true, false])("accepts only trimmed single-line names in backups (active %s)", active => {
  const g = new Campus();
  for (const name of ["北\n原", "北\r原", "北\t原"])
    expect(editTrainer(g.a, { ...card, name })).toBe(false);
  expect(editTrainer(g.a, { ...card, name: "  北 原🌱  " })).toBe(true);
  if (!active) g.change("special-week");
  const backup = exportBackup(g.a);
  const loaded = readBackup(backup);
  expect(displayName(loaded, "trainer")).toBe("北 原🌱");
  const file = JSON.parse(backup);
  const slot = active ? file.campus : file.campus.lives.trainer;
  for (const name of [" 北原", "北原 ", "北\n原", "北\r原", "北\t原", "　", "原".repeat(13)]) {
    slot.trainerProfile.name = name;
    expect(() => readBackup(JSON.stringify(file))).toThrow();
  }
  slot.trainerProfile.name = " 北\t原 ";
  slot.trainerProfile.records = 7;
  const restored = new Campus(JSON.stringify(file.campus)).a;
  expect((active ? restored : restored.lives.trainer!).trainerProfile).toMatchObject({ name: "北 原", records: 7 });
});

it.each([true, false])("migrates v2 trainer cards in automatic and manual saves (active %s)", active => {
  const g = new Campus();
  if (!active) g.change("special-week");
  const file = JSON.parse(exportBackup(g.a));
  file.version = 2;
  const slot = active ? file.campus : file.campus.lives.trainer;
  slot.trainerProfile = {
    name: "小北", policy: "每天散步", look: "trainer-man", records: 4, qualified: 1, days: 34, notified: 2,
  };
  for (const loaded of [readBackup(JSON.stringify(file)), new Campus(JSON.stringify(file.campus)).a]) {
    const t = (active ? loaded : loaded.lives.trainer!).trainerProfile;
    expect(t).toEqual({
      name: "小北", bio: "每天散步", look: "trainer-man", gender: "unspecified", ageGroup: "unspecified",
      records: 4, qualified: 1, days: 34, notified: 2,
    });
    expect(readBackup(exportBackup(loaded))).toEqual(loaded);
  }
  file.version = 3;
  expect(() => readBackup(JSON.stringify(file))).toThrow();
});

it("opens every trainer look in its own motion preview without adding a playable identity", () => {
  for (const look of ["trainer", "trainer-man", "trainer-woman"] as const)
    expect(motionGallery("trainer", false, look)).toContain('value="' + look + '" selected');
  expect(matchesStudent("trainer", "北原", "北原训练员")).toBe(true);
  expect(matchesStudent("trainer-woman", "女训练员")).toBe(true);
});

it("delivers every newly earned rank once even if one jog clears the last two ranks", () => {
  const g = new Campus(), a = g.a;
  a.knowledge = 45; a.partners["special-week"] = 30;
  residents.slice(0, 8).forEach(id => a.hearts[id] = 60);
  editTrainer(a, card);
  a.trainerProfile!.records = 5;
  a.fitness = 3;
  g.nextDay();
  a.fitness = 8;
  g.nextDay();
  g.nextDay();
  const promotions = a.mail!.box.filter(l => l.kind === "promotion");
  expect(promotions.map(l => l.text.slice(5, 7))).toEqual(["正规", "资深", "特级"]);
  expect(a.trainerProfile!.notified).toBe(3);
});
