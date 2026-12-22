import { expect, it } from "vitest";
import { Campus } from "../src/game/simulation";
import { journalPanel } from "../src/ui/journal";
import { mapPanel } from "../src/ui/map";

it("keeps the journal specific to the current player and their appointments", () => {
  const g = new Campus();
  expect(journalPanel(g)).toContain('data-do="team"');
  g.change("special-week");
  g.a.bookings.push({ kind: "shopping", day: 2, id: "silence-suzuka", together: false });
  const student = journalPanel(g);
  expect(student).toContain("和无声铃鹿的约定");
  expect(student).toContain('data-do="cancel-date/shopping"');
  expect(student).not.toContain('data-do="team"');
  g.change("akikawa-yayoi");
  const staff = journalPanel(g);
  expect(staff).toContain("批复学生会提案");
  expect(staff).not.toContain("和无声铃鹿的约定");
  expect(staff).not.toContain("合练");
});

it("keeps local map routes and the player's room number when changing map scale", () => {
  const g = new Campus();
  g.change("silence-suzuka");
  g.a.place = "ritto_1f";
  g.populate();
  for (const wide of [true, false]) {
    const panel = mapPanel(g, wide);
    expect(panel).toContain(wide ? "本区详情" : "学园全景");
    expect(panel).toContain('data-do="go/ritto_101"');
    expect(panel).toContain("★ 101 · 特别周 · 无声铃鹿");
    expect(panel).not.toContain('data-do="go/miho_101"');
    expect(panel).toContain('data-do="go/main_lobby"');
  }
});
