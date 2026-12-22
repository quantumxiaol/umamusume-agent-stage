import { displayName } from "../game/trainer";
import { roster } from "../game/life";
import { rememberMoment } from "../game/community";
import { stride, type Campus, type Walker } from "../game/simulation";
import { acceptInvitation, summary } from "../game/invitations";
import { dist, type Point } from "../game/world";
import { StageError, type Transport } from "./client";
import {
  anchor, prepareTurn, previewTurn, recoveryRequest, sessionRequest, supportsGameTurns,
  type ActionResult, type Preview, type StageSession,
} from "./stage";
import { sceneEvent, sceneFacts, type SceneContext } from "./scene";

type Prepared = ReturnType<typeof prepareTurn>;
type Command = Extract<Preview, { type: "actor.face" | "actor.move_to" }>;
type Proposal = Extract<Preview, { type: "activity.invite" }>;
type Exchange = { question: string; reply: string; decision?: string; pinned?: boolean };
type Capabilities = {
  max: number;
  extended: boolean;
  recovery: boolean;
  invites: boolean;
  planner: boolean;
  company: boolean;
  raw: unknown;
};
function capabilities(raw: unknown): Capabilities {
  const c = raw as Record<string, unknown> | null;
  const max = c?.max_stage_actions_per_turn;
  if (c?.schema_version !== "agent_stage_api.v1" || c.turn_schema_version !== "agent_stage_turn.v1" ||
      c.live_stage_schema_version !== "live_stage.v1" || typeof max !== "number" ||
      !Number.isSafeInteger(max) || max < 0)
    throw new StageError(0, "对话服务版本不匹配。");
  return {
    max: Math.min(12, max),
    extended: supportsGameTurns(raw),
    recovery: c.session_recovery === 1,
    planner: c.invitation_planner === 1,
    company:
      Array.isArray(c.action_types) &&
      c.action_types.includes("actor.follow") &&
      c.action_types.includes("actor.stop_follow"),
    invites:
      c.activity_invites === 1 && Array.isArray(c.action_types) && c.action_types.includes("activity.invite"),
    raw,
  };
}
function parseSession(raw: unknown): StageSession {
  const s = raw as StageSession | null;
  if (s?.schema_version !== "agent_stage_session.v1" || !Array.isArray(s.participants) ||
      s.participants.length !== 2 || s.participants.some((p) => !p?.actor?.actor_id) ||
      typeof s.session_id !== "string" || !s.session_id || typeof s.user_uuid !== "string" ||
      !s.user_uuid || s.turn_index !== 0)
    throw new StageError(0, "没有认出本场交谈的参与者。");
  return s;
}

// The server thread belongs to the pair. Only the currently open encounter
// may move a walker, accept proposals or receive an in-flight reply.
interface Thread {
  session?: StageSession;
  scene?: SceneContext;
  receipts: ActionResult[];
  history: Exchange[];
}
const recentLimit = 16;

export class Conversation {
  private readonly recent = new Map<string, Thread>();
  private thread: Thread = { receipts: [], history: [] };
  private caps: Capabilities | undefined;
  private request: AbortController | undefined;
  private retry: { text: string; prepared: Prepared } | undefined;
  private commands: Command[] = [];
  private key = "";
  private save: Campus["a"] | undefined;
  private start: Point = { x: 0, y: 0 };
  private revision = 0;
  private pageRevision = 0;
  private until = 0;
  private version = 0;
  private walker: Walker | undefined;
  proposal: Proposal | undefined;
  companyProposal: Extract<Preview, { type: "actor.follow" | "actor.stop_follow" }> | undefined;
  booked = false;
  phase: "closed" | "checking" | "ready" | "waiting" | "walking" | "error" = "closed";
  hint = "";
  lastText = "";
  onChange = () => {};
  constructor(
    private g: Campus,
    private api: Transport,
  ) {}

