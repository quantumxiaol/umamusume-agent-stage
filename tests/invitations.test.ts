import { expect, it } from "vitest";
import type { Transport } from "../src/agent/client";
import { Conversation } from "../src/agent/conversation";
import { confirmedFacts, type turnRequest } from "../src/agent/stage";
import { acceptInvitation, activities, availableInvitations, type Activity } from "../src/game/invitations";
import { fresh, restore, roster } from "../src/game/life";
import { free } from "../src/game/navigation";
import { Campus } from "../src/game/simulation";
import { point, world } from "../src/game/world";
import { choose, go, lap, reload, talk, visit, walk } from "./helpers";

const npc = "silence-suzuka";
type Turn = ReturnType<typeof turnRequest>;

async function offer(kind: Activity, opts: { partner?: string; day?: number; legacy?: boolean; plain?: boolean } = {}) {
  const id = opts.partner ?? npc;
  const g = new Campus();
  g.change("special-week");
  g.a.day = opts.day ?? 1;
  g.a.place = "main_lobby";
  g.a.pos = point(22, 30);
  g.populate();
  const w = g.walkers.find((a) => a.id === id) ?? { ...g.walkers[0]!, id };
  if (!g.walkers.includes(w)) g.walkers.push(w);
  g.interact(w);
  const turns: Turn[] = [];
  const api: Transport = async (route, _signal, data) => {
    if (route === "capabilities") return {
      schema_version: "agent_stage_api.v1", turn_schema_version: "agent_stage_turn.v1",
      live_stage_schema_version: "live_stage.v1", max_stage_actions_per_turn: 4,
      player_character: 1, world_revision: 1, client_turn_id: 1, allowed_actions: 1,
      action_results: 1, activity_invites: opts.legacy ? 0 : 1, action_types: ["activity.invite"],
    };
    if (route === "sessions") return {
      schema_version: "agent_stage_session.v1", user_uuid: "user", session_id: "session", turn_index: 0,
      participants: [
        { actor: { actor_type: "umamusume", actor_id: "player", display_name: "特别周" } },
        { actor: { actor_type: "umamusume", actor_id: "card", display_name: roster[id] } },
      ],
    };
    const t = data as Turn;
    turns.push(t);
    const proposal = { type: "activity.invite", actor_id: id, action_id: "plan-1", kind, day: 100,
      location: "虚构地点", coins: 10000, status: "accepted" };
    return {
      schema_version: "agent_stage_turn.v1", session_id: t.session_id,
      client_turn_id: t.client_turn_id, world_revision: t.world_revision, turn_index: turns.length,
      stage_actions: [
        ...(turns.length === 1 && !opts.plain ? [proposal, proposal] : []),
        { type: "dialogue.say", actor_id: id, text: "好，一起去吧！" },
      ],
    };
  };
  const chat = new Conversation(g, api);
  await chat.open(w);
  const before = JSON.stringify(g.a);
  await chat.send("我们一起去好吗？");
  expect(JSON.stringify(g.a)).toEqual(before);
  return { chat, g, turns, w };
}

it("books only with explicit consent, saves immediately and submits one acceptance", async () => {
  const { g, chat, turns } = await offer("practice");
  const original = JSON.stringify(g.a);
  expect(chat.proposal?.offer).toEqual({ kind: "practice", day: 1, id: npc });
  expect(turns[0]!.live_stage.invitation_options).toHaveLength(3);
  expect(turns[0]!.events[0]!.content).toContain("训练场看台");
  await chat.send("跳过确认");
  expect(turns).toHaveLength(1);
  const writes: string[] = [];
  g.onSave = (a) => writes.push(JSON.stringify(a));
  chat.decide(true);
  chat.decide(true);
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0]!)).toEqual({ ...JSON.parse(original), plan: { id: npc, state: "accepted" } });
  await chat.send("记得约定吗？");
  expect(turns[1]!.action_results).toEqual([{ action_id: "plan-1", status: "accepted" }]);
  expect(turns[1]!.events[0]!.content).toContain("已约好");
  expect(turns[1]!.live_stage.invitation_options?.some((o) => o.kind === "practice")).toBe(false);
  await chat.send("再见");
  expect(turns[2]!.action_results).toEqual([]);
});

