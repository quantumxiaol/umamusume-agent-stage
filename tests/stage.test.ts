import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import {
  prepareTurn,
  previewTurn,
  recoveryRequest,
  sessionRequest,
  stageSnapshot,
  supportsGameTurns,
  turnRequest,
  type StageSession,
} from "../src/agent/stage";
import { Campus } from "../src/game/simulation";
import { acceptInvitation } from "../src/game/invitations";
import { places, world } from "../src/game/world";
import { go } from "./helpers";

const id = "silence-suzuka";
const session: StageSession = {
  schema_version: "agent_stage_session.v1",
  session_id: "fixture",
  user_uuid: "4c47dc5c-63b1-8491-844e-74fb674f4032",
  turn_index: 0,
  participants: [
    { actor: { actor_id: "player", actor_type: "trainer", display_name: "训练员" } },
    { actor: { actor_id: "uma_silence_suzuka", actor_type: "umamusume", display_name: "无声铃鹿" } },
  ],
};
const student: StageSession = {
  ...session,
  participants: [
    { actor: { actor_id: "player", actor_type: "umamusume", display_name: "特别周" } },
    session.participants[1]!,
  ],
};
const caps = {
  schema_version: "agent_stage_api.v1",
  turn_schema_version: "agent_stage_turn.v1",
  live_stage_schema_version: "live_stage.v1",
  player_character: 1,
  client_turn_id: 1,
  world_revision: 1,
  allowed_actions: 1,
  action_results: 1,
  session_recovery: 1,
};
const game = { client_turn_id: "talk-1", world_revision: 7 };
const question = "一起去图书馆吗？";
function pair() {
  const g = new Campus();
  g.change("trainer");
  go(g, "main_lobby");
  return { g, create: sessionRequest(g, id), turn: turnRequest(g, session, id, question) };
}
function response(stage_actions: unknown[]) {
  return { session_id: "fixture", turn_index: 1, schema_version: "agent_stage_turn.v1", stage_actions };
}
it("exposes only one controlled NPC and one trainer, with distinct anchors and no save payload", () => {
  const g = new Campus();
  g.change("special-week");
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
it("requires a student-aware session, carries only confirmed facts and rejects late actions", () => {
  const g = new Campus();
  g.change("special-week");
  go(g, "main_lobby");
  expect(supportsGameTurns({ ...caps, action_results: 0 })).toBe(false);
  expect(() => sessionRequest(g, id, { ...caps, player_character: 0 })).toThrow(/训练员/);
  expect(() => turnRequest(g, session, id, question, game)).toThrow(/会话角色/);
  expect(() => recoveryRequest(g, id, caps, " ")).toThrow();
  const recovered = recoveryRequest(g, id, caps, "已合练一次。");
  expect(recovered.player_character_name).toBe("特别周");
  expect(recovered.confirmed_context).toBe("已合练一次。");
  expect(JSON.stringify(recovered)).not.toMatch(/coins|bag|session_id|pending_actions/);
  const turn = turnRequest(g, student, id, question, game);
  expect(turn.live_stage.actors[0]?.actor_id).toBe("special-week");
  expect(turn.allowed_actions).toEqual(["actor.face", "actor.move_to", "dialogue.say"]);
  const face = { actor_id: id, type: "actor.face", facing: "left", action_id: "f1" };
  const answer = { ...response([face, face, { ...face, action_id: "" }]), ...game };
  expect(previewTurn(g, turn, 1, answer, 4, 7)).toEqual([
    { type: "actor.face", facing: "left", action_id: "f1" },
  ]);
  expect(previewTurn(g, turn, 1, answer, 4, 8)).toEqual([]);
  expect(previewTurn(g, turn, 1, { ...answer, world_revision: 6 }, 4, 7)).toEqual([]);
  expect(previewTurn(g, turn, 1, { ...answer, client_turn_id: "other" }, 4, 7)).toEqual([]);
  const next = turnRequest(g, student, id, "走吧", {
    client_turn_id: "talk-2",
    world_revision: 8,
    action_results: [{ action_id: "f1", status: "completed" }],
  });
  expect(next.action_results).toMatchObject([{ action_id: "f1", status: "completed" }]);
  g.change("trainer");
  expect(previewTurn(g, turn, 1, answer, 4, 7)).toEqual([]);
  go(g, "corridor");
  expect(previewTurn(g, turn, 1, answer, 4, 7)).toEqual([]);
});

it.each(["trainer", "special-week"])("round-trips a library turn as %s", (player) => {
  const g = new Campus();
  g.change(player);
  go(g, "main_lobby");
  const legacy = player === "trainer";
  const metadata = legacy ? undefined : game;
  const create = sessionRequest(g, id, legacy ? undefined : caps);
  const turn = turnRequest(g, legacy ? session : student, id, question, metadata);
  expect(create.character_names).toEqual(["无声铃鹿"]);
  expect(turn.actor_bindings[0].agent_actor_id).toBe("uma_silence_suzuka");
  if (legacy) {
    expect(create).not.toHaveProperty("player_character_name");
    expect(turn).not.toHaveProperty("client_turn_id");
  }
  const followUp = legacy
    ? undefined
    : turnRequest(g, student, id, "那就在这里聊吧。", {
        client_turn_id: "talk-2",
        world_revision: 8,
        action_results: [{ action_id: "fixture", status: "blocked", reason: "桌座已满" }],
      });
  const python = process.env.TRACEN_AGENT_PYTHON;
  const reply = python
    ? JSON.parse(
        execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
          input: JSON.stringify({ create, turn, followUp }),
          encoding: "utf8",
        }),
      )
    : {
        caps,
        session: legacy ? session : student,
        result: {
          ...response([
            {
              type: "actor.move_to",
              actor_id: id,
              anchor_id: "read_19_28",
              ...(legacy ? {} : { action_id: "m1" }),
            },
            { type: "dialogue.say", actor_id: id, text: "一起看书吧。" },
          ]),
          ...metadata,
        },
      };
  if (!legacy) expect(supportsGameTurns(reply.caps)).toBe(true);
  const bound = turnRequest(g, reply.session, id, question, metadata);
  const plan = previewTurn(g, bound, 1, reply.result, 4, metadata?.world_revision);
  expect(plan).toMatchObject([
    { type: "actor.move_to", anchor: "read_19_28" },
    { type: "dialogue.say", text: "一起看书吧。" },
  ]);
  if (!legacy) expect(plan[0]).toHaveProperty("action_id");
});

