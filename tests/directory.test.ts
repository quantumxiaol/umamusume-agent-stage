import { expect, it, vi } from "vitest";
import { matchesStudent } from "../src/ui/directory";
import { roster } from "../src/game/life";
import { Campus } from "../src/game/simulation";
import { PeoplePanel } from "../src/ui/people";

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

it("updates just the selected profile without re-creating the filtered list or saving on each click", () => {
  const info = { innerHTML: "" };
  const panel = {
    querySelector: (selector: string) => selector === ".people .person-info" ? info : null,
  } as unknown as HTMLElement;
  vi.stubGlobal("document", panel);
  try {
    const g = new Campus();
    const people = new PeoplePanel(g);
    const writes = vi.fn();
    g.onSave = writes;
    people.command("people");
    people.command("person", "rice-shower");
    expect(people.refresh(panel)).toBe(true);
    expect(info.innerHTML).toContain("米浴");
    expect(info.innerHTML).not.toContain("people-list");
    people.command("panel", "memories");
    people.refresh(panel);
    expect(info.innerHTML).toContain("ties");
    expect(writes).toHaveBeenCalledTimes(1);
    g.open(null);
    expect(writes).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
