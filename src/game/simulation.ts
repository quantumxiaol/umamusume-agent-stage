import { freeTime, interruptFreeTime, openInvite } from "./autonomy";
import { saveString } from "./archive";
import { adjust, periods, periodsOfDay, visitMinutes } from "./pastimes";
import { Formation, maxCompany, freeUntil } from "./company";
import { groupBlock, groupDetails, groupActivity, type GroupActivity } from "./group";
import { finishDate, scenes } from "./dates";
import { Coaching, coachBlock, drills, settleCoaching, type Drill } from "./coaching";
import { advanceCommunity, greeting, liveMeeting, missedPractices, rememberMoment } from "./community";
import { isRoom, occupants, nameplate } from "./dorms";
import { homeOf } from "./residents";
import { isStaff, walkers, staffRoles } from "./roles";
import { dutyAt, meetStaff, staffStation } from "./staff";
import { venue } from "./venues";
import { finishOuting, outdoors } from "./outings";
import { eligible, finishRace, raceGoal, recap, weekend, weeklyGoal, weekNumber } from "./calendar";
import {
  bond,
  clock,
  complete,
  eat,
  fresh,
  garden,
  items,
  purchase,
  restore,
  roster,
  shareBond,
  sleep,
  studentSlot,
  switchProfile,
  visit,
  type Item,
  type Progress,
  type Profile,
} from "./life";
import { activePlan, inviting, recollection, rendezvous } from "./friendship";
import {
  isStudent,
  acceptInvitation,
  activities,
  appointments,
  slotFor,
  practiceTime,
  bookingToday,
  cancelInvitation,
  expired,
  meetingNow,
  summary,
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
  regionOf,
  tour,
  world,
  type Facing,
  type Place,
  type Region,
  type Point,
  type Exit,
  type Site,
} from "./world";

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

