import { execFileSync } from "node:child_process";
import { expect, it, vi } from "vitest";
import { StageError, type Endpoint, type Transport } from "../src/agent/client";
import { Conversation } from "../src/agent/conversation";
import { stageSnapshot, type StageSession, type turnRequest } from "../src/agent/stage";
import { removePin, sharedHistory } from "../src/game/community";
import { roster } from "../src/game/life";
import { free } from "../src/game/navigation";
import { editTrainer } from "../src/game/trainer";
import { Campus } from "../src/game/simulation";
import { dist, point, type Point } from "../src/game/world";
import { go } from "./helpers";

type Turn = ReturnType<typeof turnRequest>;
const id = "silence-suzuka";
const caps = {
  schema_version: "agent_stage_api.v1", turn_schema_version: "agent_stage_turn.v1",
  live_stage_schema_version: "live_stage.v1", max_stage_actions_per_turn: 4,
  player_character: 1, world_revision: 1, client_turn_id: 1, allowed_actions: 1,
  action_results: 1, session_recovery: 1,
};
const move = { actor_id: id, type: "actor.move_to", anchor_id: "news_36_17", action_id: "move-1" };
const face = { actor_id: id, type: "actor.face", facing: "left", action_id: "face-1" };
function result(turn: Turn, index: number, actions: unknown[] = []) {
  return {
    schema_version: "agent_stage_turn.v1", session_id: turn.session_id,
    client_turn_id: turn.client_turn_id, world_revision: turn.world_revision,
    turn_index: index,
    stage_actions: [...actions, { type: "dialogue.say", actor_id: turn.actor_bindings[0].stage_actor_id, text: "去看看吧。" }],
  };
}

function setup(respond: (turn: Turn, n: number) => unknown, legacy = false, company = false) {
  const g = new Campus();
  if (!legacy) g.change("special-week");
  g.a.place = "main_lobby";
  g.a.pos = point(22, 30);
  g.populate();
  const w = g.walkers.find((npc) => npc.id === id)!;
  g.interact(w);
  const calls: { route: Endpoint; body: unknown; signal: AbortSignal }[] = [];
  let n = 0,
    nextSession = 0;
  const api: Transport = async (route, signal, body) => {
    calls.push({ route, body, signal });
    if (route === "capabilities")
      return legacy
        ? { ...caps, player_character: 0 }
        : company
          ? { ...caps, action_types: ["actor.follow", "actor.stop_follow"] }
          : caps;
    if (route === "turn") return respond(body as Turn, ++n);
    const name = (body as {character_names: string[]}).character_names[0]!;
    const session: StageSession = {
      schema_version: "agent_stage_session.v1",
      user_uuid: "abc",
      session_id: "session-" + ++nextSession,
      turn_index: 0,
      participants: [
        {
          actor: {
            actor_type: g.a.player === "trainer" ? "trainer" : "umamusume",
            actor_id: "player",
            display_name: roster[g.a.player]!,
          },
        },
        { actor: { actor_type: "umamusume", actor_id: name === roster[id] ? "uma_silence_suzuka" : "hayakawa_tazuna", display_name: name } },
      ],
    };
    return session;
  };
  const chat = new Conversation(g, api);
  const start = point(w.x, w.y);
  const requests = () => calls.filter((c) => c.route === "turn").map((c) => c.body as Turn);
  return { g, w, chat, calls, requests, start };
}
function at(w: Point) { return point(w.x, w.y); }

