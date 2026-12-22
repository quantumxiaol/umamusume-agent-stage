import { salute } from "../game/trainer";
import { freeTime } from "../game/autonomy";
import { lines, liveMeeting } from "../game/community";
import { isHall, isRoom, nameplate, roomNumber, occupants, type Room } from "../game/dorms";
import { roster } from "../game/life";
import { raceGoal } from "../game/calendar";
import { activePlan, inviting } from "../game/friendship";
import { meetingNow } from "../game/invitations";
import { bundle, raceOutfit } from "../game/roles";
import { Campus, type Focus } from "../game/simulation";
import {
  checkpoints,
  lane,
  indoors,
  clamp,
  dist,
  names,
  point,
  tour,
  type Facing,
  type Point,
  type Place,
  type Prop,
  type Zone,
} from "../game/world";
import { box, floor, oval, tau, X, Y, type Brush } from "./ground";
import { campusGuide, localGuide } from "./guide";
import type { Pictures } from "./resources";
import { ActorBank, baseFrame } from "./actors";
import { animated, MotionBank } from "./animation";
import { bedPosition, motionTime, posture } from "./posture";

const paceLane = lane(29.5);
const bob = (t: number) => Math.round(Math.sin(t * 3) * 2);
function glint(c: Brush, x: number, y: number, r: number) {
  box(c, "#fffad6", x - r, y, 2 * r + 1, 1);
  box(c, "white", x, y - r, 1, 2 * r + 1);
}
function arrow(c: Brush, x: number, y: number, color = "#ffbd22") {
  const palette = color === "#66e7e4" ? ["#19575b", "#d8ffff", color] : ["#713f2a", "#fff4ac", color];
  for (let j = 0; j < 3; j++) {
    const a = 8 - j * 2;
    for (let i = -a; i <= a; i++) {
      const k = Math.abs(i) * 0.65;
      box(c, palette[j]!, x + i, y - 4 - k + j, 1, 9 - j * 2);
    }
  }
}
function roomSign(c: Brush, id: Room, x: number, top: number, player: string, hover: boolean) {
  const mine = occupants(id).some((who) => who === player);
  c.save();
  c.font = 'bold 12px "PingFang SC", sans-serif';
  c.textAlign = "center";
  const label = (mine ? "★ " : "") + nameplate(id);
  const half = Math.min(80, Math.max(43, Math.ceil(c.measureText(label).width / 2) + 9));
  box(c, "#472e30", x - half, top - 14, half * 2, 25);
  box(c, hover ? "#ffffe2" : "#f6c46d", x - half + 2, top - 12, half * 2 - 4, 20);
  box(c, mine ? "#26674e" : "#653931", x - half + 3, top - 11, half * 2 - 6, 18);
  c.fillStyle = mine ? "#fff39b" : "#fff5cf";
  c.fillText(label, x, top + 2, half * 2 - 12);
  box(c, "#663434", x - 20, top + 29, 40, 21);
  box(c, hover ? "#fff3ae" : "#ffce7a", x - 18, top + 30, 36, 18);
  box(c, "#fff4a8", x - 17, top + 31, 34, 2);
  c.font = "bold 13px monospace";
  c.fillStyle = "#543127";
  c.fillText(roomNumber(id), x, top + 44);
  c.restore();
}
function bubble(c: Brush, x: number, y: number) {
  box(c, "#704128", x - 10, y - 7, 21, 13);
  box(c, "#704128", x - 12, y - 5, 25, 9);
  box(c, "#704128", x - 2, y + 6, 5, 2);
  box(c, "#fff3cc", x - 9, y - 6, 19, 11);
  box(c, "#fff3cc", x - 11, y - 4, 23, 7);
  box(c, "#fff3cc", x - 1, y + 5, 3, 2);
  for (const dx of [-5, 0, 5]) box(c, "#74442a", x + dx - 1, y - 2, 3, 3);
}