it("distinguishes spoken promises, older services, refusals, closing, and an offer that becomes invalid", async () => {
  for (const opts of [{ plain: true }, { legacy: true }]) {
    const { chat, g, turns } = await offer("picnic", opts);
    expect(chat.proposal).toBeUndefined();
    if ("legacy" in opts) expect(turns[0]!.allowed_actions).not.toContain("activity.invite");
    chat.decide(true);
    expect(g.a.bookings).toEqual([]);
  }
  const { g, chat, w, turns } = await offer("picnic");
  chat.close();
  expect(g.a.bookings).toEqual([]);
  await chat.open(w);
  await chat.send("还没决定");
  expect(turns[1]!.action_results?.[0]?.status).toBe("interrupted");
  const decline = await offer("practice");
  decline.chat.decide(false);
  decline.chat.decide(true);
  expect(decline.g.a.plan).toBeNull();
  await decline.chat.send("下次吧");
  expect(decline.turns[1]!.action_results?.[0]?.status).toBe("declined");
  const conflict = await offer("shopping");
  conflict.g.a.plan = { id: "tokai-teio", state: "accepted" };
  conflict.chat.decide(true);
  expect(conflict.g.a.bookings).toEqual([]);
  await conflict.chat.send("改天");
  expect(conflict.turns[1]!.action_results?.[0]?.status).toBe("blocked");
});

it("brings a rotating student to practice, runs a joint lap, and stores the result", async () => {
  const partner = "rice-shower";
  const { g, chat } = await offer("practice", { partner });
  chat.decide(true);
  chat.close();
  g.waitUntil(900);
  const after = reload(g);
  go(after, "training_ground");
  expect(after.walkers.filter((w) => w.id === partner)).toHaveLength(1);
  talk(after, partner);
  choose(after, "一起去起点");
  walk(after);
  choose(after, "开始合练");
  expect(after.a.lives[partner]).toMatchObject({ stamina: 85, fitness: 0 });
  lap(after);
  expect(after.a.partners[partner]).toBe(1);
  expect(reload(after).a.lives[partner]).toMatchObject({
    stamina: 85, fitness: 1, coins: 300, partners: { "special-week": 1 }, hearts: { "special-week": 15 },
  });
  after.nextDay();
  expect(reload(after).a.memory?.id).toBe(partner);
});

it("keeps a weekend picnic through five nights, waits for a bento and switches to the shared outing", async () => {
  const { g, chat } = await offer("picnic");
  expect(chat.proposal?.offer.day).toBe(6);
  chat.decide(true);
  chat.close();
  let loaded = reload(g);
  for (let k = 0; k < 5; k++) {
    loaded.nextDay();
    loaded = reload(loaded);
    expect(loaded.a.bookings[0]?.day).toBe(6);
  }
  visit(loaded, "station", "outing");
  expect(loaded.notice).toContain("约定");
  loaded.waitUntil(600);
  go(loaded, "park");
  expect(loaded.walkers.find((w) => w.id === npc)).toMatchObject(activities.picnic.pos);
  visit(loaded, "park", "picnic");
  choose(loaded, "开始野餐");
  expect(loaded.a.outing).toBeNull();
  expect(loaded.a.bookings[0]?.id).toBe(npc);
  loaded.a.bag.bento = 1;
  const hearts = loaded.a.hearts[npc] ?? 0;
  visit(loaded, "park", "picnic");
  choose(loaded, "开始野餐");
  expect(loaded.a.outing).toBe(npc);
  expect(loaded.a.bookings).toEqual([]);
  expect(loaded.a.hearts[npc]).toBe(hearts + 12);
  expect(loaded.a.bag.bento).toBe(0);
  expect(reload(loaded).a.outing).toBe(npc);
});

it("walks to the cafe together without charging the player or awarding a second outing", async () => {
  const { g, chat } = await offer("shopping");
  chat.decide(true);
  chat.close();
  g.waitUntil(960);
  go(g, "shopping_street");
  expect(g.walkers.find((w) => w.id === npc)).toMatchObject(activities.shopping.pos);
  talk(g, npc);
  choose(g, "一起逛逛");
  walk(g);
  const after = reload(g);
  expect(after.a.bookings[0]?.together).toBe(true);
  const before = after.a.hearts[npc]!, coins = after.a.coins;
  visit(after, "shopping_street", "coffee");
  choose(after, "一起坐坐");
  expect(after.a.bookings).toEqual([]);
  expect(after.a.hearts[npc]).toBe(before + 6);
  expect(reload(after).a.lives[npc]?.hearts["special-week"]).toBe(before + 6);
  expect(after.a.coins).toBe(coins);
  expect(after.a.done).toContain("shopping:" + npc);
  expect(availableInvitations(after.a, npc).some((o) => o.kind === "shopping")).toBe(false);
});