const replies: Record<string, string> = {
  "silence-suzuka": "刚才沿着林荫道跑了一趟。穿过拱门的时候，迎面吹来的风很舒服。今天想试试更快的配速。",
  "tokai-teio": "今天的步子轻得像要飞起来啦！等会儿去训练场，看我刷新一圈的纪录吧！",
  "mejiro-mcqueen": "听说商店街那家面包店又出新品了……只吃一小块的话，应该没关系吧？",
  "rice-shower": "米浴在花铺挑了好久。你觉得，粉色的玫瑰会让收到它的人开心吗？",
  "admire-vega": "傍晚来这里吧。灯亮之前，能看见第一颗星星落在水里。",
  "special-week": "早上吃过的胡萝卜面包真的好香！要是把家乡寄来的胡萝卜也种下去就好了。",
};
const smalltalk: Record<Region, string> = {
  library: "我借了一本赛道年鉴，要一起看最后一页吗？",
  cafeteria: "今天的焗饭闻起来特别香呢！",
  council: "报名表要交给坐在窗边的值日同学。",
  infirmary: "今天累了就先好好休息吧。",
  office: "今天的训练量写在白板上啦。",
  clubroom: "刚才大家在研究最后直道的录像。",
  gym: "再做一组就去喝水吧。",
  pool: "换气的节奏和跑步很不一样呢。",
  miho_1f: "明天也要早起，晚安啦。",
  shrine: "在这里许个愿吧。",
  racecourse: "站在这片草地上，连呼吸都不一样了。",
  bakery_shop: "刚刚出炉的面包香气飘到街上了！",
  station: "去公园的路在西边。",
  park: "要不要一起野餐？",
  riverbank: "听，桥上有一列电车经过。",
  ritto_1f: "明天也一起去上课吧。",
  corridor: "教室在靠窗的那一头。",
  classroom: "最后一个弯道，什么时候开始加速好呢？",
  goddess_plaza: "在喷泉旁边站一会儿吧。水花溅到手背上，凉丝丝的。",
  academy_gate: "穿过两排树往北走，就能看见蓝顶拱廊。南边过了斑马线就是宿舍。",
  dormitory: "菜圃里的胡萝卜发芽了！明天早上来看看，说不定能收一大篮。",
  training_ground: "起跑旗旁边可以计时。先去右边的弯道，逆时针绕一整圈，记得留点体力冲刺！",
  main_lobby: "自习结束了。要不要去右边的点唱机听首曲子？",
  shopping_street: "街角的花店今天进了粉玫瑰。挑一枝送给朋友吧！",
};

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
  private shareFreeTime(id: string) {
    const a = this.a,
      offer = openInvite(a),
      w = this.walkers.find((w) => w.id === id);
    if (
      this.lap ||
      this.observing ||
      this.coaching ||
      !w ||
      !offer?.active ||
      offer.id !== id ||
      dist(a.pos, w) > 2.5 ||
      a.place !== offer.slot.place
    )
      return this.finish("这次没赶上，下次再一起吧。");
    const { choice, activity } = offer;
    if (a.coins < activity.price) return this.finish("金币不足，稍后还可以来找她。");
    choice.reply = "joined";
    a.coins -= activity.price;
    a.minute += visitMinutes;
    advanceCommunity(a, a.minute, false, { visiting: id });
    shareBond(a, id, 4);
    if (choice.kind === "study" || choice.kind === "tactics") a.knowledge++;
    else a.stamina = Math.min(100, a.stamina + (activity.price ? 20 : 10));
    const needs = a.town.life.needs[a.player];
    if (needs) adjust(needs, ...activity.effect);
    // The host receives the activity's effects once at the usual checkpoint.
    adjust(a.town.life.needs[id]!, 0, 0, 6);
    rememberMoment(a, "activity", id, "应邀一起" + activity.title);
    this.populate();
    this.finish("和" + roster[id] + "一起" + activity.title + " · 好感 +4");
    this.onSound("reward");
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
  private finish(message: string) {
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
    const trainer = a.player === "trainer";
    a.facing = direction(target.x - a.pos.x, target.y - a.pos.y);
    const close = () => this.open(null);
    if ("id" in target) {
      const id = target.id;
      if (!a.done.includes("talk:" + id)) rememberMoment(a, "greeting", id);
      const bonus = bond(a, id);
      if (isStaff(id)) {
        const visit = meetStaff(this, target, id);
        if (bonus) visit.body += "　好感 +" + bonus;
        if (this.lap) delete visit.contact;
        return this.open(visit);
      }
      const reward = complete(a, "talk");
      const actions = [{ label: "回头见", run: close }];
      if (!this.lap)
        actions.unshift({
          label: "当面邀约",
          run: () => {
            this.meetingPartner = id;
            this.open("planner");
          },
        });
      if (!this.lap)
        actions.splice(1, 0, {
          label: this.companion(id) ? "结束同行" : "邀请同行",
          run: () => this.inviteAlong(id),
        });
      if (a.bag.rose && !a.done.includes("gift:" + id) && (a.hearts[id] ?? 0) < 100)
        actions.unshift({
          label: "送一枝玫瑰",
          run: () => {
            const gained = bond(a, id, true);
            if (gained) rememberMoment(a, "gift", id);
            this.finish("谢谢你！ · " + roster[id] + " 好感 +" + gained);
            this.onSound("reward");
          },
        });
      const greetingLine = isRoom(a.place)
        ? a.minute < 720
          ? "早呀，窗外好亮。出门前记得带上今天的课本哦。"
          : "我把明早的闹钟调好啦，今天也辛苦了。"
        : (replies[id] ?? smalltalk[regionOf(a.place)]);
      let line = a.done.includes("gift:" + id) ? "花香还留在手上呢。" : greetingLine;
      const date = meetingNow(a),
        today = bookingToday(a);
      if (a.outing === id && !date && !rendezvous(a, id)) {
        line = a.done.includes("shared")
          ? trainer
            ? "去河堤吧，请您帮我计时！"
            : "吃饱了，一起去河堤跑一趟吧！"
          : "带便当了吗？去公园的花亭坐坐吧。";
      } else if (date?.id === id) {
        const scene = scenes[date.kind];
        if (scene) {
          line = scene.line + "　" + slotFor(date).note;
          actions.unshift({
            label: scene.action,
            run: () => {
              if (date.kind === "home") {
                date.together = true;
                this.travel("dormitory");
                return;
              }
              const result = finishDate(a, date);
              this.populate();
              this.finish(result);
            },
          });
        } else if (date.kind === "shopping") {
          line = date.together
            ? "走累了吗？去咖啡小站坐一会儿吧。"
            : "看，今天花店摆出了新花！沿街逛到咖啡小站吧？";
          actions.unshift({
            label: date.together ? "去咖啡小站" : "一起逛逛",
            run: () => {
              date.together = true;
              this.travel("shopping_street", point(47, 22));
            },
          });
        } else {
          line = a.bag.bento
            ? "一起去花亭，尝尝今天的便当吧。"
            : "还没带便当吗？麦穗面包屋可以做，我在这里等你。";
          actions.unshift({
            label: a.bag.bento ? "去花亭" : "去做便当",
            run: () => {
              if (!a.bag.bento) return this.travel("bakery_shop");
              this.open(null);
              const gazebo = this.zone.sites.find((s) => s.event === "picnic")!;
              this.moveTo(gazebo, gazebo);
            },
          });
        }
      } else if (today?.id === id && !rendezvous(a, id)) {
        line = "别忘了我们的约定哦！" + summary(a.day, today);
      } else if (!this.lap && inviting(a, id)) {
        const count = a.partners[id] ?? 0;
        const invitation = trainer
          ? "今天放学后，您能来帮我计时吗？"
          : id === "tokai-teio"
            ? "今天来比比谁的末段冲刺更快吧！"
            : id === "mejiro-mcqueen"
              ? "能陪我试试均匀的配速吗？"
              : "放学后一起跑一圈吗？";
        line =
          (count && !trainer ? "已经合练 " + count + " 次了，今天也一起吧！" : invitation) +
          "15:00 到 18:00，我在训练场看台旁等你。";
        actions.unshift(
          {
            label: trainer ? "我来指导训练" : "一起跑吧",
            run: () => {
              if (!acceptInvitation(a, { kind: "practice", id, day: a.day }))
                return this.finish("日程有变，今天无法合练。");
              this.finish("约定已记入手帐 · 按 J 查看或快进");
            },
          },
          {
            label: "今天另有安排",
            run: () => {
              a.plan = { id, state: "declined" };
              this.finish("那就改天见吧。");
            },
          },
        );
      } else if (!this.lap && rendezvous(a, id)) {
        line = trainer
          ? "训练员，准备好了，请您在场边帮我计时！"
          : "等到你了！去方格旗下集合，沿着白线跑一圈吧。";
        actions.unshift({
          label: trainer ? "去场边计时" : "一起去起点",
          run: () => {
            a.plan!.state = "ready";
            this.open(null);
            const flag = this.zone.sites.find((s) => s.event === "practice")!;
            this.moveTo(flag, flag);
          },
        });
      } else if (activePlan(a)?.id === id) {
        line =
          a.minute < practiceTime(a.plan).end
            ? clock(practiceTime(a.plan).start) + "，训练场看台见。"
            : "天色晚了，下次早点来吧。";
      }
      const moment = freeTime(a, id);
      if (moment?.active && !this.lap && moment.slot.place === a.place) {
        const visit = openInvite(a);
        if (visit?.id === id) {
          const { activity } = visit;
          const cost = activity.price ? " · " + activity.price + " 金" : "";
          line = activity.invite;
          actions.unshift({
            label: "应邀 · " + activity.title + "（" + visitMinutes + " 分钟" + cost + "）",
            run: () => this.shareFreeTime(id),
          });
        } else if (moment.choice.reply === "joined" && moment.choice.invited === a.player)
          line = "今天能一起" + moment.activity.title + "，真好。";
        else if (!date && !today && !activePlan(a)) line = moment.activity.thought + "　" + line;
      }
      this.open({
        title: roster[id]!,
        portrait: id,
        ...(!this.lap ? { contact: target } : {}),
        body:
          (recollection(a, id) || greeting(a, id)) +
          line +
          (bonus ? "　好感 +" + bonus : "") +
          (reward ? "　金币 +" + reward : ""),
        actions,
      });
      return;
    }
    const station = staffStation(this, target.event);
    if (station) return this.open(station);
    const title = target.label;
    const dialog = (body: string, label: string, run: () => void) =>
      this.open({
        title,
        body,
        actions: [
          { label, run },
          { label: "离开", run: close },
        ],
      });
    const shop = (body: string, ...stock: Item[]) =>
      this.open({
        title,
        body,
        actions: [
          ...stock.map((i) => ({
            label: items[i].name + " · " + items[i].price + " 金",
            run: () => this.finish(purchase(a, i)),
          })),
          { label: "离开", run: close },
        ],
      });
    if (
      trainer &&
      target.event === "long_run" &&
      !a.done.includes("river") &&
      (!a.outing || a.done.includes("shared")) &&
      bookingToday(a)?.kind !== "picnic"
    )
      return this.coachingMenu("long_run", a.outing ?? undefined);
    if (trainer && (target.event === "strength" || target.event === "swim") && !a.team.lead)
      return this.open("team");
    if (trainer && target.event === "planning")
      return this.open({
        title: "训练员办公室",
        body:
          "担当 · " +
          (a.team.lead ? roster[a.team.lead] : "尚未选择") +
          "。选择担当、查看成绩或准备今天的训练。",
        actions: [
          { label: "担当与训练档案", run: () => this.open("team") },
          { label: "制定计划", run: () => this.finish(venue(a, "planning")!.run()) },
          { label: "离开", run: close },
        ],
      });
    if (target.event === "people") return this.open("people");
    const service = venue(a, target.event);
    if (service) return dialog(service.body, service.label, () => this.finish(service.run()));
    const activity = outdoors(a, target, (msg) => this.finish(msg), close);
    if (typeof activity === "string") return this.finish(activity);
    if (activity) return this.open(activity);
    switch (target.event) {
      case "journal":
        return this.open("journal");
      case "lesson": {
        if (weekend(a.day)) return this.finish("周末休课 · 公告栏可以报名校内赛。");
        if (a.done.includes("lesson")) return this.finish("今天的课已结束，明早再来吧。");
        if (a.minute >= 720) return this.finish("上午课已结束，明天中午前来上课吧。");
        if (a.stamina < 10) return this.finish("听课需要 10 点体力。");
        return dialog(
          "《弯道与节奏》 · 听课至中午，体力 −10，学识 +2。",
          trainer ? "旁听战术课" : "开始听课",
          () => {
            a.done.push("lesson");
            a.week.lessons++;
            const bonus = weeklyGoal(a);
            a.knowledge += 2;
            a.stamina -= 10;
            a.minute = 720;
            rememberMoment(a, "lesson");
            this.populate();
            this.open({
              title: "午休铃声",
              body: "弯道保持节奏，出弯再加速。学识 +2。趁午休去大厅安排下午的训练吧。" + bonus,
              actions: [
                { label: "去大厅", run: () => this.travel("main_lobby", point(22, 29)) },
                { label: "留在教室", run: close },
              ],
            });
          },
        );
      }
      case "wish": {
        if (a.done.includes("wish")) return this.finish("水面映着蓝天。明天再来许愿吧。");
        return dialog("水花在阳光下闪闪发亮。今天想许个什么愿望？", "许愿", () => {
          a.done.push("wish");
          a.bag.rose++;
          this.finish("池边飘来一枝粉玫瑰。");
          this.onSound("reward");
        });
      }
      case "meet":
        return dialog("钟声从玻璃穹顶传来。这里是大家约好见面的地方。", "查看同学", () =>
          this.open("wardrobe"),
        );
      case "music":
      case "show":
        return dialog("曲目　春风练习曲", this.music ? "停止播放" : "播放音乐", () => {
          this.music = !this.music;
          if (this.music) a.muted = false;
          this.finish(this.music ? "正在播放 · 春风练习曲" : "音乐已停止");
        });
      case "read": {
        if (a.done.includes("read")) return this.finish("今天的功课完成了，明天再来吧。");
        if (a.stamina < 8) return this.finish("自习需要 8 点体力。");
        return dialog("花 30 分钟研读《赛道与步幅》，消耗 8 点体力。", "开始自习", () => {
          a.stamina -= 8;
          a.knowledge++;
          a.minute += 30;
          this.finish("学识 +1 · 金币 +" + complete(a, "read"));
        });
      }
      case "fridge":
        return this.open("bag");
      case "guide":
        return this.open("map");
      case "news": {
        const w = a.week;
        const actions = [{ label: "打开手帐", run: () => this.open("journal") }];
        if (!w.enrolled)
          actions.unshift({
            label: "报名校内赛",
            run: () => {
              w.enrolled = true;
              this.finish("报名成功 · 周六或周日去训练场起跑旗参赛！");
            },
          });
        else if (w.result === null)
          actions.unshift({ label: "前往训练场", run: () => this.travel("training_ground") });
        this.open({
          title: "第 " + weekNumber(a.day) + " 周 · 校内公告",
          body:
            "听课 2 次、跑圈 2 次可得 120 金。周末起跑旗集合，单圈目标 " +
            raceGoal(a.day) +
            " 秒，完赛 100 金，达标 250 金。　" +
            recap(w, a.day).replace("未参赛", "已报名"),
          actions,
        });
        return;
      }
      case "outfit":
        return this.open("wardrobe");
      case "rest":
        return dialog("休息半小时，恢复 25 点体力。", "坐一会儿", () => {
          a.minute += 30;
          a.stamina = Math.min(100, a.stamina + 25);
          this.finish("稍作休息，精神好多了。");
        });
      case "sleep":
        if (isRoom(a.place)) {
          const owner = occupants(a.place)[target.prop?.kind === "bedLeft" ? 0 : 1];
          if (owner !== a.player) {
            const home = homeOf(a.player);
            return dialog(
              (owner ? "这是" + roster[owner] + "的床。" : "这张床暂时空着。") +
                "可以回" +
                home.label +
                "休息。",
              isStudent(a.player) ? "回自己的床" : "回办公室",
              () => this.travel(home.place, home.pos),
            );
          }
        }
        return dialog("睡到明早 7 点，恢复全部体力，刷新每日任务。", "休息过夜", () => this.nextDay());
      case "tokyo":
      case "practice": {
        if (trainer) {
          const plan = activePlan(a);
          if (target.event === "practice" && plan && plan.state !== "ready" && rendezvous(a, plan.id))
            return this.finish("先到看台与约好的学员会合。");
          return this.coachingMenu(
            target.event,
            target.event === "practice" && plan?.state === "ready" && rendezvous(a, plan.id)
              ? plan.id
              : undefined,
          );
        }
        if (this.lap)
          return dialog("已通过 " + this.lap.checkpoint + " / 6 个计时点。", "结束本次训练", () => {
            this.lap = null;
            this.finish("已停止计时");
          });
        if (a.stamina < 15) return this.finish("训练需要 15 点体力，先去看台歇会儿吧。");
        const partner = a.plan?.state === "ready" && rendezvous(a, a.plan.id) ? a.plan.id : null;
        const start = (competition: boolean) => {
          if (partner && !competition) {
            const peer = studentSlot(a, partner);
            if (peer.stamina < 15) return this.finish(roster[partner] + "体力不足，合练需要双方各有 15 点体力。");
            peer.stamina -= 15;
          }
          this.leave();
          a.stamina -= 15;
          this.lap = {
            checkpoint: 0,
            seconds: 0,
            offTrack: false,
            competition,
            ...(partner && !competition ? { partner } : {}),
          };
          close();
        };
        if (target.event === "tokyo")
          return dialog(
            "草地一圈 · 通过六个计时点，消耗 15 体力。每日首次完赛奖励 100 金，45 秒内为 240 金。" +
              (a.tokyoBest ? "个人最佳 " + a.tokyoBest.toFixed(1) + " 秒。" : ""),
            "挑战草地赛",
            () => start(false),
          );
        const actions = [
          { label: partner ? "开始合练" : "开始计时", run: () => start(false) },
          { label: "离开", run: close },
        ];
        if (eligible(a)) actions.unshift({ label: "参加校内赛", run: () => start(true) });
        return this.open({
          title,
          actions,
          body:
            (eligible(a) ? "周末校内赛 · 目标 " + raceGoal(a.day) + " 秒。 " : "") +
            (partner ? "与" + roster[partner] + "合练，双方各消耗 15 体力。 " : "") +
            "逆时针通过 6 个计时点。按 E 或点计时条沿跑道跑一段，也可以自己跑。离开跑道按三倍计时。" +
            (partner ? "" : "消耗 15 体力，") + "完赛奖励 60 金。",
        });
      }
      case "garden": {
        const seeds = a.bag.seed;
        const message = garden(a, target);
        const reward = seeds !== a.bag.seed ? complete(a, "garden") : 0;
        return this.finish(message + (reward ? " 金币 +" + reward : ""));
      }
      case "drink":
        return shop("一瓶冰牛奶能恢复 25 点体力。", "milk");
      case "bread":
        return shop("刚出炉的面包，带着一点胡萝卜的甜味。", "bun", "carrot");
      case "flowers":
        return shop("粉玫瑰可以送给同学，种子可以种在宿舍菜圃。", "rose", "seed");
      case "coffee": {
        const date = meetingNow(a);
        if (date?.together && date.kind === "shopping" && !a.done.includes("shopping")) {
          return dialog(
            "和" + roster[date.id] + "在露台聊聊今天逛到的好物，休息 20 分钟。无需消费。",
            "一起坐坐",
            () => {
              if (a.done.includes("shopping") || meetingNow(a) !== date) return;
              rememberMoment(a, "shopping", date.id);
              a.done.push("shopping", "shopping:" + date.id);
              shareBond(a, date.id, 6);
              a.minute += 20;
              a.bookings = a.bookings.filter((other) => other !== date);
              this.onSound("reward");
              this.finish("和" + roster[date.id] + "逛完商店街 · 好感提升");
            },
          );
        }
        return dialog("一杯拿铁，恢复 40 点体力，售价 50 金。", "点一杯", () => {
          if (a.coins < 50) return this.finish("金币不足");
          a.coins -= 50;
          a.stamina = Math.min(100, a.stamina + 40);
          this.finish("喝完了拿铁。");
        });
      }
    }
  }
}
