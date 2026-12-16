// Offline adapter for the first trainer + one student pilot. Nothing here makes requests
// or grants an external process control of a save, a schedule, or the game clock.
import { clock, roster } from "../game/life";
import { path } from "../game/navigation";
import type { Campus } from "../game/simulation";
import { dist, names, round, type Facing, type Point, type Site } from "../game/world";

export interface StageSession {
  schema_version: "agent_stage_session.v1";
  session_id: string;
  user_uuid: string;
  turn_index: number;
  participants: { actor: { actor_id: string; actor_type: string; display_name: string } }[];
}
const anchor = (s: Site) => [s.event, s.x, s.y].join("_");
function assertPair(g: Campus, id: string) {
  if (g.a.player !== "trainer") throw Error("Stage v1 只有训练员能作为玩家发言");
  if (!g.walkers.some((w) => w.id === id)) throw Error("对话角色不在当前区域");
}
export function sessionRequest(g: Campus, id: string) {
  assertPair(g, id);
  const name = names[g.a.place];
  return {
    character_names: [roster[id]!],
    custom_scene: {
      name,
      initial_state: {
        location: name,
        time: clock(g.a.minute),
        props: [...new Set(g.zone.sites.map((s) => s.label))],
      },
    },
  };
}
export function stageSnapshot(g: Campus, id: string) {
  assertPair(g, id);
  const z = g.zone;
  function actor(
    actor_id: string,
    p: Point,
    facing: Facing,
    moving: boolean,
    control_owner: "player" | "agent" | "script",
  ) {
    return {
      actor_id,
      tile: round(p),
      facing,
      locomotion: moving ? "walk" : "idle",
      control_owner,
      nearby_anchors: z.sites.filter((s) => dist(s, p) <= s.radius + 1).map(anchor),
    };
  }
  return {
    schema_version: "live_stage.v1" as const,
    stage_id: "tracen_spring",
    scene_id: z.id,
    actors: [
      actor("trainer", g.a.pos, g.a.facing, g.moving, "player"),
      ...g.walkers.map((w) => actor(w.id, w, w.facing, w.moving, w.id === id ? "agent" : "script")),
    ],
    anchors: z.sites.map((s) => ({ id: anchor(s), display_name: s.label, tags: [s.event] })),
    portals: z.exits.map((e) => ({
      id: "to_" + e.to,
      target_scene_id: e.to,
      target_spawn_id: "from_" + z.id,
    })),
    // Cross-area travel remains unavailable until the game supports action receipts.
    travel_destinations: [],
  };
}

export function turnRequest(g: Campus, session: StageSession, id: string, text: string) {
  const live_stage = stageSnapshot(g, id);
  const participants = session.participants.filter((p) => p.actor.actor_type === "umamusume");
  const who = participants[0]?.actor;
  if (
    session.schema_version !== "agent_stage_session.v1" ||
    !session.session_id ||
    !session.user_uuid ||
    !who?.actor_id ||
    participants.length !== 1 ||
    who.display_name !== roster[id]
  )
    throw Error("会话角色不匹配");
  const context =
    "春 " +
    g.a.day +
    " 日 " +
    clock(g.a.minute) +
    "，" +
    names[g.a.place] +
    "。双方已合练 " +
    (g.a.partners[id] ?? 0) +
    " 次。";
  const content = text.trim();
  if (!content || [...content, ...context].length > 10000) throw Error("对白为空或超长");
  return {
    session_id: session.session_id,
    user_uuid: session.user_uuid,
    generate_voice: false,
    events: [
      { event_type: "scene_event", content: context },
      { event_type: "dialogue", content },
    ],
    actor_bindings: [{ agent_actor_id: who.actor_id, stage_actor_id: id, scene_id: g.a.place }] as const,
    live_stage,
  };
}

export type Preview =
  | { type: "dialogue.say"; text: string }
  | { type: "actor.face"; facing: Facing }
  | { type: "actor.move_to"; anchor: string; steps: Point[] };
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
function facing(value: unknown): value is Facing {
  return value === "left" || value === "right" || value === "up" || value === "down";
}

// Validate one response against a frozen turn. Dialogue is appended after the director's budget.
export function previewTurn(
  g: Campus,
  request: ReturnType<typeof turnRequest>,
  expectedTurn: number,
  response: unknown,
  maxActions: number,
): Preview[] {
  const { stage_actor_id: id } = request.actor_bindings[0];
  const actor = g.walkers.find((w) => w.id === id);
  if (
    !actor ||
    g.a.player !== "trainer" ||
    g.a.place !== request.live_stage.scene_id ||
    !object(response) ||
    response.schema_version !== "agent_stage_turn.v1" ||
    response.session_id !== request.session_id ||
    response.turn_index !== expectedTurn ||
    !Array.isArray(response.stage_actions) ||
    !Number.isSafeInteger(maxActions) ||
    maxActions < 0
  )
    return [];
  const result: Preview[] = [];
  let actions = 0,
    said = false,
    from: Point = actor;
  for (const item of response.stage_actions) {
    if (!object(item) || item.actor_id !== id) continue;
    if (item.type === "dialogue.say") {
      if (!said && typeof item.text === "string" && item.text.trim()) {
        result.push({ type: item.type, text: item.text });
        said = true;
      }
      continue;
    }
    if (++actions > maxActions) continue;
    if (item.type === "actor.face" && facing(item.facing))
      result.push({ type: item.type, facing: item.facing });
    if (item.type === "actor.move_to" && item.slot_id == null) {
      const site = g.zone.sites.find((s) => anchor(s) === item.anchor_id);
      if (!site) continue;
      const steps = path(g.zone, from, site, site.radius - 0.15);
      if (!steps) continue;
      result.push({ type: item.type, anchor: anchor(site), steps });
      from = steps.at(-1) ?? from;
    }
  }
  return result;
}