export class View {
  private current?: Zone;
  private ground?: HTMLCanvasElement;
  private camera = point(0, 0);
  private time = 0;
  private greeting: { speaker: Campus["walkers"][number]; text: string; until: number } | undefined;
  private greeted = new Map<string, number>();
  private nextGreeting = 0;
  private motions = new MotionBank();
  private actors: ActorBank;
  private high = 0;
  private hits: { target: Focus; x: number; y: number; w: number; h: number }[] = [];
  private sorted: Prop[] = [];
  zoom = 1;
  width = 850;
  height = 490;
  hover: Focus | undefined;
  constructor(
    readonly game: Campus,
    private props: Pictures,
    initialImage: HTMLImageElement,
  ) {
    const initial = bundle(game.a.player, game.a.race, game.a.trainerProfile?.look);
    this.actors = new ActorBank(initial, initialImage);
  }
  resize(w: number, h: number) {
    const scale = clamp(h / 490, Math.min(1.32, w / 350), Math.max(1.18, w / 710)) * this.zoom;
    this.width = Math.round(w / scale);
    this.height = Math.round(h / scale);
  }
  guide(canvas: HTMLCanvasElement, wide: boolean) {
    const c = canvas.getContext("2d")!;
    if (wide) campusGuide(c, this.props, this.game.a.place);
    else localGuide(c, this.game.zone, this.props, this.ground!, this.game.a.pos, this.game.walkers);
  }
  locate(x: number, y: number) {
    const p = point((x + this.camera.x) / X, (y + this.camera.y) / Y);
    const target = this.hits.findLast(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
    )?.target;
    return { p, target };
  }
  private hit(target: Focus, x: number, y: number, w: number, h: number) {
    this.hits.push({ target, x: x - this.camera.x, y: y - this.camera.y, w, h });
  }
  private actor(c: Brush, place: Place, p: Point, id: string, face: Facing, moving: boolean, player: boolean) {
    const g = this.game;
    const key = bundle(id, player ? g.a.race : raceOutfit(id, place), g.a.trainerProfile?.look);
    const image = this.actors.get(key);
    const t = this.time;
    const actorTime = motionTime(id, t);
    const motion = animated.has(key) ? posture(g, place, id, p, face, moving, player, actorTime) : undefined;
    const clip = motion && this.motions.frame(key, motion, motion === "run" ? face : "down", actorTime);
    const bed = clip && motion === "sleep" ? bedPosition(place, id, p) : undefined;
    const x = Math.round((bed ?? p).x * X), y = Math.round((bed ?? p).y * Y);
    if (!image && !clip) return;
    if (!bed) {
      oval(c, "#37243c4d", x + 3, y, 16, 5);
      oval(c, "#40233853", x, y - 1, 10, 3);
    }
    if (clip) {
      const lift = motion === "run" && (clip.cutY / 64) % 2 ? 3 : 0;
      // Only the head and shoulders show above the dorm's own duvet.
      const height = bed ? 39 : 64;
      c.drawImage(clip.image, clip.cutX, clip.cutY, 64, height, x - 32, y - 61 - lift, 64, height);
    } else if (image) {
      const phase = moving
        ? Math.floor(t * (player && g.sprint ? 9 : 6)) % 2
        : Number(actorTime % 3.2 < 0.23);
      const frame = baseFrame(face, moving, phase);
      const lift = moving ? Math.floor(Math.abs(Math.sin(t * 15)) * 2) : 0;
      c.drawImage(image, frame.x, frame.y, 64, 64, x - 32, y - 61 - lift, 64, 64);
    }
    if (player || id === g.observing || id === g.coaching?.id) {
      arrow(c, x, y - 66 + bob(t), g.observing || g.coaching?.id===id ? "#66e7e4" : "#ffbd22");
    } else {
      const actor = p as Campus["walkers"][number];
      this.hit(actor, x - 19, y - 77, 38, 82);
      if (g.companion(id)) arrow(c, x, y - 66 + bob(t), "#66e7e4");
      else if (
        bed || g.observing
          ? false
          : g.stageFocus
            ? actor === g.stageFocus
            : inviting(g.a, id) ||
              activePlan(g.a)?.id === id ||
              meetingNow(g.a)?.id === id ||
              this.hover === actor ||
              (!g.a.done.includes("talk:" + id) && actor === g.walkers[0])
      )
        bubble(c, x, y - 67 + bob(t));
    }
  }
  private object(c: Brush, z: Zone, focus: Point, p: Prop) {
    const g = this.game;
    const img = this.props(p.kind);
    const w = img.width,
      h = img.height;
    const x = p.x * X,
      y = p.y * Y;
    const left = x - w / 2,
      bottom = y + (p.kind === "fountain" ? 51 : p.kind === "plot" ? 5 : 4);
    const top = bottom - h;
    if (
      left > this.camera.x + this.width ||
      left + w < this.camera.x ||
      bottom < this.camera.y ||
      top > this.camera.y + this.height
    )
      return;
    if (p.kind === "flag" && z.id === "main_lobby") {
      ellipse(c, x, y, 24, 11, "#f8f8d768");
      glint(c, x, y + bob(this.time), 4);
      return;
    }
    const covers = (actor: Point) =>
      actor.y < p.y && Math.abs(actor.x - p.x) * X < w / 2 + 8 && actor.y * Y > top + 8;
    const hidden = covers(focus) || g.a.companions.some(covers);
    if (hidden) c.globalAlpha = p.kind === "arch" ? 0.73 : 0.38;
    c.drawImage(img, Math.round(left), top);
    c.globalAlpha = 1;
    if (p.kind === "bayWindow") {
      const dusk = clamp((g.a.minute - 990) / 150, 0, 1);
      if (dusk) {
        c.save();
        c.globalAlpha = dusk;
        // Tint only the glass behind the curtains and nightstand lamps.
        c.beginPath();
        c.moveTo(x - 34, top + 37);
        c.bezierCurveTo(x - 29, top + 9, x + 29, top + 9, x + 34, top + 37);
        c.closePath();
        for (const dx of [-37, 4]) c.rect(x + dx, top + 46, 33, 60);
        c.clip();
        const twilight = c.createLinearGradient(0, top + 17, 0, top + 106);
        twilight.addColorStop(0, "#1d295bfc");
        twilight.addColorStop(1, "#294881bc");
        c.fillStyle = twilight;
        c.fillRect(x - 37, top + 14, 74, 94);
        for (const [dx, dy] of [
          [-18, 29],
          [5, 22],
          [23, 33],
          [15, 52],
          [-28, 63],
        ] as const)
          glint(c, x + dx, top + dy, 1);
        c.restore();
      }
    }
    if (p.kind === "fountain") {
      for (let j = 0; j < 20; j++) {
        const phi = j * 5.17;
        const v = Math.sin(this.time * 3 + j * 37);
        if (v > 0)
          glint(c, x + Math.cos(phi) * (58 + (j % 4) * 7), y + Math.sin(phi) * 27 - 8, Math.round(v * 3));
      }
      for (let j = 0; j < 16; j++) {
        const dx = [-30, 1, 30, 1][j % 4]!;
        box(
          c,
          "#f9ffffac",
          x + dx + Math.sin(j * 8) * 4,
          y - (dx ? -2 : 2) - 15 + ((this.time * 52 + j * 13) % 19),
          1,
          3,
        );
      }
    }
    if (p.kind === "plot") {
      const planted = g.a.planted[p.x + "," + p.y];
      if (planted)
        for (const dx of [-22, 0, 22])
          for (const dy of [-20, -6]) {
            if (planted < g.a.day) oval(c, "#ff802c", x + dx, y + dy, 6, 5);
            for (const i of [-1, 1]) {
              box(c, "#277345", x + dx + i * 2 - 2, y + dy - 8, 5, 7);
              box(c, "#b7e43f", x + dx + i * 3 - 2, y + dy - 8, 4, 4);
            }
          }
    }
    const site = z.sites.find((s) => s.prop === p);
    if (site && !hidden) {
      this.hit(site, left, top, w, h);
      if (this.hover === site) glint(c, x, top - 5, 5);
    }
    if (
      p.kind === "roomDoor" ||
      p.kind === "stairs" ||
      p.kind === "dormRed" ||
      p.kind === "dormBlue" ||
      p.kind === "door" ||
      p.kind === "bakery"
    ) {
      const door = z.exits.find((e) => e.x === p.x && e.y === p.y + 1);
      if (door) {
        if (isRoom(door.to)) {
          roomSign(c, door.to, x, top, g.a.player, this.hover === door);
          this.hit(door, x - 74, top - 15, 148, 27);
        }
        this.hit(door, left, top, w, h);
      }
    }
    if (p.kind === "hall") this.hit(z.exits[0]!, x - 48, y - 86, 96, 103);
  }