it("passes the student's current lunch plan to the Agent without exposing the class save", () => {
  const { g } = pair();
  g.waitUntil(660);
  const create = sessionRequest(g, id, caps);
  const turn = turnRequest(g, session, id, "中午有什么打算？", game);
  const activity = g.today(id).find((s) => s.period === "noon")!;
  const context = turn.events[0]!.content;
  expect(context).toContain("饱腹");
  expect(context).toContain("12:15");
  expect(context).toContain(activity.label);
  expect(JSON.stringify(turn)).not.toMatch(/"needs"|"town"|"books"|"lives"/);
  const python = process.env.TRACEN_AGENT_PYTHON;
  if (python) {
    execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
      input: JSON.stringify({ create, turn, lunch: activity.label }),
      encoding: "utf8",
    });
  }
});

it("round-trips an invitation, keeps the original slot and conveys acceptance on the next turn", () => {
  const g = new Campus();
  g.change("special-week");
  go(g, "main_lobby");
  const create = sessionRequest(g, id, caps);
  const metadata = { ...game, invites: true };
  const text = "放学后一起去逛逛吗？";
  const turn = turnRequest(g, student, id, text, metadata);
  const offer = { kind: "shopping", day: 1, id } as const;
  const booked = new Campus(JSON.stringify(g.a));
  expect(acceptInvitation(booked.a, offer)).toBe(true);
  const followUp = turnRequest(booked, student, id, "那就说定了。", {
    client_turn_id: "talk-2", world_revision: 8, invites: true,
    action_results: [{ action_id: "fixture", status: "accepted" }],
  });
  expect(followUp.live_stage.invitation_options?.some((o) => o.kind === "shopping")).toBe(false);
  expect(followUp.events[0]!.content).toContain("已确认的约定");
  const python = process.env.TRACEN_AGENT_PYTHON;
  const reply = python
    ? JSON.parse(execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
        input: JSON.stringify({ create, turn, followUp }), encoding: "utf8",
      }))
    : {
        caps: { ...caps, activity_invites: 1, action_types: ["activity.invite"] },
        session: student, result: { ...game, ...response([
          { type: "activity.invite", actor_id: id, action_id: "offer", kind: "shopping" },
          { type: "dialogue.say", actor_id: id, text: "今天下午四点在晴见花铺见，一起逛街吧？" },
        ]) },
      };
  expect(reply.caps.activity_invites).toBe(1);
  expect(reply.caps.action_types).toContain("activity.invite");
  const bound = turnRequest(g, reply.session, id, text, metadata);
  expect(previewTurn(g, bound, 1, reply.result, 4, metadata.world_revision)).toMatchObject([
    { type: "activity.invite", offer, action_id: expect.any(String) },
    { type: "dialogue.say", text: expect.stringContaining("晴见花铺") },
  ]);
  expect(g.a.bookings).toEqual([]);
});

