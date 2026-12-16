import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import {
  previewTurn,
  sessionRequest,
  stageSnapshot,
  turnRequest,
  type StageSession,
} from "../src/agent/stage";
import { Campus } from "../src/game/simulation";
import { places, world } from "../src/game/world";
import { go } from "./helpers";

const id = "silence-suzuka";
const session: StageSession = {
  schema_version: "agent_stage_session.v1",
  session_id: "fixture",
  user_uuid: "4c47dc5c-63b1-8491-844e-74fb674f4032",
  turn_index: 0,
  participants: [
    { actor: { actor_id: "uma_silence_suzuka", actor_type: "umamusume", display_name: "无声铃鹿" } },
  ],
};
function pair() {
  const g = new Campus();
  g.change("trainer");
  go(g, "main_lobby");
  return { g, create: sessionRequest(g, id), turn: turnRequest(g, session, id, "一起去图书馆吗？") };
}
function response(stage_actions: unknown[]) {
  return { session_id: "fixture", turn_index: 1, schema_version: "agent_stage_turn.v1", stage_actions };
}
it("exposes only one controlled NPC and one trainer, with distinct anchors and no save payload", () => {
  const g = new Campus();
  expect(() => sessionRequest(g, g.walkers[0]!.id)).toThrow(/训练员/);
  g.change("trainer");
  for (const place of places) {
    g.a.place = place;
    g.a.pos = { ...world[place].start };
    g.populate();
    const w = g.walkers[0];
    if (!w) {
      expect(() => stageSnapshot(g, id)).toThrow();
      continue;
    }
    const s = stageSnapshot(g, w.id);
    expect(new Set(s.anchors.map((x) => x.id)).size).toBe(s.anchors.length);
    expect(s.actors.filter((x) => x.control_owner === "player")).toHaveLength(1);
    expect(s.actors.filter((x) => x.control_owner === "agent")).toHaveLength(1);
    expect(JSON.stringify(s)).not.toMatch(/bag|coins|planted|user_uuid|session_id/);
  }
});
it("does not truncate appended dialogue, move the player, accept stale turns or mutate the save", () => {
  const { g, turn } = pair();
  const before = JSON.stringify(g.a);
  const face = { type: "actor.face", actor_id: id, facing: "left" };
  const say = { type: "dialogue.say", actor_id: id, text: "明天见" };
  const answer = response([face, face, face, face, face, say]);
  expect(previewTurn(g, turn, 1, answer, 4).map((x) => x.type)).toEqual([
    ...Array(4).fill("actor.face"),
    "dialogue.say",
  ]);
  expect(
    previewTurn(
      g,
      turn,
      1,
      response([
        { ...face, actor_id: "trainer" },
        { type: "actor.move_to", actor_id: id, anchor_id: "nonexistent" },
        { type: "award", actor_id: id },
      ]),
      4,
    ),
  ).toEqual([]);
  expect(previewTurn(g, turn, 2, answer, 4)).toEqual([]);
  expect(previewTurn(g, turn, 1, { ...answer, session_id: "different" }, 4)).toEqual([]);
  expect(JSON.stringify(g.a)).toBe(before);
  go(g, "corridor");
  expect(previewTurn(g, turn, 1, answer, 4)).toEqual([]);
});
it("round-trips a library request through the Stage v1 action and dialogue envelope", () => {
  const { g, create, turn } = pair();
  expect(create.character_names).toEqual(["无声铃鹿"]);
  expect(turn.actor_bindings[0].agent_actor_id).toBe("uma_silence_suzuka");
  const python = process.env.TRACEN_AGENT_PYTHON;
  const actions = python
    ? JSON.parse(
        execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
          input: JSON.stringify({ create, turn }),
          encoding: "utf8",
        }),
      )
    : [
        { type: "actor.move_to", actor_id: id, anchor_id: "read_19_28" },
        { type: "dialogue.say", actor_id: id, text: "一起看书吧。" },
      ];
  const plan = previewTurn(g, turn, 1, response(actions), 4);
  expect(plan).toMatchObject([
    { type: "actor.move_to", anchor: "read_19_28" },
    { type: "dialogue.say", text: "一起看书吧。" },
  ]);
});