  paint(c: Brush, dt: number, z: Zone) {
    const g = this.game,
      a = g.a;
    const changed = z !== this.current;
    this.time += dt;
    const w = this.width,
      h = this.height;
    if (changed) {
      this.current = z;
      this.ground = floor(z);
      this.sorted = z.props.slice().sort((a, b) => a.y - b.y);
      this.hover = undefined;
    }
    const focus = g.focus ?? a.pos;
    const target = g.observing || g.coaching
      ? 0.48
      : g.stageFocus
        ? 0.39
        : z.id === "riverbank"
          ? 0.42
          : g.moving && a.facing === "down"
            ? 0.54
            : 0.675;
    this.high = changed ? target : this.high + (target - this.high) * Math.min(1, dt * 2);
    // A twin room fits a typical landscape screen. Keep both beds in view
    // instead of panning over the empty margin when moving between them.
    const left =
      isRoom(z.id) && w >= (z.w - 9) * X
        ? Math.round(((z.w - 1) * X - w) / 2)
        : w > z.w * X
          ? Math.round((z.w * X - w) / 2)
          : Math.round(clamp(focus.x * X - w / 2, Math.min(0, (z.w * X - w) / 2), Math.max(0, z.w * X - w)));
    const centeredTop =
      indoors(z.id) && z.id !== "main_lobby" && h > z.h * Y - 68
        ? Math.round((z.h * Y - h) / 2) + (isHall(z.id) ? -22 : isRoom(z.id) ? 10 : 0)
        : Math.round(clamp(focus.y * Y - h * this.high, -110, z.h * Y - h + 100));
    // Leave room for the follow controls even at the bottom edge of a small indoor scene.
    const top = g.observing ? Math.max(centeredTop, Math.ceil(focus.y * Y - h * 0.81)) : centeredTop;
    this.camera = point(left, top);
    this.hits = [];
    c.save();
    c.imageSmoothingEnabled = false;
    box(c, indoors(z.id) ? "#443248" : "#538f50", 0, 0, w, h);
    c.translate(-left, -top);
    c.drawImage(this.ground!, 0, 0);
    if (z.id === "riverbank") {
      for (let i = 0; i < 186; i++) {
        const x = (i * 127 + this.time * 13) % (z.w * X);
        const y = (32 + (i % 16)) * Y + Math.sin(this.time * 2 + i) * 2;
        box(c, "#e2fffe9e", x, y, 5 + Math.cos(this.time * 2 + i) * 4, 1);
      }
    }
    if (z.id === "pool") {
      for (let i = 0; i < 93; i++) {
        const x = 10 + ((i * 83 + this.time * 0.65) % 33),
          y = 16 + ((i * 23) % 11);
        box(
          c,
          "#c4fffa99",
          x * X,
          y * Y + Math.sin(this.time * 2 + i) * 3,
          10 + 6 * Math.sin(i + this.time),
          2,
        );
      }
    }
    if (!indoors(z.id) && z.id !== "riverbank")
      for (let i = -1; i <= Math.ceil(w / 100); i++) {
        const x = (Math.floor(left / 100) + i) * 100;
        if (top < 75) c.drawImage(this.props("tree"), x, -149);
        if (top + h > z.h * Y - 15) c.drawImage(this.props("oak"), x, z.h * Y - 7);
      }
    // Draw in increasing foot depth so that nearby objects can conceal distant ones.
    const actors = [
      ...g.walkers.map((walker) => ({
        p: walker,
        id: walker.id,
        face: walker.facing,
        moving: walker.moving && (!g.stageFocus || g.stageFocus === walker),
      })),
      ...(g.observing ? [] : [{ p: a.pos, id: a.player, face: a.facing, moving: g.moving }]),
    ].sort((a, b) => a.p.y - b.p.y);
    let i = 0;
    const drawThrough = (depth: number) => {
      while (i < actors.length && actors[i]!.p.y < depth) {
        const { p, id, face, moving } = actors[i++]!;
        // Leave a margin for speech bubbles, jumping runners and the offset of a sleeping sprite.
        // Walkers outside the viewport still simulate, but don't fetch action sheets.
        const x = p.x * X - left, y = p.y * Y - top;
        if (x < -128 || x > w + 128 || y < -64 || y > h + 192) continue;
        this.actor(c, z.id, p, id, face, moving, p === a.pos);
      }
    };
    for (const p of this.sorted) {
      drawThrough(p.y);
      this.object(c, z, focus, p);
    }
    drawThrough(Infinity);
    this.lighting(c, z, a.minute);
    if (!indoors(z.id)) this.petals(c, left, top);
    if (!g.page && !g.coaching) {
      // Only a nearby pair speaks on screen. Following one takes priority.
      const actors = g.walkers.slice().sort((a, b) => dist(a, focus) - dist(b, focus));
      let voice: { speaker: (typeof actors)[number]; text: string } | undefined;
      for (const w of actors) {
        if (dist(w, focus) > 9) break;
        if (g.observing && w.id !== g.observing) continue;
        const m = liveMeeting(a, w.id);
        if (!m || m.place !== z.id || !m.pair.every((id) => actors.some((other) => other.id === id)))
          continue;
        const speaker = (a.minute - m.minute) % 8 < 4 ? 0 : 1;
        const friend = actors.find((other) => other.id === m.pair[speaker])!;
        voice = { speaker: friend, text: lines(m)[speaker + 1]! };
        break;
      }
      if (!voice && !g.observing && !g.lap && a.player === "trainer") {
        if (this.time >= this.nextGreeting) {
          this.nextGreeting = this.time + 0.35;
          for (const w of actors) {
            if (dist(w, focus) > 4.5) break;
            if (w.moving || g.companion(w.id) || (this.greeted.get(w.id) ?? 0) > this.time) continue;
            const text = salute(a, w.id);
            if (!text || g.today(w.id).some((s) => s.at <= a.minute && a.minute <= s.leave && s.fixed)) continue;
            this.nextGreeting = this.time + 9;
            this.greeting = { speaker: w, text, until: this.time + 3 };
            this.greeted.set(w.id, this.time + 90);
            break;
          }
        }
        if (this.greeting && this.time < this.greeting.until && actors.includes(this.greeting.speaker)) {
          const w = this.greeting.speaker;
          if (!w.moving && dist(w, focus) <= 5) {
            const dx = focus.x - w.x, dy = focus.y - w.y;
            w.facing = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up";
            voice = this.greeting;
          }
        }
      }
      if (!voice && Math.floor(a.minute) % 24 < 4) {
        for (const w of actors) {
          if (dist(w, focus) > 7) break;
          if (w.moving || (g.observing && w.id !== g.observing)) continue;
          const plan = freeTime(a, w.id);
          if (!plan?.active || plan.friend || plan.slot.place !== z.id) continue;
          voice = { speaker: w, text: plan.activity.thought };
          break;
        }
      }
      if (voice) {
        const friend = voice.speaker;
        const text = roster[friend.id] + "  " + voice.text;
        c.font = 'bold 12px "PingFang SC", sans-serif';
        const size = Math.min(this.width - 12, Math.ceil(c.measureText(text).width) + 20);
        const x = clamp(friend.x * X, left + size / 2 + 4, left + this.width - size / 2 - 4);
        // Keep both faces and the camera marker visible in a crowded room.
        let y = friend.y * Y - 112;
        for (const actor of [focus, ...actors].sort((a, b) => b.y - a.y)) {
          if (Math.abs(actor.x * X - x) > size / 2 + 17) continue;
          const feet = actor.y * Y;
          if (y < feet + 4 && y + 30 > feet - 78) y = feet - 112;
        }
        y = Math.max(top + 5, y);
        const tail = clamp(friend.x * X, x - size / 2 + 8, x + size / 2 - 8);
        box(c, "#673823", x - size / 2 - 2, y - 2, size + 4, 28);
        box(c, "#fff8d9", x - size / 2, y, size, 24);
        box(c, "#fff8d9", tail - 4, y + 24, 8, 5);
        c.fillStyle = "#553322";
        c.textAlign = "center";
        c.fillText(text, x, y + 16, size - 12);
      }
    }
    if (g.observing || g.coaching) {
      c.restore();
      return;
    }
    for (const e of z.exits) {
      if (isRoom(e.to)) continue; // Number and residents are already shown on the door.
      const x = e.x * X,
        y = e.y * Y;
      const label = names[e.to];
      const near = z.id === "corridor" || isHall(z.id) || dist(e, a.pos) < 12;
      if (near && dist(e, a.pos) > 2.25) {
        const y0 =
          y +
          (e.face === "up" ? -58 : e.face === "down" ? (isRoom(z.id) ? -12 : indoors(z.id) ? -4 : 20) : -30) +
          bob(this.time);
        box(c, "#502f2cdd", x - 38, y0 - 9, 76, 19);
        c.font = "bold 11px sans-serif";
        c.textAlign = "center";
        c.fillStyle = "#fff4c6";
        c.fillText({ up: "↑ ", down: "↓ ", left: "← ", right: "→ " }[e.face] + label, x, y0 + 4);
      }
      this.hit(e, x - 42, y - 68, 84, 100);
    }
    if (!g.lap && g.steps.length) {
      for (const [j, p] of g.steps.entries()) if (j % 2 === 0) oval(c, "#fffdf0ce", p.x * X, p.y * Y, 3, 2);
      const end = g.steps.at(-1)!;
      ellipse(c, end.x * X, end.y * Y, 11 + bob(this.time), 6, "#fffdf1");
    }
    const spot = tour[a.tourStep];
    if (spot && spot.place === a.place && !g.lap) {
      ellipse(c, spot.x * X, spot.y * Y, 23 + bob(this.time), 12, "#ffffff");
      ellipse(c, spot.x * X, spot.y * Y, 20 + bob(this.time), 10, "#ec9b16");
      glint(c, spot.x * X, spot.y * Y - 16 + bob(this.time), 6);
    }
    if (g.riverTarget) {
      const p = g.riverTarget;
      const tx = clamp(p.x * X, left + 28, left + w - 28);
      const ty = clamp(p.y * Y, top + 65, top + h - 74);
      ellipse(c, p.x * X, p.y * Y, 26, 12, "#fffed2");
      arrow(c, tx, ty + bob(this.time), "#5bffdd");
    }
    if (g.lap) {
      if (g.lap.competition) {
        const ratio = Math.min(1, g.lap.seconds / raceGoal(a.day));
        const position = ratio * paceLane.length;
        const first = paceLane[Math.floor(position) % paceLane.length]!;
        const next = paceLane[(Math.floor(position) + 1) % paceLane.length]!;
        const x = (first.x + (next.x - first.x) * (position % 1)) * X;
        const y = (first.y + (next.y - first.y) * (position % 1)) * Y;
        ellipse(c, x, y, 16, 7, "#fffa9d");
        box(c, "#833938", x - 23, y - 29, 46, 17);
        c.fillStyle = "#fff9df";
        c.font = "bold 11px sans-serif";
        c.textAlign = "center";
        c.fillText("目标配速", x, y - 16);
      }
      const p = checkpoints[g.lap.checkpoint]!;
      const x = p.x * X,
        y = p.y * Y;
      ellipse(c, x, y, 5 * X, 5 * Y, "#ffec80");
      const tx = clamp(x, left + 32, left + w - 32),
        ty = clamp(y, top + 66, top + h - 72);
      c.save();
      c.translate(tx, ty);
      if (tx !== x || ty !== y) c.rotate(Math.atan2(y - ty, x - tx) - Math.PI / 2);
      c.scale(2, 2);
      arrow(c, 0, 0, "#72fdef");
      c.restore();
    }
    c.restore();
  }
  private petals(c: Brush, x: number, y: number) {
    for (let i = 0; i < 38; i++) {
      const t = this.time + i * 31.19;
      const px = x + ((i * 39.4 + t * 12 + 8 * Math.sin(t * 1.8)) % this.width);
      const py = y + ((t * 20 + i * 271.1) % this.height);
      box(c, i % 2 ? "#ffadbe" : "#ffd0d1", px, py, 3 + Math.sin(t), 2);
      box(c, "#fff3ed", px + Math.cos(t * 3), py - 1, 2, 1);
    }
    if (this.game.a.minute > 1090) return;
    for (const p of this.sorted) {
      if (p.kind !== "roses" || p.x % 3 !== 0) continue;
      const t = this.time + p.x + p.y;
      const px = p.x * X + Math.cos(t) * 19,
        py = p.y * Y - 28 + Math.sin(t * 1.8) * 10;
      for (const d of [-1, 1]) {
        const k = Math.abs(Math.cos(t * 10)) * 3;
        box(c, "#582b57", px, py - 3, d * (k + 2), 3);
        box(c, p.y % 2 ? "#ffd52d" : "#6ff2ff", px, py - 3, d * (k + 1), 2);
        box(c, "#fff5bd", px, py, d * k, 2);
      }
      box(c, "#45213f", px, py - 2, 1, 4);
    }
  }
  private lighting(c: Brush, z: Zone, minute: number) {
    const { x, y } = this.camera;
    const dusk = clamp((minute - 990) / 150, 0, 1);
    if (!dusk) return;
    box(c, "rgba(255,124,48," + Math.sin(dusk * Math.PI) * 0.24 + ")", x, y, this.width, this.height);
    box(c, "rgba(24,28,82," + dusk * (indoors(z.id) ? 0.26 : 0.62) + ")", x, y, this.width, this.height);
    if (isRoom(z.id)) {
      c.save();
      c.globalAlpha = dusk;
      for (const side of [-1, 1]) {
        box(c, "#213b70b8", (18 + 7 * side) * X - 31, 51, 62, 42);
        const px = 18 * X + side * 58,
          py = 135;
        const light = c.createRadialGradient(px, py, 2, px, py, 92);
        light.addColorStop(0, "#ffe796ac");
        light.addColorStop(0.45, "#ffba542b");
        light.addColorStop(1, "#ffb64b00");
        c.fillStyle = light;
        c.fillRect(px - 92, py - 92, 184, 184);
      }
      c.restore();
    }
    for (const p of z.props)
      if (p.kind === "lamp" || p.kind === "jukebox" || p.kind === "hall" || p.kind === "vendor") {
        const px = p.x * X,
          py = p.y * Y - (p.kind === "lamp" ? 70 : 32);
        const grad = c.createRadialGradient(px, py, 0, px, py, 96);
        grad.addColorStop(0, "rgba(255,240,163," + dusk * 0.8 + ")");
        grad.addColorStop(1, "#ff984000");
        c.fillStyle = grad;
        c.fillRect(px - 96, py - 96, 192, 192);
      }
  }
}
function ellipse(c: Brush, x: number, y: number, w: number, h: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.stroke();
}
