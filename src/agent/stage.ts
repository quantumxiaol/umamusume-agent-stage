// Offline adapter for a player and one student. Nothing here makes requests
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
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const supported = ["actor.face", "actor.move_to", "dialogue.say"] as const;
const anchor = (s: Site) => [s.event, s.x, s.y].join("_");

export interface ActionResult {
  action_id: string;
  status: "completed" | "blocked" | "interrupted" | "failed";
  reason?: string;
}
export interface GameTurn {
  client_turn_id: string;
  world_revision: number;
  action_results?: ActionResult[];
}

// Only opt into the extended protocol after discovery. The older Space supports trainers.
export function supportsGameTurns(caps: unknown) {
  return (
    object(caps) &&
    caps.schema_version === "agent_stage_api.v1" &&
    caps.turn_schema_version === "agent_stage_turn.v1" &&
    caps.live_stage_schema_version === "live_stage.v1" &&
    caps.player_character === 1 &&
    caps.client_turn_id === 1 &&
    caps.world_revision === 1 &&
    caps.allowed_actions === 1 &&
    caps.action_results === 1
  );
}
function assertPair(g: Campus, id: string) {
  if (id === g.a.player || !g.walkers.some((w) => w.id === id)) throw Error("对话角色不在当前区域");
}
export function sessionRequest(g: Campus, id: string, caps?: unknown) {
  const student = g.a.player !== "trainer";
  if (student && !supportsGameTurns(caps)) throw Error("当前服务只支持训练员身份");
  assertPair(g, id);
  const name = names[g.a.place];
  return {
    ...(student ? { player_character_name: roster[g.a.player]! } : {}),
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
export function recoveryRequest(g: Campus, id: string, caps: unknown, confirmed: string) {
  if (!object(caps) || caps.session_recovery !== 1) throw Error("当前服务无法恢复会话");
  const confirmed_context = confirmed.trim();
  if (!confirmed_context || [...confirmed_context].length > 4000) throw Error("已确认的前情为空或超长");
  return { ...sessionRequest(g, id, caps), confirmed_context };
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
      actor(g.a.player, g.a.pos, g.a.facing, g.moving, "player"),
      ...g.walkers.map((w) => actor(w.id, w, w.facing, w.moving, w.id === id ? "agent" : "script")),
    ],
    anchors: z.sites.map((s) => ({ id: anchor(s), display_name: s.label, tags: [s.event] })),
    portals: z.exits.map((e) => ({
      id: "to_" + e.to,
      target_scene_id: e.to,
      target_spawn_id: "from_" + z.id,
    })),
    // This pilot is limited to one area.
    travel_destinations: [],
  };
}

export function turnRequest(g: Campus, session: StageSession, id: string, text: string, game?: GameTurn) {
  const live_stage = stageSnapshot(g, id);
  const players = session.participants.filter((p) => p.actor.actor_id === "player");
  const player = players[0]?.actor;
  const participants = session.participants.filter((p) => p.actor.actor_id !== "player");
  const who = participants[0]?.actor;
  if (
    session.schema_version !== "agent_stage_session.v1" ||
    !session.session_id ||
    !session.user_uuid ||
    players.length !== 1 ||
    player?.display_name !== roster[g.a.player] ||
    player?.actor_type !== (g.a.player === "trainer" ? "trainer" : "umamusume") ||
    !who?.actor_id ||
    who.actor_type !== "umamusume" ||
    participants.length !== 1 ||
    who.display_name !== roster[id]
  )
    throw Error("会话角色不匹配");
  if (!game && g.a.player !== "trainer") throw Error("学生会话需要回合 ID 和世界版本");
  if (
    game &&
    (!/^[a-zA-Z0-9._:-]{1,128}$/.test(game.client_turn_id) ||
      !Number.isSafeInteger(game.world_revision) ||
      game.world_revision < 0)
  )
    throw Error("无效回合 ID 或世界版本");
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
    ...(game
      ? {
          client_turn_id: game.client_turn_id,
          world_revision: game.world_revision,
          allowed_actions: [...supported],
          action_results: (game.action_results ?? []).map(({ action_id, status, reason }) => ({
            action_id,
            status,
            ...(reason ? { reason } : {}),
          })),
        }
      : {}),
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
  | { type: "actor.face"; facing: Facing; action_id?: string }
  | { type: "actor.move_to"; anchor: string; steps: Point[]; action_id?: string };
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
  currentRevision?: number,
): Preview[] {
  const { stage_actor_id: id } = request.actor_bindings[0];
  const actor = g.walkers.find((w) => w.id === id);
  if (
    !actor ||
    g.a.player !== request.live_stage.actors.find((a) => a.control_owner === "player")?.actor_id ||
    g.a.place !== request.live_stage.scene_id ||
    !object(response) ||
    response.schema_version !== "agent_stage_turn.v1" ||
    response.session_id !== request.session_id ||
    response.turn_index !== expectedTurn ||
    response.client_turn_id !== request.client_turn_id ||
    response.world_revision !== request.world_revision ||
    currentRevision !== request.world_revision ||
    !Array.isArray(response.stage_actions) ||
    !Number.isSafeInteger(maxActions) ||
    maxActions < 0
  )
    return [];
  const result: Preview[] = [];
  const ids = new Set<string>();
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
    const action_id = item.action_id;
    if (request.client_turn_id && (typeof action_id !== "string" || !action_id || ids.has(action_id)))
      continue;
    const receipt = typeof action_id === "string" ? { action_id } : {};
    if (receipt.action_id) ids.add(receipt.action_id);
    if (++actions > maxActions) continue;
    if (item.type === "actor.face" && facing(item.facing))
      result.push({ type: item.type, facing: item.facing, ...receipt });
    if (item.type === "actor.move_to" && item.slot_id == null) {
      const site = g.zone.sites.find((s) => anchor(s) === item.anchor_id);
      if (!site) continue;
      const steps = path(g.zone, from, site, site.radius - 0.15);
      if (!steps) continue;
      result.push({ type: item.type, anchor: anchor(site), steps, ...receipt });
      from = steps.at(-1) ?? from;
    }
  }
  return result;
}
