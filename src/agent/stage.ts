// Named character cards share the Agent wire type; campus roles stay local.
import { isStaff, staffRoles } from "../game/roles";
import { companyIntent, freeUntil } from "../game/company";
import { planInvitations } from "../game/planner";
import { personalHistory, sharedHistory } from "../game/community";
import { clock, roster } from "../game/life";
import {
  practiceTime, availableInvitations, cancelledActivities, expired, isActivity, summary, type Invitation,
} from "../game/invitations";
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
  const name = names[g.a.place];
  return {
    ...(named ? { player_character_name: roster[g.a.player]! } : {}),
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

export function confirmedFacts(g: Campus, id: string) {
  const a = g.a;
  const facts = [
    "春 " + a.day + " 日 " + clock(a.minute) + "，" + names[a.place] + "。",
  ];
  if (isStaff(id)) {
    facts.push("你是教职员，职务是" + staffRoles[id] + "，正在" + g.where(id).label + "。");
    facts.push("玩家身份为" + (isStaff(a.player) ? staffRoles[a.player] : a.player === "trainer" ? "训练员" : "学生") + "。");
    const next = g.today(id).find((slot) => slot.at > a.minute);
    if (next) facts.push("你的下一站是 " + clock(next.at) + " 在" + names[next.place] + next.label + "。");
    if (!isStaff(a.player)) {
      if (id === "akikawa-yayoi")
        facts.push(a.week.enrolled ? "玩家已报名本周校内赛。" : "玩家可在日常互动中点「报名校内赛」。");
      else
        facts.push(a.done.includes("staff:milk") ? "玩家今天已领过牛奶。" : "玩家可在日常互动中点「领取今日牛奶」。");
    }
  } else {
    facts.push("学员可用体力 " + Math.floor(a.lives[id]?.stamina ?? 100) + "/100。");
    if (isStaff(a.player)) facts.push("玩家是教职员，职务是" + staffRoles[a.player] + "，不参与带训或合练。");
    else if (a.player === "trainer")
      facts.push("玩家是场边指导和计时的训练员，学员自行跑圈，不要求训练员陪跑。已指导 " +
        (a.partners[id] ?? 0) + " 次。" + (a.team.lead === id ? "你是这位训练员的担当。" : ""));
    else facts.push("双方已合练 " + (a.partners[id] ?? 0) + " 次。");
  }
  if (a.companions.length)
    facts.push(
      "当前同行的学生：" +
        a.companions.map((m) => roster[m.id] + "（至 " + clock(m.until) + "）").join("、") +
        "。",
    );
  if (a.plan?.id === id) {
    const {start,end}=practiceTime(a.plan);
    const missed = a.minute >= end;
    if(!missed && ["accepted","ready"].includes(a.plan.state))facts.push("约定时段 "+clock(start)+"–"+clock(end)+"，训练场看台。");
    facts.push({
      accepted: missed ? "今天错过了合练。" : "今天已约好放学后合练。",
      ready: missed ? "今天错过了合练。" : "双方已准备开始合练。",
      finished: a.player==="trainer"?"今天完成了训练员指导的跑圈。":"今天已经一起跑过一圈。", record: "今天学员刷新了个人纪录。",
      declined: "今天婉拒了合练邀请。",
    }[a.plan.state]);
  }
  if (a.outing === id) facts.push(a.done.includes("shared") ? "两人今天已一起野餐。" : "两人今天正一起出游。");
  for (const date of a.bookings) {
    if (date.id !== id) continue;
    const state = expired(a, date) ? "已错过的约定" : date.together ? "正在同行" : "已确认的约定";
    facts.push(state + "：" + summary(a.day, date) + "。");
  }
  for (const title of cancelledActivities(a, id)) facts.push("玩家后来在手帐取消了双方的" + title + "约定。");
  if (a.done.includes("shopping:" + id)) facts.push("双方今天已经一起逛过街。");
  if (a.done.includes("gift:" + id)) facts.push("今天玩家给对方送过一枝玫瑰。");
  return facts.join("") + personalHistory(a, id) + sharedHistory(a, id);
}

export function turnRequest(g: Campus, session: StageSession, id: string, text: string, game?: GameTurn) {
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
  const choices = options?.map((o) => o.summary).join("。");
  const walk =
    action === "actor.stop_follow"
      ? "你已在同行，可向玩家道别。"
      : action === "actor.follow"
        ? "现在可以与玩家同行至 " + clock(freeUntil(g.a, id)) + "，需要双方同意。"
        : intent
          ? "现在无法改变同行状态。"
          : "";
  const context =
    confirmedFacts(g, id) +
    walk +
    (options
      ? choices
        ? "本轮可邀约日程：" + choices + "。双方确认后才记入手帐。"
        : "当前没有空闲的邀约时段。"
      : "");
  const content = text.trim();
  if (!content || [...content, ...context].length > 10000) throw Error("对白为空或超长");
  return {
    ...(game
      ? {
          client_turn_id: game.client_turn_id,
          world_revision: game.world_revision,
          allowed_actions: [
            ...supported,
            ...(action ? [action] : []),
            ...(choices ? ["activity.invite"] : []),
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
      { event_type: "scene_event", content: context },
      { event_type: "dialogue", content },
    ],
    actor_bindings: [{ agent_actor_id: who.actor_id, stage_actor_id: id, scene_id: g.a.place }] as const,
    live_stage,
  };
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
      const offer = (option?.operation ? planInvitations(g.a,id,request.events[1]!.content): availableInvitations(g.a, id)).find((o) => o.kind === item.kind);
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
