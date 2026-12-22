import { it, expect } from "vitest";
import { exportBackup, readBackup } from "../src/game/backup";
import { Campus } from "../src/game/simulation";
import { editTrainer, rank, salute } from "../src/game/trainer";
import { residents } from "../src/game/roles";
import { trainerPanel, career } from "../src/ui/trainer";
import { sceneFacts } from "../src/agent/scene";
import { choose, visit } from "./helpers";

it("keeps a trainer card isolated, renders it as text and uses it in Stage", () => {
  const g = new Campus();
  expect(editTrainer(g.a, "超".repeat(13), "", "trainer")).toBe(false);
  expect(editTrainer(g.a, "前辈", "</textarea><script>", "trainer-woman")).toBe(true);
  expect(trainerPanel(g.a) + career(g.a)).not.toContain("<script>");
  expect(sceneFacts(g, "special-week").role).toContain("前辈");
  g.a.hearts["special-week"] = 40;
  expect(salute(g.a, "special-week")).toContain("前辈");
  g.change("special-week");
  expect(g.a.trainerProfile).toBeUndefined();
  expect(readBackup(exportBackup(g.a)).lives.trainer?.trainerProfile?.look).toBe("trainer-woman");
  g.change("trainer");
  expect(editTrainer(g.a, " ", "", "trainer-man")).toBe(true);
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
  editTrainer(a, "教练", "", "trainer");
  a.trainerProfile!.records = 3;
  a.trainerProfile!.qualified = 2;
  expect(rank(a)).toBe(3);
});