it("reuses a session across re-entry and map changes while always posting the complete live snapshot", async () => {
  const { g, w, chat, calls, requests } = setup((t, n) => result(t, n, n === 1 ? [face] : []));
  await chat.open(w);
  await chat.send("看看旁边吧。");
  chat.close();
  g.open(null);
  g.interact(w);
  await chat.open(w);
  await chat.send("看见了吗？");
  expect(requests()[1]!.live_stage).toEqual(stageSnapshot(g, id));
  expect(requests()[1]!.events).toEqual([{ event_type: "dialogue", content: "看见了吗？" }]);
  expect(requests()[1]!.action_results).toEqual([{ action_id: face.action_id, status: "completed" }]);
  chat.close();
  g.open(null);
  expect(g.join(id)).toBe(true);
  go(g, "corridor");
  const companion = g.walkers.find((a) => a.id === id)!;
  g.interact(companion);
  await chat.open(companion);
  await chat.send("现在我们在哪儿？");
  const [turn, followUp, revisit] = requests();
  expect(revisit!.session_id).toEqual(turn!.session_id);
  expect(revisit!.live_stage).toEqual(stageSnapshot(g, id));
  expect(revisit!.actor_bindings[0].scene_id).toBe("corridor");
  expect(revisit!.events[0]!.content).toContain("走廊");
  expect(revisit!.events[0]!.content).not.toMatch(/主楼大厅|室友|饱腹/);
  expect(revisit!.action_results).toEqual([]);
  expect(calls.map((c) => c.route)).toEqual(["capabilities", "sessions", "turn", "turn", "turn"]);
  const python = process.env.TRACEN_AGENT_PYTHON;
  if (python) {
    execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
      input: JSON.stringify({ create: calls[1]!.body, turn, followUp, revisit, expected: "已完成" }),
      encoding: "utf8",
    });
  }
});

it("isolates each player/partner's history and receipts, and forgets every pair in a new game", async () => {
  const indexes = new Map<string, number>();
  const { g, chat, requests, calls } = setup((t) => {
    const index = (indexes.get(t.session_id) ?? 0) + 1;
    indexes.set(t.session_id, index);
    return result(t, index, index === 1 && t.session_id === "session-1" ? [face] : []);
  });
  const speak = async (who: string, text: string) => {
    if (g.a.place !== "main_lobby") go(g, "main_lobby");
    const partner = g.walkers.find((npc) => npc.id === who)!;
    g.interact(partner);
    await chat.open(partner);
    await chat.send(text);
    expect(chat.phase).toBe("ready");
    chat.close();
    g.open(null);
    return chat.history.map((h) => h.question);
  };
  await speak(id, "只告诉你");
  expect(await speak("hayakawa-tazuna", "请问")).toEqual(["请问"]);
  g.change("trainer");
  expect(await speak(id, "早安")).toEqual(["早安"]);
  g.change("special-week");
  expect(await speak(id, "继续")).toEqual(["只告诉你", "继续"]);
  g.nextDay();
  g.waitUntil(480);
  await speak(id, "新的一天");
  expect(requests()[4]!.events[0]!.content).toContain("春 2 日");
  g.reset();
  g.change("special-week");
  expect(await speak(id, "重新开始")).toEqual(["重新开始"]);
  expect(requests().map((r) => r.session_id)).toEqual([1,2,3,1,1,4].map((n) => "session-" + n));
  expect(requests().map((r) => r.action_results?.length)).toEqual([0,0,0,1,0,0]);
  expect(calls.filter((c) => c.route === "sessions/recover")).toHaveLength(0);
  expect(JSON.stringify(g.a)).not.toMatch(/session_id|只告诉你/);
});

