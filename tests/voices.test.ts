import { expect, it } from "vitest";
import { residents } from "../src/game/roles";
import { Campus } from "../src/game/simulation";
import { voices } from "../src/game/voices";

it("has two distinct local lines per student, including those without a source chapter", () => {
  expect(Object.keys(voices).sort()).toEqual([...residents].sort());
  const lines = Object.values(voices).flat();
  expect(new Set(lines).size).toBe(residents.length * 2);
  for (const text of lines) {
    expect(text).not.toMatch(/[<>]/);
    expect(text.trim()).toBe(text);
    expect(text.length).toBeGreaterThan(6);
  }
});

it("keeps local character voices alongside trainer proposals and shared daily greetings", () => {
  const g = new Campus();
  const id = "silence-suzuka";
  const contact = { id, ...g.a.pos, moving: false, facing: "down" as const };
  function hear() {
    g.interact(contact);
    if (!g.page || typeof g.page === "string") throw Error("No dialogue");
    return g.page;
  }
  const first = hear();
  expect(first.body).toContain(voices[id][0]);
  expect(first.actions.some((a) => a.label === "我来指导训练")).toBe(true);
  expect(first.contact).toBe(contact);
  g.a.minute = 855;
  expect(hear().body).toContain(voices[id][1]);
  expect(g.a.hearts[id]).toBe(5);
});
