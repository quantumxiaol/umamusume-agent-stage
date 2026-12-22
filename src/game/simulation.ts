import { interruptFreeTime, openInvite } from "./autonomy";
import { saveString } from "./archive";
import { periods, periodsOfDay } from "./pastimes";
import { Formation, maxCompany, freeUntil } from "./company";
import { groupBlock, groupDetails, groupActivity, type GroupActivity } from "./group";
import { finishDate } from "./dates";
import { Coaching, coachBlock, drills, settleCoaching, type Drill } from "./coaching";
import { advanceCommunity, liveMeeting, missedPractices, rememberMoment } from "./community";
import { isRoom, nameplate } from "./dorms";
import { isStaff, walkers, staffRoles } from "./roles";
import { dutyAt } from "./staff";
import { finishOuting } from "./outings";
import { eligible, finishRace, weeklyGoal, weekNumber } from "./calendar";
import {
  clock,
  complete,
  eat,
  fresh,
  restore,
  roster,
  shareBond,
  sleep,
  switchProfile,
  visit,
  type Item,
  type Progress,
  type Profile,
} from "./life";
import { activePlan } from "./friendship";
import {
  isStudent,
  activities,
  appointments,
  slotFor,
  practiceTime,
  cancelInvitation,
  expired,
  meetingNow,
  type Activity,
} from "./invitations";
import { agenda, scheduled, studentAt, type Posture } from "./schedule";
import { free, isExit, path, route } from "./navigation";
import {
  checkpoints,
  riverCourse,
  clamp,
  dist,
  lane,
  names,
  stamps,
  point,
  round,
  tour,
  world,
  type Facing,
  type Place,
  type Point,
  type Exit,
  type Site,
} from "./world";
import { meetWalker } from "./encounters";
import { interactSite } from "./facilities";

export type Page =
  | "people"
  | "map"
  | "bag"
  | "journal"
  | "wardrobe"
  | "motions"
  | "options"
  | "backup"
  | "clock"
  | "team"
  | "company"
  | "planner";
export const clockSpeeds: readonly number[] = [0, 1, 2, 5, 10, 20];
export type PopUp = {
  title: string;
  body: string;
  actions: { label: string; run: () => void }[];
  portrait?: string;
  contact?: Walker;
};
export interface Walker extends Point {
  id: string;
  facing: Facing;
  moving: boolean;
  returning?: { wait: number; steps: Point[]; destination: Point };
}
export type Focus = Site | Exit | Walker;
export const labelOf = (t: Focus, a: Progress) =>
  "id" in t
    ? "和" + roster[t.id] + "交谈"
    : "to" in t
      ? "前往" + names[t.to] + (isRoom(t.to) ? " · " + nameplate(t.to) : "")
      : (dutyAt(a, t.event)?.title ?? t.label);
const reach = (t: Focus) => ("id" in t ? 2.3 : "to" in t ? 2 : t.radius);
const direction = (x: number, y: number): Facing =>
  Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down";

export function stride(pos: Point, steps: Point[], length: number) {
  const p = steps[0]!;
  const d = dist(p, pos);
  const facing = direction(p.x - pos.x, p.y - pos.y);
  if (length >= d) {
    Object.assign(pos, p);
    steps.shift();
  } else {
    pos.x += ((p.x - pos.x) * length) / d;
    pos.y += ((p.y - pos.y) * length) / d;
  }
  return facing;
}