it("respects day boundaries, schedule conflicts, cancellations, identity and older saves", () => {
  for (const slot of Object.values(activities)) expect(free(world[slot.place], slot.pos.x, slot.pos.y)).toBe(true);
  const a = fresh();
  a.day = 6;
  a.minute = 884;
  expect(availableInvitations(a, npc).find((o) => o.kind === "picnic")?.day).toBe(7);
  expect(availableInvitations(a, npc).some((o) => o.kind === "practice")).toBe(false);
  expect(acceptInvitation(a, { kind: "shopping", day: 6, id: a.player })).toBe(false);
  const old = JSON.stringify(a, (key, value) => key === "bookings" ? undefined : value);
  const g = new Campus(old);
  expect(g.a.day).toBe(6);
  expect(acceptInvitation(g.a, { kind: "shopping", day: 6, id: npc })).toBe(true);
  expect(restore(JSON.stringify({ ...g.a, bookings: [{ ...g.a.bookings[0], day: 777 }] }))).toMatchObject({day:6,bookings:[]});
  g.cancelBooking("shopping");
  expect(g.a.bookings).toEqual([]);
  expect(acceptInvitation(g.a, { kind: "shopping", day: 6, id: npc })).toBe(true);
  g.waitUntil(1200);
  go(g, "shopping_street");
  expect(g.walkers.some((w) => w.id === npc)).toBe(false);
  g.nextDay();
  expect(g.a.bookings).toEqual([]);
});

it("reserves separate days, blocks a double booking and cancels only the chosen activity", () => {
  const g = new Campus();
  expect(acceptInvitation(g.a, { kind: "picnic", id: npc, day: 6 })).toBe(true);
  expect(acceptInvitation(g.a, { kind: "shopping", id: "rice-shower", day: 1 })).toBe(true);
  expect(availableInvitations(g.a, npc)).toEqual([]);
  const after = reload(g);
  expect(after.a.bookings.map((b) => b.day)).toEqual([1, 6]);
  after.change(npc);
  expect(after.a.player).toBe("trainer");
  after.cancelBooking("shopping");
  expect(acceptInvitation(after.a, { kind: "practice", id: npc, day: 1 })).toBe(true);
  expect(acceptInvitation(after.a, { kind: "shopping", id: npc, day: 1 })).toBe(false);
  after.cancelBooking("practice");
  expect(after.a.plan).toBeNull();
  expect(reload(after).a.bookings).toMatchObject([{ kind: "picnic", day: 6, id: npc }]);
});

it("reports cancellation after an earlier acceptance and forgets it when the pair rebooks", async () => {
  const { g, chat, turns } = await offer("picnic");
  chat.decide(true);
  chat.close();
  g.cancelBooking("picnic");
  expect(confirmedFacts(reload(g), npc)).toContain("取消了双方的周末野餐");
  expect(confirmedFacts(g, "rice-shower")).not.toContain("取消");
  const partner = g.walkers.find((w) => w.id === npc)!;
  g.interact(partner);
  await chat.open(partner);
  await chat.send("刚刚的安排有变。");
  expect(turns[1]!.action_results?.[0]?.status).toBe("accepted");
  expect(turns[1]!.events[0]!.content).toContain("后来在手帐取消");
  chat.close();
  expect(acceptInvitation(g.a, { kind: "picnic", id: npc, day: 6 })).toBe(true);
  expect(confirmedFacts(g, npc)).not.toContain("取消");
});

it("restores an expired picnic alongside a new outing without treating the missed meeting as active", () => {
  const g = new Campus();
  g.a.day = 6;
  expect(acceptInvitation(g.a, { kind: "picnic", day: 6, id: npc })).toBe(true);
  g.waitUntil(900);
  g.change(npc);
  expect(g.a.player).toBe(npc);
  g.a.outing = "tokai-teio";
  const after = reload(g);
  expect(after.a.day).toBe(6);
  expect(after.a.outing).toBe("tokai-teio");
});