it("omits unchanged scene events without removing live actors or losing the invitation's actual text", () => {
  const { g } = pair();
  const meta = { ...game, invites: true, planner: true };
  const text = "明天中午十二点半一起去食堂吃饭吧？";
  const first = prepareTurn(g, session, id, text, meta);
  const next = turnRequest(g, session, id, text, { ...meta, client_turn_id: "talk-2" }, first.scene);
  expect(next.events).toEqual([{ event_type: "dialogue", content: text }]);
  expect(next).not.toHaveProperty("scene");
  expect(next.live_stage).toEqual(first.turn.live_stage);
  expect(next.live_stage.actors).toHaveLength(g.walkers.length + 1);
  expect(next.live_stage.anchors).toHaveLength(g.zone.sites.length);
  expect(next.allowed_actions).toContain("activity.invite");
  const answer = {
    ...response([
      { type: "activity.invite", actor_id: id, action_id: "lunch", kind: "meal" },
      { type: "dialogue.say", actor_id: id, text: "好，明天十二点半见。" },
    ]),
    client_turn_id: next.client_turn_id,
    world_revision: next.world_revision,
  };
  expect(previewTurn(g, next, 1, answer, 4, meta.world_revision)[0]).toMatchObject({
    type: "activity.invite", offer: { kind: "meal", day: 2, start: 750 },
  });
});

it("reports a small change to invitation choices without copying the rest of the schedule", () => {
  const { g } = pair();
  const meta = { ...game, invites: true, planner: true };
  const first = prepareTurn(g, session, id, "你好", meta);
  const second = prepareTurn(g, session, id, "今天心情怎么样", meta, first.scene);
  expect(first.turn.events[0]!.content).toContain("周末野餐");
  expect(second.turn.events[0]!.content).toContain("移除周末野餐");
  expect(second.turn.events[0]!.content).not.toMatch(/饱腹|室友|训练场看台|图书馆/);
  expect(second.turn.live_stage.invitation_options).toEqual(
    first.turn.live_stage.invitation_options?.filter((o) => o.kind !== "picnic"),
  );
  const again = prepareTurn(g, session, id, "嗯嗯", meta, second.scene);
  expect(again.turn.events[0]!.content).toContain("周末野餐");
  expect(again.turn.events[0]!.content).not.toContain("训练场看台");
});

