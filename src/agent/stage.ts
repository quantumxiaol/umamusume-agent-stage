// Named character cards share the Agent wire type; campus roles stay local.
import { companyIntent, freeUntil } from "../game/company";
import { planInvitations } from "../game/planner";
import { clock, roster } from "../game/life";
import { availableInvitations, isActivity, summary, type Invitation } from "../game/invitations";
import { path } from "../game/navigation";
import type { Campus } from "../game/simulation";
import { dist, round, type Facing, type Point, type Site } from "../game/world";
import { sceneFacts, sceneEvent, type SceneContext } from "./scene";

export { confirmedFacts } from "./scene";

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
export const anchor = (s: Site) => [s.event, s.x, s.y].join("_");

export interface ActionResult {
  action_id: string;
  status: "completed" | "blocked" | "interrupted" | "failed" | "accepted" | "declined";
  reason?: string;
}
export interface GameTurn {
  client_turn_id: string;
  world_revision: number;
  action_results?: ActionResult[];
  invites?: boolean;
  planner?: boolean;
  company?: boolean;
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
  const named = g.a.player !== "trainer";
  if (named && !supportsGameTurns(caps)) throw Error("当前服务只支持训练员身份");
  assertPair(g, id);

  return {
    ...(named ? { player_character_name: roster[g.a.player]! } : {}),
    character_names: [roster[id]!],
    custom_scene: {
      // This template is fixed for the whole session, including map changes.
      name: "特雷森学园",
      description: "时间、地点、设施和可邀约日程以各自最近的环境更新为准，未变内容沿用。",
      initial_state: { location: "特雷森学园及府中周边" },
    },
  };
}
export function recoveryRequest(g: Campus, id: string, caps: unknown, confirmed: string) {
  if (!object(caps) || caps.session_recovery !== 1) throw Error("当前服务无法恢复会话");
  const confirmed_context = confirmed.trim();
  if (!confirmed_context || [...confirmed_context].length > 4000) throw Error("已确认的前情为空或超长");
  return { ...sessionRequest(g, id, caps), confirmed_context };
}
export function stageSnapshot(g: Campus, id: string, invites = false, text?:string) {
  assertPair(g, id);
  const z = g.zone;
  function actor(
    actor_id: string,
    p: Point,
    facing: Facing,
    moving: boolean,
    control_owner: "player" | "agent" | "script",
  ) {
    const member = g.companion(actor_id);
    return {
      actor_id,
      ...(member ? { following_actor_id: g.a.player, follow_distance_tiles: member.distance } : {}),
      tile: round(p),
      facing,
      locomotion: moving ? "walk" : "idle",
      control_owner,
      nearby_anchors: z.sites.filter((s) => dist(s, p) <= s.radius + 1).map(anchor),
    };
  }
  return {
    ...(invites ? {
      invitation_options: (text!==undefined?planInvitations(g.a,id,text):availableInvitations(g.a, id)).map((o) => ({
        kind:o.kind, summary:summary(g.a.day,o), ...(text!==undefined?{operation:o.operation??"book"}:{}),
      })),
    } : {}),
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

export function prepareTurn(
  g: Campus,
  session: StageSession,
  id: string,
  text: string,
  game?: GameTurn,
  previous?: SceneContext,
) {
  const intent = companyIntent(text);
  const member = g.companion(id);
  let action: "actor.stop_follow" | "actor.follow" | undefined;
  if (game?.company) {
    if (member && intent !== "follow") action = "actor.stop_follow";
    if (!member && intent !== "stop" && !g.joinBlock(id)) action = "actor.follow";
  }
  const live_stage = stageSnapshot(g, id, game?.invites && !intent, game?.planner ? text : undefined);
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
  if (!game && g.a.player !== "trainer") throw Error("角色会话需要回合 ID 和世界版本");
  if (
    game &&
    (!/^[a-zA-Z0-9._:-]{1,128}$/.test(game.client_turn_id) ||
      !Number.isSafeInteger(game.world_revision) ||
      game.world_revision < 0)
  )
    throw Error("无效回合 ID 或世界版本");
  const options = live_stage.invitation_options;
  const walk =
    action === "actor.stop_follow"
      ? "你已在同行，可向玩家道别。"
      : action === "actor.follow"
        ? "现在可以与玩家同行至 " + clock(freeUntil(g.a, id)) + "，需要双方同意。"
        : intent
          ? "现在无法改变同行状态。"
          : "";
  const scene: SceneContext = { facts: sceneFacts(g, id), walk, options };
  const context = sceneEvent(scene, previous);
  const content = text.trim();
  if (!content || [...content, ...context].length > 10000) throw Error("对白为空或超长");
  const turn = {
    ...(game
      ? {
          client_turn_id: game.client_turn_id,
          world_revision: game.world_revision,
          allowed_actions: [
            ...supported,
            ...(action ? [action] : []),
            ...(options?.length ? ["activity.invite"] : []),
          ],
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
      ...(context ? [{ event_type: "scene_event", content: context }] : []),
      { event_type: "dialogue", content },
    ],
    actor_bindings: [{ agent_actor_id: who.actor_id, stage_actor_id: id, scene_id: g.a.place }] as const,
    live_stage,
  };
  return { turn, scene };
}

export function turnRequest(...args: Parameters<typeof prepareTurn>) {
  return prepareTurn(...args).turn;
}

export type Preview =
  | { type: "dialogue.say"; text: string }
  | { type: "actor.follow" | "actor.stop_follow"; id: string; distance: number; action_id: string }
  | { type: "activity.invite"; offer: Invitation; action_id: string }
  | { type: "actor.face"; facing: Facing; action_id?: string }
  | { type: "actor.move_to"; anchor: string; steps: Point[]; action_id?: string };
function facing(value: unknown): value is Facing {
  return value === "left" || value === "right" || value === "up" || value === "down";
}

// The rest of the cast is stationary for this conversation. Reserve their feet
// on a temporary grid so an occupied destination never changes the map itself.
function walkingGrid(g: Campus, actor: Point) {
  const grid = { ...g.zone, blocked: g.zone.blocked.slice() };
  const start = round(actor);
  for (const other of [g.a.pos, ...g.walkers]) {
    if (other === actor) continue;
    for (let y = Math.max(0, Math.floor(other.y - 2)); y <= Math.min(grid.h - 1, other.y + 2); y++)
      for (let x = Math.max(0, Math.floor(other.x - 1)); x <= Math.min(grid.w - 1, other.x + 1); x++) {
        if (x === start.x && y === start.y) continue;
        if (Math.hypot(x - other.x, (y - other.y) * 0.6) <= 1.2) grid.blocked[y * grid.w + x] = 1;
      }
  }
  return grid;
}

// Validate one response against a frozen turn. Dialogue is appended after the director's budget.
export function previewTurn(
  g: Campus,
  request: ReturnType<typeof turnRequest>,
  expectedTurn: number,
  response: unknown,
  maxActions: number,
  currentRevision?: number,
  blocked?: ActionResult[],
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
  const grid = walkingGrid(g, actor);
  const bystanders = [g.a.pos, ...g.walkers.filter((w) => w !== actor)];
  const ids = new Set<string>();
  let actions = 0,
    said = false,
    proposed = false,
    from: Point = actor;
  for (const item of response.stage_actions) {
    if (!object(item) || item.actor_id !== id) continue;
    if (item.type === "dialogue.say") {
      if (!said && typeof item.text === "string" && item.text.trim() && item.text.length <= 8000) {
        result.push({ type: item.type, text: item.text });
        said = true;
      }
      continue;
    }
    const action_id = item.action_id;
    if (request.client_turn_id && (typeof action_id !== "string" || !action_id || action_id.length > 128 || ids.has(action_id)))
      continue;
    const receipt = typeof action_id === "string" ? { action_id } : {};
    if (receipt.action_id) ids.add(receipt.action_id);
    if (++actions > maxActions) continue;
    if (
      (item.type === "actor.follow" || item.type === "actor.stop_follow") &&
      typeof action_id === "string"
    ) {
      const distance = item.distance_tiles ?? 2;
      const valid =
        item.type === "actor.follow"
          ? item.target_actor_id === g.a.player &&
            typeof distance === "number" &&
            Number.isInteger(distance) &&
            distance >= 1 &&
            distance <= 4 &&
            !g.joinBlock(id)
          : !!g.companion(id);
      if (!proposed && valid && request.allowed_actions?.includes(item.type)) {
        result.push({
          type: item.type,
          id,
          distance: item.type === "actor.follow" ? Number(distance) : 2,
          action_id,
        });
        proposed = true;
      } else blocked?.push({ action_id, status: "blocked", reason: "同行请求与当前队伍或日程不符" });
      continue;
    }
    if (item.type === "activity.invite" && typeof action_id === "string" &&
        request.allowed_actions?.includes("activity.invite") && isActivity(item.kind)) {
      const option = request.live_stage.invitation_options?.find((o) => o.kind === item.kind);
      const dialogue = request.events.find((event) => event.event_type === "dialogue");
      if (!dialogue) continue;
      const candidates = option?.operation
        ? planInvitations(g.a, id, dialogue.content)
        : availableInvitations(g.a, id);
      const offer = candidates.find((o) => o.kind === item.kind);
      if (option && offer && option.summary === summary(g.a.day, offer) && !proposed) {
        result.push({ type: item.type, offer, action_id });
        proposed = true;
      } else blocked?.push({ action_id, status: "blocked", reason: "邀约时段已不可用" });
    }
    if (item.type === "actor.face" && facing(item.facing))
      result.push({ type: item.type, facing: item.facing, ...receipt });
    if (item.type === "actor.move_to" && item.slot_id == null) {
      const site = g.zone.sites.find((s) => anchor(s) === item.anchor_id);
      // A sprite is much taller than its footprint. Prefer a clear spot on
      // the visible side of the prop, falling back to any unoccupied approach.
      const steps = site && (
        path(grid, from, site, site.radius - 0.15, undefined, (p) =>
          p.y >= site.y && bystanders.every((b) => Math.abs(b.x - p.x) >= 1.7 || Math.abs(b.y - p.y) >= 4.2),
        ) ?? path(grid, from, site, site.radius - 0.15)
      );
      if (!site || !steps) {
        if (receipt.action_id) blocked?.push({
          action_id: receipt.action_id, status: "blocked", reason: site ? "没有可走的路径" : "目标不在本区",
        });
        continue;
      }
      result.push({ type: item.type, anchor: anchor(site), steps, ...receipt });
      from = steps.at(-1) ?? from;
    }
  }
  return said
    ? result
    : result.filter(
        (action) =>
          action.type !== "activity.invite" &&
          action.type !== "actor.follow" &&
          action.type !== "actor.stop_follow",
      );
}