export class Campus {
  a: Progress;
  walkers: Walker[] = [];
  stageFocus: Walker | undefined;
  meetingPartner = "";
  steps: Point[] = [];
  moving = false;
  sprint = false;
  approach: Focus | undefined;
  trip: Place | undefined;
  private destination: Point | undefined;
  page: Page | PopUp | null = null;
  notice = "";
  noticeTime = 0;
  revision = 0;
  lap: {
    checkpoint: number;
    seconds: number;
    offTrack: boolean;
    partner?: string;
    competition?: boolean;
  } | null = null;
  coaching: Coaching | null = null;
  music = false;
  onSound: (cue: "click" | "travel" | "reward") => void = () => {};
  onSave: (a: Progress) => void = () => {};
  observing: string | null = null;
  private playSpeed = 1;
  private watchSpeed = 1;
  get speed() {
    if (this.lap || this.coaching) return 1;
    return this.observing ? this.watchSpeed : this.playSpeed;
  }
  set speed(value: number) {
    if (this.coaching || this.lap || !clockSpeeds.includes(value)) return;
    if (this.observing) this.watchSpeed = value;
    else this.playSpeed = value;
  }
  private lastSync = -1;
  private lastSave = 0;
  private saveWarning = false;
  constructor(raw: string | null = null) {
    this.a = restore(raw);
    // Reload returns to direct control even when the last save was made in spectator mode.
    interruptFreeTime(this.a, this.a.player);
    this.populate();
  }
  get zone() {
    return world[this.observing ? this.where(this.observing).place : this.a.place];
  }
  get focus() {
    if (this.coaching?.follow) return this.walkers.find((w) => w.id === this.coaching!.id);
    return this.observing ? this.walkers.find((w) => w.id === this.observing) : this.stageFocus;
  }
  get targets(): Focus[] {
    return [...this.walkers, ...this.zone.sites, ...this.zone.exits];
  }
  private formation = new Formation();
  private groupGoal: GroupActivity | undefined;
  private visiting: string | undefined;
  visitInvitation() {
    const offer = openInvite(this.a);
    if (!offer || this.observing || this.lap || this.coaching || this.a.riverStep >= 0) return;
    if (!offer.active) {
      this.waitUntil(offer.slot.at);
      if (!openInvite(this.a)?.active) return;
    }
    if (offer.slot.place === this.a.place) {
      const w = this.walkers.find((w) => w.id === offer.id);
      if (w) {
        this.open(null);
        this.moveTo(w, w);
      }
      return;
    }
    this.travel(offer.slot.place, offer.slot.pos);
    if (this.steps.length) this.visiting = offer.id;
  }
  companion(id: string) {
    return this.a.companions.find((c) => c.id === id);
  }
  joinBlock(id: string) {
    const a = this.a,
      w = this.walkers.find((w) => w.id === id);
    if (
      !w ||
      !isStudent(id) ||
      id === a.player ||
      this.observing ||
      this.coaching ||
      this.lap ||
      a.riverStep >= 0
    )
      return "现在不能结伴出发。";
    if (this.companion(id)) return "已经在队伍里了。";
    if (a.companions.length >= maxCompany) return "已有三位同伴，请先向一位同伴道别。";
    if (freeUntil(a, id) <= a.minute) return "现在有课、训练或其他约定，等空闲时再一起走吧。";
    if (w !== this.stageFocus && dist(w, a.pos) > 2.5) return "请先走到同学身边。";
  }
  join(id: string, distance = 2) {
    if (this.joinBlock(id) || !Number.isInteger(distance) || distance < 1 || distance > 4) return false;
    const w = this.walkers.find((w) => w.id === id)!;
    delete w.returning;
    const until = freeUntil(this.a, id);
    interruptFreeTime(this.a, id, this.a.minute, until);
    this.a.companions.push({
      id,
      x: w.x,
      y: w.y,
      moving: false,
      facing: w.facing,
      distance,
      joined: this.a.minute,
      until,
    });
    this.formation.clear();
    this.save();
    return true;
  }
  leave(id?: string) {
    if (!this.a.companions.length || (id && !this.companion(id))) return false;
    this.a.companions = this.a.companions.filter((m) => id && m.id !== id);
    this.formation.clear();
    this.groupGoal = undefined;
    if (!this.stageFocus) this.syncSchedule();
    else this.lastSync = -1;
    this.save();
    return true;
  }
  private checkCompany(refresh = false) {
    const a = this.a;
    if (!a.companions.length) return;
    // A time jump can skip an entire class. Never extend a deadline we've crossed.
    if (refresh)
      for (const member of a.companions) if (a.minute < member.until) member.until = freeUntil(a, member.id);
    const leaving = a.companions.filter((c) => a.minute >= c.until || a.riverStep >= 0);
    if (!leaving.length) return;
    a.companions = a.companions.filter((m) => !leaving.includes(m));
    this.formation.clear();
    if (this.groupGoal) this.cancel();
    this.toast(leaving.map((c) => roster[c.id]).join("、") + "已离队，继续今天的日程。");
    if (!this.stageFocus) this.syncSchedule();
    else this.lastSync = -1;
  }
  inviteAlong(id: string) {
    if (this.companion(id)) {
      this.leave(id);
      this.finish(roster[id] + "已离队。");
      return;
    }
    const block = this.joinBlock(id);
    if (block) return this.finish(block);
    this.open({
      title: "结伴同行 · " + roster[id],
      portrait: id,
      body: "现在就走吧！我可以陪你到 " + clock(freeUntil(this.a, id)) + "。路上想去哪儿，按 P 一起商量吧。",
      actions: [
        {
          label: "一起出发",
          run: () =>
            this.finish(this.join(id) ? roster[id] + "加入同行 · P 查看队伍" : "日程有变，暂时无法同行。"),
        },
        { label: "下次再约", run: () => this.open(null) },
      ],
    });
  }
  leadGroup(kind: GroupActivity) {
    if (this.observing || this.lap || this.coaching) return;
    const reason = groupBlock(this.a, kind);
    if (reason) return this.finish(reason);
    const slot = activities[kind];
    this.travel(slot.place, slot.pos);
    this.groupGoal = kind;
    this.offerGroup();
  }
  private offerGroup() {
    const a = this.a,
      kind = this.groupGoal;
    if (!kind || this.page || this.steps.length || !a.companions.length) return;
    const slot = activities[kind];
    if (a.place !== slot.place || dist(a.pos, slot.pos) > 2) {
      this.groupGoal = undefined;
      return;
    }
    if (this.moving || a.companions.some((c) => c.moving || dist(c, a.pos) > 13)) return;
    this.groupGoal = undefined;
    const { scene, note } = groupDetails(a, kind),
      error = groupBlock(a, kind);
    if (error) return this.finish(error);
    const ids = a.companions.map((m) => m.id);
    this.open({
      title: slot.location,
      body: "和" + ids.map((id) => roster[id]).join("、") + "一起参加「" + slot.title + "」。" + note + "。",
      actions: [
        {
          label: scene.action,
          run: () => {
            if (a !== this.a || ids.length !== a.companions.length || ids.some((id) => !this.companion(id)))
              return this.finish("队伍有变，请重新选择活动。");
            this.finish(groupActivity(a, kind));
          },
        },
        { label: "再逛逛", run: () => this.open(null) },
      ],
    });
  }
  near() {
    if (this.observing) return;
    const date = meetingNow(this.a);
    const companion = this.a.outing ?? (date?.together ? date.id : null);
    const priority = (f: Focus) =>
      dist(f, this.a.pos) + ("id" in f && (f.id === companion || this.companion(f.id)) ? 5 : 0);
    return this.targets
      .filter((t) => dist(t, this.a.pos) <= reach(t))
      .sort((a, b) => priority(a) - priority(b))[0];
  }
  watch(id: string | null) {
    if (this.coaching) return;
    if (id && (!walkers.includes(id) || this.lap || this.stageFocus)) return;
    if (id) this.leave();
    else if (this.observing) interruptFreeTime(this.a, this.a.player);
    this.observing = id;
    this.watchSpeed = 1;
    this.open(null);
    this.populate();
  }
  watchNext() {
    if (!this.observing) return;
    const next = this.nextStop;
    if (next) this.waitUntil(next.at);
    else this.nextDay();
  }
  get nextStop() {
    if (!this.observing) return;
    const next = this.today(this.observing).find((s) => s.at > this.a.minute);
    if (isStaff(this.observing)) return next;
    // A long morning stop may turn into a lunch trip. Let N pause at the decision
    // instead of silently jumping across a destination that didn't exist yet.
    for (const key of periodsOfDay) {
      const period = periods[key];
      if (this.a.minute < period.decide && (!next || period.decide < next.at))
        return { at: period.decide, label: "安排" + period.title + "的自由时间" };
    }
    return next;
  }
  // Both the directory and "next stop" use the schedule after player invitations.
  today(id: string) {
    const a = this.a;
    const peer = a.town.walks.find((pair) => pair.includes(id))?.find((p) => p !== id);
    let slots = agenda(id, a.day, a.town.walks, a.town.life).map((s) =>
      peer && s.at > 1080 && s.at < 1200 ? { ...s, label: "约" + roster[peer] + "散步" } : s,
    );
    for (const p of [a, ...Object.values(a.lives)]) {
      for (const event of appointments(p, a.day)) {
        if (event.day !== a.day || (event.id !== id && p.player !== id)) continue;
        const { start, end, place, pos, title } = slotFor(event);
        const partner = p.player === id ? event.id : p.player;
        slots = slots.flatMap((s) =>
          s.leave < start || s.at >= end
            ? [s]
            : [
                ...(s.at < start ? [{ ...s, leave: start - 1 }] : []),
                ...(s.leave >= end ? [{ ...s, at: end }] : []),
              ],
        );
        slots.push({ at: start, leave: end - 1, place, pos, label: "和" + roster[partner] + " · " + title });
      }
      slots.sort((x, y) => x.at - y.at);
    }
    return slots;
  }
  // Resolve appointments before sampling the base timetable, including commitments
  // owned by a parked save. Spectating never borrows the active player's coordinates.
  where(id: string, profiles: Profile[] = [this.a, ...Object.values(this.a.lives)]): Posture {
    const a = this.a;
    const run = this.coaching;
    if (run?.id === id)
      return { place: a.place, pos: run.pos, facing: run.facing, moving: true, label: "训练员指导中" };
    const member = this.companion(id);
    if (member)
      return {
        place: a.place,
        pos: point(member.x, member.y),
        facing: member.facing,
        moving: member.moving,
        label: "和" + roster[a.player] + "同行至 " + clock(member.until),
      };
    const state = studentAt(id, a.minute, a.day, a.town.walks, a.town.life);
    for (const p of profiles) {
      const practice = activePlan(p);
      if (
        practice &&
        a.minute >= practiceTime(practice).start &&
        a.minute < practiceTime(practice).end &&
        (practice.id === id || p.player === id)
      ) {
        const pos =
          scheduled.includes(id) && state.place === "training_ground" && !state.moving
            ? state.pos
            : point(p.player === id ? 84 : 80, 78);
        return { place: "training_ground", pos, moving: false, facing: "down", label: "约好在看台合练" };
      }
      const date = p.bookings.find((b) => b.day === a.day && a.minute >= slotFor(b).start && !expired(a, b));
      if (
        (date?.together && (date.id === id || p.player === id)) ||
        (!date && p.outing && (p.outing === id || p.player === id))
      ) {
        const home = date?.kind === "home";
        const shopping = date?.kind === "shopping";
        const areas = shopping ? ["shopping_street", "bakery_shop"] : ["station", "park", "riverbank"];
        const label = home ? activities.home.title : shopping ? activities.shopping.title : "周末同行";
        if (home || areas.includes(p.place)) {
          const { x, y } = p.pos;
          const zone = world[p.place];
          const pos =
            id === p.player
              ? p.pos
              : ([
                  point(x - 1.65, y + 0.4),
                  point(x + 1.65, y + 0.4),
                  point(x, y + 1.5),
                  point(x, y - 1.5),
                ].find((t) => free(zone, t.x, t.y) && !zone.exits.some((e) => isExit(e, t))) ?? p.pos);
          return { place: p.place, pos, facing: p.facing, moving: p === a && this.moving, label };
        }
        if (!shopping)
          return { place: "station", pos: point(38, 25), facing: p.facing, moving: false, label };
      }
      if (date && (date.id === id || p.player === id)) {
        const slot = slotFor(date);
        return {
          place: slot.place,
          pos: point(slot.pos.x + (id === p.player ? 2 : 0), slot.pos.y),
          facing: "down",
          moving: false,
          label: slot.title,
        };
      }
    }
    if (a.minute >= 1160 && a.minute <= 1240 && !state.moving) {
      const peer = a.town.walks.find((pair) => pair.includes(id))?.find((w) => w !== id);
      if (peer && (peer !== a.player || this.observing)) state.label = "和" + roster[peer] + "散步";
    }
    if (this.speed === 0) state.moving = false;
    return state;
  }
  populate() {
    this.stageFocus = undefined;
    this.formation.clear();
    this.walkers = [];
    advanceCommunity(this.a, this.a.minute, !!this.observing);
    this.checkCompany(true);
    this.syncSchedule();
  }
  resumeWalker(w: Walker, start: Point) {
    this.stageFocus = undefined;
    w.moving = false;
    const member = this.companion(w.id);
    if (member) {
      Object.assign(member, { x: w.x, y: w.y, facing: w.facing, moving: false });
      this.formation.clear();
      return;
    }
    if (!this.walkers.includes(w) || dist(w, start) < 0.01) return;
    // Retain the original itinerary. Walk back before resuming any unfinished steps.
    const destination = w.returning?.destination ?? start;
    const steps = path(this.zone, w, round(destination));
    if (steps) w.returning = { wait: 1.5, steps, destination };
  }
  private syncSchedule() {
    this.lastSync = this.a.minute;
    const profiles = [this.a, ...Object.values(this.a.lives)].filter(
      (p) => p.outing || p.bookings.length || activePlan(p),
    );
    const scene = this.zone.id;
    for (const id of walkers) {
      if (!this.observing && id === this.a.player) continue;
      const state = this.where(id, profiles);
      if (this.lap?.partner === id) {
        state.place = "training_ground";
        const { x, y } = this.a.pos;
        const p = point(x, y + (y > 42 ? -1.8 : 1.8));
        state.pos = free(this.zone, p.x, p.y) ? p : this.a.pos;
        state.facing = this.a.facing;
        state.moving = this.moving;
      }
      const w = this.walkers.find((walker) => walker.id === id);
      if (state.place !== scene) {
        if (w) {
          this.walkers.splice(this.walkers.indexOf(w), 1);
          if (w === this.approach) {
            this.cancel();
            this.toast(roster[id] + "已经前往" + names[state.place]);
          }
        }
        continue;
      }
      const pose = { ...state.pos, moving: state.moving, facing: state.facing };
      if (w?.returning) {
        const route = w.returning;
        if (dist(route.destination, state.pos) > 1) {
          const steps = path(this.zone, w, round(state.pos));
          if (steps) Object.assign(route, { steps, destination: state.pos });
        }
        continue;
      }
      if (w) Object.assign(w, pose);
      else this.walkers.push({ ...pose, id });
    }
  }
  private moveWalkers(dt: number) {
    // Sample dormant groups at most ten times per game minute. Followed students,
    // running partners and visible walkers need a new pose on every frame.
    if (
      this.observing ||
      this.coaching ||
      this.lap ||
      this.a.outing ||
      meetingNow(this.a) ||
      this.a.minute - this.lastSync >= 0.1 ||
      this.walkers.some((w) => w.moving || w.returning)
    )
      this.syncSchedule();
    for (const w of this.walkers) {
      if (w.returning) {
        const back = w.returning;
        w.moving = false;
        if ((back.wait -= dt) > 0) continue;
        if (back.steps.length) {
          w.moving = true;
          w.facing = stride(w, back.steps, dt * 5);
        } else delete w.returning;
        continue;
      }
      const meet = liveMeeting(this.a, w.id);
      const peer = meet && this.walkers.find((p) => p.id !== w.id && meet.pair.includes(p.id));
      if (peer && !w.moving && !peer.moving) w.facing = direction(peer.x - w.x, peer.y - w.y);
    }
  }
  toast(message: string) {
    this.notice = message;
    this.noticeTime = 3;
  }
  save() {
    advanceCommunity(this.a, this.a.minute, !!this.observing);
    this.checkCompany(true);
    this.lastSave = 0;
    try {
      this.onSave(this.a);
      this.saveWarning = false;
    } catch {
      if (!this.saveWarning) this.toast("无法保存，请检查浏览器存储空间和权限。");
      this.saveWarning = true;
    }
  }
  cancel() {
    this.groupGoal = undefined;
    this.visiting = undefined;
    this.steps = [];
    this.approach = undefined;
    this.trip = undefined;
    this.destination = undefined;
    this.moving = false;
  }
  open(page: Page | PopUp | null) {
    if (this.coaching && page) return;
    // Checking the clock or changing its rate must not interrupt a planned walk.
    if (page === "clock") this.moving = false;
    else if (this.page !== "clock" || page !== null) this.cancel();
    this.page = page;
    this.refreshPage();
    this.save();
  }
  // Navigation within a paused menu changes only the view.
  refreshPage() {
    this.revision++;
    this.onSound("click");
  }
  finish(message: string) {
    if (this.a.minute >= 1440) return this.nextDay();
    this.open(null);
    this.toast(message);
  }
  moveTo(p: Point, target?: Focus) {
    if (this.coaching || this.observing) return;
    this.cancel();
    const goal = target ?? round(p);
    const exit = target && "to" in target ? target : this.zone.exits.find((e) => isExit(e, goal));
    const steps = path(
      this.zone,
      this.a.pos,
      exit ?? goal,
      exit ? 0 : target ? reach(target) - 0.15 : 0,
      exit,
    );
    if (!steps) {
      this.toast("这里走不过去，试试旁边的空地。");
      return;
    }
    this.steps = steps;
    this.approach = target;
    if (!steps.length && target) this.interact(target);
  }
  travel(to: Place, goal = world[to].start) {
    if (this.coaching || this.observing) return;
    this.open(null);
    const exit = route(this.a.place, to)[0];
    this.moveTo(exit ?? goal, exit ?? this.zone.sites.find((s) => s === goal));
    if (this.steps.length) {
      this.trip = to;
      this.destination = goal;
    }
  }
  waitUntil(minute: number) {
    if (this.coaching || this.lap || !Number.isInteger(minute) || minute <= this.a.minute || minute >= 1440)
      return;
    // A jump replaces all walkers, so a path targeting an old walker cannot resume.
    this.cancel();
    if ((!this.observing || this.page === "clock") && this.speed > 1) this.speed = 1;
    this.a.minute = minute;
    this.populate();
    this.finish("时间到了 · 打开手帐查看安排");
  }
  cancelBooking(kind: Activity) {
    if (this.lap) return;
    const id = cancelInvitation(this.a, kind);
    if (!id) return;
    this.populate();
    this.finish("已取消和" + roster[id] + "的约定");
  }
  followTour() {
    if (this.a.tourStep < 0) this.a.tourStep = 0;
    const target = tour[this.a.tourStep];
    if (target) this.travel(target.place, target);
  }
  private checkTour() {
    const a = this.a;
    const target = tour[a.tourStep];
    if (!target || target.place !== a.place || dist(a.pos, target) > 1.45) return;
    a.tourStep++;
    if (a.tourStep === tour.length) {
      a.coins += 200;
      a.bag.bun += 3;
      this.finish("迎新巡礼完成 · 金币 +200 · 胡萝卜面包 +3");
    } else {
      this.toast("已到达 · " + target.label + "　" + a.tourStep + " / " + tour.length);
      this.save();
    }
    this.onSound("reward");
  }
  private enter(e: Exit) {
    const group = this.groupGoal,
      visiting = this.visiting;
    const dest = this.trip;
    const goal = this.destination;
    const previous = this.a.place;
    this.cancel();
    this.lap = null;
    this.a.place = e.to;
    const arrival = this.zone.exits.find((port) => port.to === previous)!;
    this.a.pos = { ...arrival.spawn };
    this.a.facing = e.face;
    this.formation.arrive(this.a);
    const home = meetingNow(this.a);
    if (e.to === "dormitory" && home?.kind === "home" && home.together) {
      const message = finishDate(this.a, home);
      this.populate();
      this.finish(message);
      return;
    }
    this.populate();
    const oldCount = this.a.visited.length;
    visit(this.a, e.to);
    const count = stamps.filter((p) => this.a.visited.includes(p)).length;
    const stamp =
      this.a.visited.length > oldCount && stamps.includes(e.to)
        ? count === stamps.length
          ? "全地点集章完成 · 金币 +300"
          : "新地点 · 集章 " + count + "/" + stamps.length
        : names[e.to];
    this.toast(stamp);
    this.save();
    this.onSound("travel");
    if (dest) {
      const next = route(this.a.place, dest)[0];
      if (visiting && !next) {
        const w = this.walkers.find((w) => w.id === visiting);
        if (!w || openInvite(this.a)?.id !== visiting) return this.toast("她已经有别的安排了。");
        return this.moveTo(w, w);
      }
      this.moveTo(next ?? goal ?? this.zone.start, next ?? this.zone.sites.find((s) => s === goal));
      this.visiting = visiting;
      if (this.a.companions.length) this.groupGoal = group;
      if (this.steps.length) {
        this.trip = dest;
        this.destination = goal;
      }
    }
  }
  get riverTarget() {
    return this.a.place === "riverbank" ? riverCourse[this.a.riverStep] : undefined;
  }
  runSection() {
    if (this.riverTarget) return this.moveTo(this.riverTarget);
    if (!this.lap) return;
    const loop = lane();
    const nearest = (goal: Point) =>
      loop.reduce((i, p, j) => (dist(p, goal) < dist(loop[i]!, goal) ? j : i), 0);
    const start = nearest(this.a.pos),
      end = nearest(checkpoints[this.lap.checkpoint]!);
    this.cancel();
    const approach = path(this.zone, this.a.pos, round(loop[start]!));
    if (!approach) return;
    const arc = start <= end ? loop.slice(start, end + 1) : [...loop.slice(start), ...loop.slice(0, end + 1)];
    this.steps = [...approach, ...arc];
  }
  tick(dt: number, x = 0, y = 0, run = false) {
    if (this.page) return;
    const a = this.a;
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    const previousMinute = a.minute;
    a.minute += dt * 1.5 * this.speed;
    const training = this.coaching?.id ?? this.lap?.partner;
    advanceCommunity(a, a.minute, !!this.observing, training ? { training } : undefined);
    if (
      !this.observing &&
      !this.lap &&
      !this.coaching &&
      periodsOfDay.some((k) => previousMinute < periods[k].decide && a.minute >= periods[k].decide)
    ) {
      const invitation = openInvite(a);
      if (invitation)
        this.toast(roster[invitation.id] + "想约你一起" + invitation.activity.title + " · V 查看");
    }
    const meetStart = practiceTime(a.plan).start;
    if (activePlan(a) && previousMinute < meetStart && a.minute >= meetStart)
      this.toast("合练时间到了 · 同学正在训练场看台等你");
    for (const date of a.bookings) {
      if (date.day !== a.day) continue;
      const slot = slotFor(date);
      if (previousMinute < slot.start && a.minute >= slot.start)
        this.toast(roster[date.id] + "正在" + slot.location + "等你");
      if (previousMinute < slot.end && a.minute >= slot.end) this.toast("今天的" + slot.title + "时间已过");
    }
    if (a.minute >= 1440) {
      this.nextDay();
      return;
    }
    if (this.coaching) {
      const run = this.coaching;
      if (run.advance(dt)) {
        const body = settleCoaching(a, run);
        this.coaching = null;
        this.populate();
        this.open({
          title: "训练报告 · " + drills[run.drill],
          portrait: run.id,
          body,
          actions: [
            { label: "查看训练档案", run: () => this.open("team") },
            { label: "结束指导", run: () => this.open(null) },
          ],
        });
        this.onSound("reward");
      } else this.syncSchedule();
      return;
    }
    this.checkCompany();
    this.moveWalkers(dt);
    if (this.observing) {
      this.lastSave += dt;
      if (this.lastSave > 4) this.save();
      return;
    }
    const manual = !!(x || y);
    if (manual) this.cancel();
    const before = { ...a.pos };
    this.sprint = (run || !!this.trip || !!this.lap || !!this.riverTarget) && a.stamina > 0;
    // Fitness improves sprint pace. Reading reduces exertion on longer trips.
    const speed = dt * (this.sprint ? 8.25 + Math.min(1.5, a.fitness * 0.1) : 5.15);
    if (manual) {
      const f = speed / Math.hypot(x, y);
      a.facing = direction(x, y);
      const p = a.pos;
      if (free(this.zone, p.x + x * f, p.y)) p.x += x * f;
      if (free(this.zone, p.x, p.y + y * f)) p.y += y * f;
    } else if (this.steps.length) a.facing = stride(a.pos, this.steps, speed);
    this.moving = dist(before, a.pos) > 0;
    if (a.companions.length) {
      this.formation.march(
        a,
        dt,
        this.moving,
        this.walkers.filter((w) => !this.companion(w.id)),
      );
      for (const { id, x, y, facing, moving } of a.companions) {
        const w = this.walkers.find((w) => w.id === id);
        if (w) Object.assign(w, { x, y, facing, moving });
      }
    }
    if (this.moving && this.sprint)
      a.stamina = Math.max(0, a.stamina - dt * Math.max(0.3, 0.55 - a.knowledge * 0.02));
    if (this.lap) {
      const r = dist(a.pos, point(clamp(a.pos.x, 46, 114), 41.5));
      this.lap.offTrack = r < 22.5 || r > 31;
      this.lap.seconds += dt * (this.lap.offTrack ? 3 : 1);
      if (
        dist(a.pos, checkpoints[this.lap.checkpoint]!) < 5 &&
        ++this.lap.checkpoint === checkpoints.length
      ) {
        const seconds = this.lap.seconds;
        const improved = a.record > 0 && seconds < a.record;
        const { partner, competition } = this.lap;
        if (a.place === "racecourse") {
          this.lap = null;
          const best = !a.tokyoBest || seconds < a.tokyoBest;
          if (best) a.tokyoBest = seconds;
          const prize = a.done.includes("tokyo") ? 0 : seconds <= 45 ? 240 : 100;
          if (prize) {
            a.coins += prize;
            a.done.push("tokyo");
            rememberMoment(a, "tokyo");
          }
          this.open({
            title: "东京赛场 · 草地挑战",
            body:
              "完赛 " +
              seconds.toFixed(1) +
              " 秒 · 个人最佳 " +
              a.tokyoBest.toFixed(1) +
              " 秒" +
              (best ? " · 新纪录！" : "") +
              (prize ? "　金币 +" + prize : "　今日奖励已领取。"),
            actions: [{ label: "返回看台", run: () => this.open(null) }],
          });
          this.onSound("reward");
          return;
        }
        a.week.laps++;
        a.record = a.record ? Math.min(a.record, seconds) : seconds;
        a.fitness++;
        a.coins += 60;
        const reward = 60 + complete(a, "practice");
        this.lap = null;
        const summary = "完赛 " + seconds.toFixed(1) + " 秒 · 体能 +1 · 金币 +" + reward + weeklyGoal(a);
        const result = competition ? finishRace(a, seconds) : "";
        if (partner && a.plan?.id === partner && a.plan.state === "ready") {
          rememberMoment(a, "practice", partner);
          const peer = shareBond(a, partner, 10);
          peer.fitness++;
          peer.partners[a.player] = (peer.partners[a.player] ?? 0) + 1;
          a.partners[partner] = (a.partners[partner] ?? 0) + 1;
          a.plan.state = improved ? "record" : "finished";
          this.open({
            title: roster[partner]!,
            portrait: partner,
            body:
              (improved ? "比上次还快！你刷新了个人纪录。" : "最后一个弯道，听见我们的脚步合在一起了吗？") +
              "　" +
              summary,
            actions: [{ label: "明天见", run: () => this.open(null) }],
          });
        } else if (competition) {
          this.open({
            title: "校内赛 · 第 " + weekNumber(a.day) + " 周",
            body: summary + "。" + result,
            actions: [
              { label: "查看手帐", run: () => this.open("journal") },
              { label: "继续散步", run: () => this.open(null) },
            ],
          });
        } else this.finish(summary);
        this.onSound("reward");
      }
    }
    if (this.riverTarget && dist(this.riverTarget, a.pos) < 1.2) {
      if (++a.riverStep === riverCourse.length) {
        this.finish(finishOuting(a));
        this.onSound("reward");
      } else {
        this.toast(a.riverStep === 1 ? "向东折返！" : "跑回中央！");
        this.save();
      }
    }
    const portal = this.zone.exits.find((e) => isExit(e, a.pos));
    if (portal) this.enter(portal);
    else if (!this.steps.length) {
      this.trip = undefined;
      this.destination = undefined;
      if (this.approach) {
        if (dist(a.pos, this.approach) > reach(this.approach)) this.moveTo(this.approach, this.approach);
        else this.interact(this.approach);
      }
    }
    this.offerGroup();
    this.checkTour();
    this.lastSave += dt;
    if (this.lastSave > 4) this.save();
  }
  nextDay() {
    this.coaching = null;
    advanceCommunity(this.a, 1439, !!this.observing);
    missedPractices(this.a);
    sleep(this.a, !!this.observing);
    this.lap = null;
    this.playSpeed = this.watchSpeed = 1;
    this.populate();
    this.finish("第 " + this.a.day + " 天 · 一觉醒来，体力充沛！");
    this.onSound("reward");
  }
  reset() {
    this.replaceCampus(fresh());
    this.save();
    this.toast("新学期开始了！");
  }
  importBackup(candidate: Progress) {
    if (this.page !== "backup" || this.lap || this.coaching || this.observing) return false;
    // Exercise the regular reload path on an isolated campus before changing
    // storage. A failed schedule rebuild or write leaves both originals intact.
    let next: Progress;
    try {
      next = new Campus(saveString(candidate)).a;
      this.onSave(next);
    } catch {
      return false;
    }
    this.replaceCampus(next);
    this.toast("已导入学园存档 · 春 " + next.day + " 日 · " + roster[next.player]);
    return true;
  }
  private replaceCampus(next: Progress) {
    this.cancel();
    this.sprint = false;
    this.coaching = null;
    this.observing = null;
    this.playSpeed = this.watchSpeed = 1;
    this.meetingPartner = "";
    this.lastSave = 0;
    this.saveWarning = false;
    this.a = next;
    this.music = false;
    this.lap = null;
    interruptFreeTime(next, next.player);
    this.populate();
    this.page = null;
    this.refreshPage();
  }
  change(id: string, race?: boolean) {
    if (this.coaching || !Object.hasOwn(roster, id) || this.observing) return;
    if (this.lap && id !== this.a.player) return this.finish("请先结束本次计时再切换角色。");
    if (this.a.outing === id) return this.finish("同行期间不能切换到这位伙伴。");
    if (
      (id === activePlan(this.a)?.id && this.a.minute < practiceTime(this.a.plan).end) ||
      this.a.bookings.some((b) => b.id === id && !expired(this.a, b))
    )
      return this.finish("你与这位同学有约，暂时不能切换到她。");
    for (const slot of Object.values(this.a.lives)) {
      if (
        slot.outing === id ||
        (slot.plan?.id === id && activePlan(slot) && this.a.minute < practiceTime(slot.plan).end) ||
        slot.bookings.some((b) => b.id === id && !expired(this.a, b))
      )
        return this.finish("这位同学已经接受了邀约，暂时不能切换。");
    }
    const slot = this.a.lives[id];
    const first = id !== this.a.player && (!slot || slot.unplayed) && id !== "trainer";
    this.a = switchProfile(this.a, id);
    interruptFreeTime(this.a, id);
    if (first) {
      const s = studentAt(id, this.a.minute, this.a.day, this.a.town.walks, this.a.town.life),
        area = world[s.place];
      this.a.place = s.place;
      this.a.pos = { ...(area.exits.find((e) => isExit(e, s.pos))?.spawn ?? s.pos) };
      this.a.visited = [s.place];
    }
    if (race !== undefined) this.a.race = race && isStudent(id);
    this.populate();
    if (isStaff(id)) return this.finish(staffRoles[id] + " · 按 J 查看今日值勤");
    this.finish(roster[id] + " · " + (this.a.race ? "决胜服" : "日常装"));
  }
  use(item: Item) {
    if (this.observing || this.coaching) return;
    this.finish(eat(this.a, item));
  }
  coachingMenu(kind: "practice" | "long_run" | "tokyo", partner?: string) {
    const a = this.a;
    if (a.player !== "trainer") return;
    const id = partner ?? a.team.lead;
    if (!id) return this.open("team");
    const start = (drill: Drill) => {
      const reason = coachBlock(a, id, drill);
      if (reason) return this.finish(reason);
      this.leave();
      a.team.lead ??= id;
      this.open(null);
      this.coaching = new Coaching(id, drill, a.lives[id]?.fitness ?? 0);
      this.syncSchedule();
    };
    const options: Drill[] =
      kind === "tokyo" ? ["tokyo"] : kind === "long_run" ? ["river"] : ["pace", "sprint", "bend"];
    if (kind === "practice" && eligible(a) && !partner) options.unshift("race");
    this.open({
      title: "场边指导 · " + roster[id],
      portrait: id,
      body:
        "学员体力 " +
        Math.ceil(a.lives[id]?.stamina ?? 100) +
        " / 100。完赛消耗 " +
        (kind === "long_run" ? 20 : 15) +
        " 点。训练员留在场边，按 E 给出配速指令，按 F 切换镜头。" +
        (kind === "practice" ? "耐力提升体能，冲刺强化末段速度，弯道训练兼顾学识。" : ""),
      actions: [
        ...options.map((drill) => ({ label: drills[drill], run: () => start(drill) })),
        { label: "离开", run: () => this.open(null) },
      ],
    });
  }
  stopCoaching() {
    if (!this.coaching) return;
    this.coaching = null;
    this.populate();
    this.finish("已停止指导，本次没有结算。");
  }
  interact(target = this.near()) {
    if (this.coaching || this.observing) return;
    this.cancel();
    if (!target) {
      this.toast("靠近人物或设施后再互动。");
      return;
    }
    if ("to" in target) {
      this.enter(target);
      return;
    }
    const a = this.a;
    a.facing = direction(target.x - a.pos.x, target.y - a.pos.y);
    if ("id" in target) meetWalker(this, target);
    else interactSite(this, target);
  }
}