  get history() {
    return this.thread.history;
  }
  get cooldown() {
    return Math.max(0, Math.ceil((this.until - Date.now()) / 1000));
  }
  get connected() {
    return !!this.caps;
  }
  get supportsInvites() {
    return !!this.caps?.extended && this.caps.invites;
  }
  get supportsCompany() {
    return !!this.caps?.extended && this.caps.company;
  }
  get planner() {
    return !!this.caps?.planner;
  }
  get active() {
    return !!this.walker;
  }
  get canRetry() {
    return !!this.retry;
  }
  private change(phase: Conversation["phase"], hint = "") {
    this.phase = phase;
    this.hint = hint;
    this.onChange();
  }
  private context(w: Walker) {
    const a = this.g.a;
    return [a.player, w.id, a.place, a.day].join("/");
  }
  private current(w: Walker, version: number) {
    return (
      this.version === version &&
      this.walker === w &&
      this.g.stageFocus === w &&
      this.save === this.g.a &&
      this.key === this.context(w) &&
      this.g.revision === this.pageRevision &&
      this.g.walkers.includes(w)
    );
  }
  private forget() {
    delete this.thread.session;
    delete this.thread.scene;
    this.thread.receipts = [];
    this.retry = undefined;
  }
  private rememberPair(id: string) {
    const pair = this.g.a.player + "/" + id;
    this.recent.delete(pair);
    this.recent.set(pair, this.thread);
    if (this.recent.size > recentLimit) this.recent.delete(this.recent.keys().next().value!);
  }
  async open(w: Walker) {
    if (this.active || !this.g.walkers.includes(w) || !this.g.page || this.g.lap) return;
    // Switching playable profiles retains the same town. Starting a new game
    // replaces it, even when both participants and the date look identical.
    if (this.save?.town !== this.g.a.town) this.recent.clear();
    this.thread = this.recent.get(this.g.a.player + "/" + w.id) ?? { receipts: [], history: [] };
    this.key = this.context(w);
    this.save = this.g.a;
    this.pageRevision = this.g.revision;
    this.booked = false;
    this.start = { x: w.x, y: w.y };
    w.moving = false;
    this.walker = this.g.stageFocus = w;
    this.lastText = "";
    await this.connect();
  }
  async connect() {
    const w = this.walker;
    if (!w || this.request) return;
    if (this.cooldown) return this.change("error", "交谈过于频繁，稍后再试。");
    if (this.caps && !this.caps.extended && this.g.a.player !== "trainer") this.caps = undefined;
    if (this.caps) return this.change("ready");
    const run = ++this.version;
    const controller = (this.request = new AbortController());
    this.change("checking", "正在连接…");
    try {
      const caps = capabilities(await this.api("capabilities", controller.signal));
      if (!this.current(w, run)) return;
      if (!caps.extended && this.g.a.player !== "trainer") {
        throw new StageError(0, "当前服务只支持训练员。可按 C 切换，或启动本机新版 Agent。");
      }
      this.caps = caps;
      this.change("ready");
    } catch (error) {
      if (this.current(w, run)) this.fail(error);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }
  private fail(error: unknown) {
    const reason = error instanceof StageError ? error : new StageError(0, "交谈中断，请返回后重试。");
    this.until = Date.now() + reason.delay * 1000;
    this.change("error", reason.message);
  }
  async send(value: string) {
    const text = value.trim();
    const w = this.walker,
      caps = this.caps;
    if (
      !w ||
      !caps ||
      this.request ||
      this.cooldown ||
      this.commands.length ||
      this.proposal ||
      this.companyProposal ||
      !this.current(w, this.version) ||
      !text ||
      text.length > 360
    )
      return;
    const run = ++this.version;
    const controller = (this.request = new AbortController());
    const signal = controller.signal;
    if (this.retry && this.retry.text !== text) this.forget();
    this.lastText = text;
    this.change("waiting", "正在想怎么回答…");
    let submitted: Prepared | undefined;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!this.thread.session) {
          const recover = attempt > 0 && caps.recovery ? { facts: sceneFacts(this.g, w.id) } : undefined;
          const body = recover
            ? recoveryRequest(this.g, w.id, caps.raw, sceneEvent(recover))
            : sessionRequest(this.g, w.id, caps.raw);
          const data = await this.api(recover ? "sessions/recover" : "sessions", signal, body);
          if (!this.current(w, run)) return;
          this.thread.session = parseSession(data);
          // Recovery appends confirmed_context to the server timeline itself.
          if (recover) this.thread.scene = recover;
        }
        const session = this.thread.session;
        submitted =
          this.retry?.prepared ??
          prepareTurn(
            this.g,
            session,
            w.id,
            text,
            caps.extended
              ? {
                  client_turn_id: crypto.randomUUID(),
                  world_revision: ++this.revision,
                  action_results: this.thread.receipts,
                  invites: caps.invites,
                  planner: caps.planner,
                  company: caps.company,
                }
              : undefined,
            this.thread.scene,
          );
        const { turn, scene } = submitted;
        let result: unknown;
        try {
          result = await this.api("turn", signal, turn);
        } catch (e) {
          if (!this.current(w, run)) return;
          if (attempt === 0 && e instanceof StageError && e.status === 404) {
            this.forget();
            submitted = undefined;
            continue;
          }
          throw e;
        }
        if (!this.current(w, run)) return;
        const blocked: ActionResult[] = [];
        const plan = previewTurn(
          this.g,
          turn,
          session.turn_index + 1,
          result,
          caps.max,
          caps.extended ? this.revision : undefined,
          blocked,
        );
        const line = plan.find((a) => a.type === "dialogue.say");
        if (!line) throw new StageError(0, "没有收到适用于当前场景的对白，请重新发送。");
        session.turn_index++;
        this.thread.scene = scene;
        this.rememberPair(w.id);
        this.retry = undefined;
        this.thread.receipts = blocked;
        this.history.push({ question: text, reply: line.text });
        if (this.history.length > 12) this.history.shift();
        this.companyProposal = plan.find(
          (a): a is NonNullable<typeof this.companyProposal> =>
            a.type === "actor.follow" || a.type === "actor.stop_follow",
        );
        this.proposal = plan.find((a) => a.type === "activity.invite");
        this.commands = plan.filter(
          (a): a is Command => a.type === "actor.face" || a.type === "actor.move_to",
        );
        this.lastText = "";
        this.advance(0);
        return;
      }
    } catch (e) {
      if (!this.current(w, run)) return;
      // The rate limiter rejected the request before applying a turn. The
      // last accepted context and pending receipts remain valid after cooldown.
      if (e instanceof StageError && e.status === 429) return this.fail(e);
      if (caps.extended && submitted && e instanceof StageError && e.status >= 500)
        this.retry = { text, prepared: submitted };
      else this.forget();
      this.fail(e);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }
  pin(index: number) {
    const item = this.history[index],
      w = this.walker;
    if (!item || item.pinned || !w || this.phase !== "ready" || !this.current(w, this.version)) return;
    const clip = (text: string) =>
      text.length <= 104 ? text : text.slice(0, 102).replace(/[\uD800-\uDBFF]$/, "") + "…";
    const note =
      displayName(this.g.a) +
      "「" +
      clip(item.question) +
      "」　" +
      roster[w.id] +
      "「" +
      clip(item.reply) +
      "」";
    rememberMoment(this.g.a, "pin", w.id, note);
    item.pinned = true;
    this.g.save();
  }
  decide(accept: boolean) {
    const w = this.walker,
      proposal = this.proposal;
    const walk = this.companyProposal;
    if (w && walk && w.id === walk.id && this.phase === "ready" && this.current(w, this.version)) {
      this.companyProposal = undefined;
      const joining = walk.type === "actor.follow";
      const ok = accept && (joining ? this.g.join(w.id, walk.distance) : this.g.leave(w.id));
      const decision = ok
        ? joining
          ? "已加入同行，结束交谈后按 P 查看"
          : "已结束同行"
        : accept
          ? "日程发生变化，同行状态未改变"
          : "保持原状";
      this.thread.receipts.push({
        action_id: walk.action_id,
        status: ok ? "completed" : accept ? "blocked" : "interrupted",
        ...(!ok ? { reason: decision } : {}),
      });
      this.history.at(-1)!.decision = decision;
      if (ok) this.booked = true;
      this.change("ready", decision);
      return;
    }
    if (
      !w ||
      !proposal ||
      this.phase !== "ready" ||
      proposal.offer.id !== w.id ||
      !this.current(w, this.version)
    )
      return;
    this.proposal = undefined;
    const choice = summary(this.g.a.day, proposal.offer);
    const status = !accept ? "declined" : acceptInvitation(this.g.a, proposal.offer) ? "accepted" : "blocked";
    const label = { accepted: "已接受", declined: "已婉拒", blocked: "日程冲突，未预约" }[status];
    this.thread.receipts.push({ action_id: proposal.action_id, status });
    this.history.at(-1)!.decision = label + " · " + choice;
    if (status === "accepted") {
      this.booked = true;
      this.g.save();
      this.g.onSound("reward");
    }
    this.change(
      "ready",
      status === "accepted"
        ? proposal.offer.operation === "cancel"
          ? "已取消约定"
          : "已记入手帐，结束交谈后按 J 查看"
        : label,
    );
  }
  private record(command: Command, status: ActionResult["status"]) {
    if (command.action_id) this.thread.receipts.push({ action_id: command.action_id, status });
  }
  private advance(dt: number) {
    const w = this.walker!;
    w.moving = false;
    while (this.commands.length) {
      const command = this.commands[0]!;
      if (command.type === "actor.face") w.facing = command.facing;
      else if (command.steps.length) {
        if (dt > 0) w.facing = stride(w, command.steps, dt * 5);
        w.moving = true;
        const site = this.g.zone.sites.find((s) => anchor(s) === command.anchor);
        const hint = "正走向" + (site?.label.replace(/^H\d · /, "") ?? "目的地") + "…";
        if (this.hint !== hint) this.change("walking", hint);
        return;
      }
      this.record(command, "completed");
      this.commands.shift();
    }
    const blocked = this.thread.receipts.find((r) => r.status === "blocked");
    this.change("ready", blocked?.reason ?? (this.thread.receipts.length ? "动作已完成" : ""));
  }
  tick(dt: number) {
    if (!this.walker) return;
    if (!this.current(this.walker, this.version)) return this.close();
    if (this.phase === "walking") this.advance(dt);
  }
  interrupt() {
    if (!this.walker) return;
    this.version++;
    this.request?.abort();
    this.request = undefined;
    if (this.phase === "waiting" || this.retry) this.forget();
    for (const command of this.commands) this.record(command, "interrupted");
    this.commands = [];
    this.walker.moving = false;
    this.change("ready", "已停止");
  }
  reset() {
    this.close();
    this.recent.clear();
    this.thread = { receipts: [], history: [] };
    this.save = undefined;
    this.retry = undefined;
    this.lastText = "";
  }
  close() {
    if (!this.walker) return;
    const w = this.walker;
    this.interrupt();
    if (this.companyProposal) {
      this.thread.receipts.push({
        action_id: this.companyProposal.action_id,
        status: "interrupted",
        reason: "玩家未确认同行",
      });
      this.companyProposal = undefined;
    }
    if (this.proposal) {
      this.thread.receipts.push({
        action_id: this.proposal.action_id,
        status: "interrupted",
        reason: "玩家未确认邀约",
      });
      this.proposal = undefined;
    }
    this.g.resumeWalker(w, this.start);
    this.walker = undefined;
    this.change("closed");
  }
  get nearby() {
    return !!this.walker && dist(this.walker, this.g.a.pos) <= 2.5;
  }
}