it("moves around students with the clock paused, confirms results and rejoins the schedule on foot", async () => {
  const { g, w, chat, calls, requests, start } = setup((turn, n) => result(turn, n, n === 1 ? [move, face] : []));
  const other = g.walkers.find((a) => a.id !== id)!;
  Object.assign(other, point(35, 18));
  const before = JSON.stringify(g.a);
  const grid = g.zone.blocked.slice();
  await chat.open(w);
  expect(calls.map((c) => c.route)).toEqual(["capabilities"]);
  await chat.send("一起去公告栏吗？");
  expect(chat.phase).toBe("walking");
  await chat.send("不要重复提交");
  expect(requests()).toHaveLength(1);
  for (let i = 0; i < 200 && chat.phase === "walking"; i++) {
    const old = at(w);
    g.tick(0.05);
    chat.tick(0.05);
    expect(dist(w, old)).toBeLessThanOrEqual(0.251);
    expect(free(g.zone, w.x, w.y)).toBe(true);
    expect(dist(w, other)).toBeGreaterThan(1);
  }
  expect(chat.phase).toBe("ready");
  expect(dist(w, point(36, 17))).toBeLessThan(2);
  expect(w.y).toBeGreaterThanOrEqual(17);
  expect(Math.abs(w.x - other.x)).toBeGreaterThanOrEqual(1.7);
  expect(w.facing).toBe("left");
  expect(JSON.stringify(g.a)).toBe(before);
  expect(g.zone.blocked).toEqual(grid);
  await chat.send("看到了吗？");
  expect(requests()[1]!.action_results).toEqual([
    { action_id: "move-1", status: "completed" }, { action_id: "face-1", status: "completed" },
  ]);
  expect(requests()[1]!.world_revision).toBeGreaterThan(requests()[0]!.world_revision!);
  const end = at(w);
  chat.close();
  g.open(null);
  g.tick(0.05);
  expect(at(w)).toEqual(end);
  for (let i = 0; i < 200; i++) g.tick(0.05);
  expect(at(w)).toEqual(start);
  expect(g.stageFocus).toBeUndefined();
});
it("blocks unknown sites, ignores unbound speakers and reports interrupted proposals once", async () => {
  const { w, chat, requests } = setup((turn, n) => result(turn, n, n === 1 ? [
    { ...move, action_id: "missing", anchor_id: "unknown" },
    { ...face, actor_id: "special-week" }, move, face,
  ] : []));
  await chat.open(w);
  await chat.send("出发");
  chat.tick(0.05);
  chat.interrupt();
  const stopped = at(w);
  chat.tick(1);
  expect(at(w)).toEqual(stopped);
  await chat.send("再等等");
  expect(requests()[1]!.action_results).toEqual([
    { action_id: "missing", status: "blocked", reason: "目标不在本区" },
    { action_id: "move-1", status: "interrupted" }, { action_id: "face-1", status: "interrupted" },
  ]);
  await chat.send("下一句");
  expect(requests()[2]!.action_results).toEqual([]);
});
it("rejects stale replies after the user leaves, switches character or resets the save", async () => {
  for (const operation of ["leave", "change", "reset", "cancel"]) {
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => { release = resolve; });
    const { g, w, chat, calls, start } = setup(async (t) => {
      await delayed;
      return result(t, 1, [move]);
    });
    await chat.open(w);
    const pending = chat.send("稍等一下");
    await vi.waitFor(() => expect(calls.at(-1)!.route).toBe("turn"));
    if (operation === "leave") g.travel("corridor");
    if (operation === "change") g.change("trainer");
    if (operation === "reset") g.reset();
    if (operation === "cancel") chat.interrupt();
    chat.tick(0.02);
    expect(calls.at(-1)!.signal.aborted).toBe(true);
    release();
    await pending;
    chat.tick(0.05);
    expect(chat.history).toEqual([]);
    expect(at(w)).toEqual(start);
  }
});
it("retries a timeout with exactly the same body and rebuilds an expired session using local facts", async () => {
  const { w, chat, requests, calls } = setup((turn, n) => {
    if (n === 1) throw new StageError(504, "timeout");
    if (n === 3) throw new StageError(404, "gone");
    return result(turn, 1, [face]);
  });
  await chat.open(w);
  await chat.send("第一句");
  expect(chat.canRetry).toBe(true);
  await chat.send("第一句");
  expect(requests()[1]).toEqual(requests()[0]);
  await chat.send("第二句");
  expect(chat.history).toHaveLength(2);
  expect(requests()[3]!.session_id).toBe("session-2");
  expect(requests()[3]!.action_results).toEqual([]);
  expect(requests()[3]!.events).toEqual([{ event_type: "dialogue", content: "第二句" }]);
  expect(calls.map((c) => c.route)).toEqual(["capabilities", "sessions", "turn", "turn", "turn", "sessions/recover", "turn"]);
  const recovery = calls.find((c) => c.route === "sessions/recover")!;
  expect(recovery.body).toMatchObject({ player_character_name: "特别周", confirmed_context: expect.stringContaining("主楼大厅") });
  expect(JSON.stringify(recovery.body)).not.toMatch(/第一句|第二句|session_id|coins|action_id|bag/);
});
it("accepts the legacy trainer contract and refuses to silently switch a student into a trainer", async () => {
  const { w, chat, g, requests, calls } = setup((t) => result(t, 1), true);
  await chat.open(w);
  await chat.send("早上好");
  expect(requests()[0]).not.toHaveProperty("world_revision");
  expect(chat.history).toHaveLength(1);
  chat.close();
  g.change("special-week");
  g.a.place = "main_lobby";
  g.a.pos = point(22, 30);
  g.populate();
  const again = g.walkers.find((a) => a.id === id)!;
  g.interact(again);
  await chat.open(again);
  expect(chat.hint).toMatch(/训练员/);
  await chat.send("你好呀");
  expect(calls.filter((c) => c.route === "sessions")).toHaveLength(1);
});
it("honors the cooldown and rejects mismatched IDs even if a reply contains a movement", async () => {
  const { chat, w, requests, start } = setup((turn, n) => {
    if (n === 1) throw new StageError(429, "慢一点", 5);
    return { ...result(turn, 1, [move]), client_turn_id: "unrelated" };
  });
  vi.useFakeTimers();
  try {
    await chat.open(w);
    await chat.send("你好");
    expect(chat.cooldown).toBe(5);
    await chat.send("你好");
    expect(requests()).toHaveLength(1);
    vi.advanceTimersByTime(5000);
    await chat.send("你好");
    expect(chat.phase).toBe("error");
    expect(at(w)).toEqual(start);
    expect(chat.history).toHaveLength(0);
  } finally { vi.useRealTimers(); }
});

