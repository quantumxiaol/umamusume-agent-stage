import { expect, it } from "vitest";
import { residents } from "../src/game/roles";
import { Campus } from "../src/game/simulation";
import { voices, springLine } from "../src/game/voices";

it("has two distinct local lines per student, from the two spring home slots", () => {
  expect(Object.keys(voices).sort()).toEqual([...residents].sort());
  const lines = Object.values(voices).flat().map((v) => v.zh);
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
  expect(first.body).toBe(voices[id][0]!.zh);
  expect(first.notes?.join(" ")).toContain("场边指导");
  expect(first.actions.some((a) => a.label === "我来指导训练")).toBe(true);
  expect(first.contact).toBe(contact);
  g.a.minute = 855;
  expect(hear().body).toBe(voices[id][1]!.zh);
  expect(g.a.hearts[id]).toBe(5);
});

it("selects only a recorded line, keeping direct trainer addresses out of student encounters", () => {
  for (const id of Object.keys(voices) as (keyof typeof voices)[]) {
    const pair = voices[id];
    expect(pair.map((v) => v.voiceId)).toEqual([90006, 91012]);
    for (const minute of [480, 900]) {
      const text = springLine(id, 1, minute, false);
      expect(pair.some((v) => v.zh === text && !v.trainerOnly)).toBe(true);
      expect(text).not.toContain("训练员");
    }
  }
});