it("round-trips planner candidates through Stage and applies only a reconfirmed edit", () => {
  const g = new Campus();
  g.change("special-week");
  go(g,"main_lobby");
  const create=sessionRequest(g,id,caps);
  const metadata={...game,invites:true,planner:true};
  const text="明天中午十二点半一起去食堂吃饭吧？";
  const turn=turnRequest(g,student,id,text,metadata);
  expect(turn.live_stage.invitation_options).toMatchObject([{kind:"meal",operation:"book"}]);
  const line="好呀，明天12:30在食堂见！";
  const python=process.env.TRACEN_AGENT_PYTHON;
  const {session,result}=python
    ? JSON.parse(execFileSync(python,["-B","tools/check_stage_contract.py"],{
        input:JSON.stringify({create,turn,line,kind:"meal"}),encoding:"utf8",
      }))
    : {session:student,result:{...game,...response([
      {type:"activity.invite",actor_id:id,action_id:"lunch",kind:"meal"},
      {type:"dialogue.say",actor_id:id,text:line}
    ])}};
  const bound=turnRequest(g,session,id,text,metadata);
  const plan=previewTurn(g,bound,1,result,4,metadata.world_revision);
  const action=plan[0]!;
  if(action.type!=="activity.invite")throw Error("missing invitation");
  expect(action.offer).toMatchObject({kind:"meal",day:2,start:750});
  expect(g.a.bookings).toEqual([]);
  expect(acceptInvitation(g.a,action.offer)).toBe(true);
  expect(previewTurn(g,bound,1,result,4,metadata.world_revision).some(a=>a.type==="activity.invite")).toBe(false);
  const change=turnRequest(g,session,id,"午餐改到明天一点半吧",metadata);
  expect(change.live_stage.invitation_options).toMatchObject([{kind:"meal",operation:"move"}]);
  expect(change.live_stage.invitation_options![0]!.summary).toContain("13:30");
  const cancel=turnRequest(g,session,id,"取消明天的午餐",metadata);
  expect(cancel.live_stage.invitation_options).toMatchObject([{kind:"meal",operation:"cancel"}]);
  expect(g.a.bookings[0]!.start).toBe(750);
});

it("round-trips a follow action and its completed receipt through the Stage API", () => {
  const { g, create } = pair();
  const w = g.walkers.find((w) => w.id === id)!;
  g.a.pos = { x: w.x + 1, y: w.y };
  const meta = { ...game, company: true, invites: true, planner: true };
  const text = "跟着我走吧";
  const turn = turnRequest(g, session, id, text, meta);
  expect(turn.allowed_actions).toContain("actor.follow");
  expect(turn.allowed_actions).not.toContain("activity.invite");
  const preview = () =>
    response([
      {
        type: "actor.follow",
        actor_id: id,
        target_actor_id: "trainer",
        distance_tiles: 2,
        action_id: "walk",
      },
      { type: "dialogue.say", actor_id: id, text: "嗯，我跟着你走。" },
    ]);
  const copy = new Campus(JSON.stringify(g.a));
  expect(copy.join(id)).toBe(true);
  const followUp = turnRequest(copy, session, id, "准备出发吧。", {
    ...meta,
    client_turn_id: "walk.2",
    world_revision: 8,
    action_results: [{ action_id: "walk", status: "completed" }],
  });
  const python = process.env.TRACEN_AGENT_PYTHON;
  const reply = python
    ? JSON.parse(
        execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
          input: JSON.stringify({ company: true, create, turn, followUp, expected: "已完成" }),
          encoding: "utf8",
        }),
      )
    : { session, result: { ...game, ...preview() } };
  const request = turnRequest(g, reply.session, id, text, meta);
  const actions = previewTurn(g, request, 1, reply.result, 4, 7);
  expect(actions).toMatchObject([{ type: "actor.follow", id, distance: 2 }, { type: "dialogue.say" }]);
  expect(g.a.companions).toHaveLength(0);
  expect(previewTurn(g, request, 1, reply.result, 4, 8)).toEqual([]);
  expect(
    previewTurn(
      g,
      request,
      1,
      { ...reply.result, stage_actions: reply.result.stage_actions.slice(0, 1) },
      4,
      7,
    ),
  ).toEqual([]);
});
