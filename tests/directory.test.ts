import { expect, it } from "vitest";
import { matchesStudent } from "../src/ui/directory";
import { roster } from "../src/game/life";

it("finds each student and trainer by name and folder spelling", () => {
  for (const [id, name] of Object.entries(roster)) {
    expect(matchesStudent(id, name)).toBe(true);
    expect(matchesStudent(id, id.toUpperCase().replaceAll("-", "_"))).toBe(true);
    expect(matchesStudent(id, "")).toBe(true);
  }
  expect(matchesStudent("mr-c-b", "Mr. C.B")).toBe(true);
  expect(matchesStudent("oguri-cap", "小栗")).toBe(true);
  expect(matchesStudent("gold-ship", "小栗")).toBe(false);
});