it("does not recreate a rate-limited session or lose its unacknowledged action receipt", async () => {
  const { chat, w, calls, requests } = setup((turn, n) => {
    if (n === 2) throw new StageError(429, "慢一点", 5);
    return result(turn, n === 1 ? 1 : 2, n === 1 ? [face] : []);
  });
  vi.useFakeTimers();
  try {
    await chat.open(w);
    await chat.send("向左看");
    await chat.send("等等");
    chat.close();
    vi.advanceTimersByTime(5000);
    await chat.open(w);
    await chat.send("好啦");
    expect(chat.phase).toBe("ready");
    expect(calls.filter((c) => c.route === "sessions")).toHaveLength(1);
    expect(requests()[2]!.action_results).toEqual([{action_id: face.action_id, status: "completed"}]);
    expect(requests()[2]!.events).toEqual([{event_type: "dialogue", content: "好啦"}]);
  } finally {
    vi.useRealTimers();
  }
});

it("pins a clipped conversation only on request and removes both copies without leaking it to other roles", async () => {
  const { g, w, chat, requests } = setup((turn, n) => result(turn, n));
  await chat.open(w);
  await chat.send("我的<小秘密>" + "花".repeat(300));
  expect(JSON.stringify(g.a)).not.toContain("小秘密");
  chat.pin(0);
  chat.pin(0);
  await chat.send("还记得吗");
  expect(requests()[1]!.events[0]!.content).toContain("小秘密");
  await chat.send("接着聊吧");
  expect(requests()[2]!.events).toEqual([{event_type: "dialogue", content: "接着聊吧"}]);
  chat.close();
  const after = new Campus(JSON.stringify(g.a));
  const notes = after.a.town.books[id]!.events.filter((e) => e.kind === "pin");
  expect(notes).toHaveLength(1);
  expect(notes[0]!.note!.length).toBeLessThan(160);
  expect(sharedHistory(after.a, id)).toContain("小秘密");
  expect(sharedHistory(after.a, "tokai-teio")).not.toContain("小秘密");
  after.change("trainer");
  expect(sharedHistory(after.a, id)).not.toContain("小秘密");
  after.change("special-week");
  removePin(after.a, after.a.town.books["special-week"]!.events.find((e) => e.kind === "pin")!);
  expect(JSON.stringify(after.a)).not.toContain("小秘密");
});

const follow = {
  type: "actor.follow",
  actor_id: id,
  target_actor_id: "special-week",
  action_id: "follow",
  distance_tiles: 3,
};
it("requires consent before walking together or leaving, and reports each decision on the next turn", async () => {
  const { chat, g, w, requests } = setup(
    (t, n) =>
      result(t, n, [n === 1 ? follow : { type: "actor.stop_follow", actor_id: id, action_id: "bye" + n }]),
    false,
    true,
  );
  await chat.open(w);
  await chat.send("跟我走");
  expect(chat.companyProposal).toMatchObject({ type: "actor.follow" });
  expect(g.a.companions).toHaveLength(0);
  await chat.send("再说一次");
  expect(requests()).toHaveLength(1);
  chat.decide(true);
  chat.decide(true);
  expect(g.companion(id)).toMatchObject({ distance: 3 });
  await chat.send("你先回去吧");
  expect(requests()[1]!.allowed_actions).toContain("actor.stop_follow");
  expect(requests()[1]!.allowed_actions).not.toContain("actor.follow");
  expect(requests()[1]!.action_results).toEqual([{ action_id: "follow", status: "completed" }]);
  expect(requests()[1]!.live_stage.actors.find((a) => a.actor_id === id)).toMatchObject({
    following_actor_id: "special-week",
    follow_distance_tiles: 3,
  });
  chat.decide(false);
  expect(g.a.companions).toHaveLength(1);
  await chat.send("就到这里啦");
  expect(requests()[2]!.action_results![0]).toMatchObject({ status: "interrupted" });
  chat.decide(true);
  chat.close();
  expect(g.a.companions).toHaveLength(0);
});
it("rejects a different target, unconfirmed departures, invalid distances and older servers", async () => {
  for (const variant of ["wrong", "distance", "close", "old", "conflict"]) {
    const { chat, g, w } = setup(
      (t, n) =>
        result(t, n, [
          {
            ...follow,
            ...(variant === "wrong"
              ? { target_actor_id: "trainer" }
              : variant === "distance"
                ? { distance_tiles: 7 }
                : {}),
          },
        ]),
      false,
      variant !== "old",
    );
    await chat.open(w);
    await chat.send("跟我走");
    if (variant === "close") chat.close();
    if (variant === "conflict") g.a.minute = 910;
    chat.decide(true);
    expect(g.a.companions).toHaveLength(0);
    chat.close();
  }
});

it("refreshes a changed trainer card without re-identifying the player or repeating it every turn", async () => {
  const { g, chat, requests, calls } = setup((turn, index) => result(turn, index));
  g.change("trainer");
  go(g, "main_lobby");
  const w = g.walkers.find(npc => npc.id === id)!;
  const card = { name: "北原", gender: "male", ageGroup: "30-39", look: "trainer-man", bio: "来自府中" };
  editTrainer(g.a, card);
  g.interact(w);
  await chat.open(w);
  await chat.send("早上好");
  const first = requests()[0]!;
  expect(first.live_stage).toEqual(stageSnapshot(g, id));
  expect(first.events[0]!.content).toContain(card.bio);
  chat.close();
  g.open(null);
  editTrainer(g.a, { ...card, name: "小北", bio: "喜欢摄影" });
  g.interact(w);
  await chat.open(w);
  await chat.send("有空吗");
  await chat.send("今天呢");
  const [, second, third] = requests();
  expect(second!.events[0]!.content).toContain("喜欢摄影");
  expect(third!.events).toEqual([{ event_type: "dialogue", content: "今天呢" }]);
  expect(third!.live_stage).toEqual(stageSnapshot(g, id));
  expect(calls.filter(c => c.route.startsWith("sessions"))).toHaveLength(1);
  chat.pin(2);
  expect(sharedHistory(g.a, id)).toContain("小北「今天呢」");
});
