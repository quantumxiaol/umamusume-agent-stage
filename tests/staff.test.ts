import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import {
  confirmedFacts,
  previewTurn,
  sessionRequest,
  turnRequest,
  type StageSession,
} from "../src/agent/stage";
import { saveString } from "../src/game/archive";
import { describe } from "../src/game/community";
import { roommateOf } from "../src/game/dorms";
import { acceptInvitation, canSchedule } from "../src/game/invitations";
import { bundle, roster } from "../src/game/life";
import { free, isExit } from "../src/game/navigation";
import { homeOf, residents } from "../src/game/residents";
import { directory, isStudent, staffIds } from "../src/game/roles";
import { agenda, studentAt } from "../src/game/schedule";
import { Campus } from "../src/game/simulation";
import { duties, dutySite, onRecord } from "../src/game/staff";
import { world } from "../src/game/world";
import { matchesStudent } from "../src/ui/directory";
import { choose, go, reload, talk, visit, walk } from "./helpers";

const director = "akikawa-yayoi",
  secretary = "hayakawa-tazuna";
const suzuka = "silence-suzuka";
const caps = {
  schema_version: "agent_stage_api.v1",
  turn_schema_version: "agent_stage_turn.v1",
  live_stage_schema_version: "live_stage.v1",
  player_character: 1,
  client_turn_id: 1,
  world_revision: 1,
  allowed_actions: 1,
  action_results: 1,
};

it("lists single-outfit staff without assigning student beds, interests or sports", () => {
  expect(directory.slice(0, 3)).toEqual(["trainer", director, secretary]);
  expect(roster[director]).toBe("秋川理事长");
  expect(roster[secretary]).toBe("骏川手纲");
  expect(matchesStudent(director, "秋川弥生")).toBe(true);
  expect(matchesStudent(secretary, "秘书")).toBe(true);
  const g = new Campus();
  for (const id of staffIds) {
    expect(isStudent(id)).toBe(false);
    expect(residents).not.toContain(id);
    expect(matchesStudent(id, id.replace("-", "_"))).toBe(true);
    expect(roommateOf(id)).toBeUndefined();
    expect(g.a.town.life.needs[id]).toBeUndefined();
    expect(bundle(id, true)).toBe(id);
    expect(acceptInvitation(g.a, { id, kind: "practice", day: 1 })).toBe(false);
    expect(g.join(id)).toBe(false);
  }
});

it.each(staffIds)("walks the whole shift for %s and leaves no duplicate on takeover", (id) => {
  const g = new Campus();
  for (const day of [1, 6]) {
    const stops = agenda(id, day);
    for (let minute = 420; minute < 1440; minute += 3) {
      const s = studentAt(id, minute, day);
      expect(free(world[s.place], s.pos.x, s.pos.y)).toBe(true);
      if (!s.moving) expect(world[s.place].exits.some((e) => isExit(e, s.pos))).toBe(false);
    }
    expect(stops.at(-1)?.place).toBe("office");
  }
  const initial = g.where(id);
  g.change(id, true);
  expect(g.a).toMatchObject({ player: id, place: initial.place, pos: initial.pos, race: false });
  expect(g.walkers.some((w) => w.id === id)).toBe(false);
  g.watch(id);
  expect(g.focus?.id).toBe(id);
  for (const start of [600, 735, 900, 1140]) {
    g.watchNext();
    expect(g.a.minute).toBe(start);
    expect(g.focus?.id).toBe(id);
    expect(g.zone.id).toBe(g.today(id).find((s) => s.at === start)!.place);
  }
  g.watch(null);
  expect(g.a.place).toBe(initial.place);
  g.nextDay();
  expect(g.a).toMatchObject({ place: "office", pos: homeOf(id).pos, minute: 420, day: 2 });
});

it.each(staffIds)("navigates, pays and saves each of %s's shifts only once per day", (id) => {
  let g = new Campus();
  g.change(id);
  let count = 0;
  for (const d of duties[id]) {
    g.travel(d.place, dutySite(d));
    walk(g);
    expect(g.a.place).toBe(d.place);
    choose(g, d.title);
    count++;
    expect(g.a.coins).toBe(300 + 50 * count);
    expect(g.a.knowledge).toBe(count);
    g = new Campus(saveString(g.a));
    expect(onRecord(g.a, d)).toBe(true);
    expect(describe(g.a.town.books[id]!.events.at(-1)!)).toContain(d.title);
    g.interact(dutySite(d));
    expect(choose(g, "离开")).toContain("已记在手帐");
    expect(g.a.coins).toBe(300 + 50 * count);
  }
  g.change("trainer");
  expect(g.a.coins).toBe(300);
  expect(g.a.knowledge).toBe(0);
  g.change(id);
  expect(g.a.knowledge).toBe(3);
  visit(g, "office", "sleep");
  choose(g, "休息过夜");
  expect(g.a.day).toBe(2);
  expect(g.a.done).toEqual([]);
  expect(g.a.coins).toBe(450);
});

it("offers distinct desk services without granting training rights", () => {
  let g = new Campus();
  talk(g, director);
  expect(g.join(director)).toBe(false);
  expect(confirmedFacts(g, director)).toContain("10:00 在学生会室");
  choose(g, "报名校内赛");
  expect(g.a.week.enrolled).toBe(true);
  expect(confirmedFacts(g, director)).toContain("已报名本周校内赛");
  go(g, "main_lobby");
  talk(g, secretary);
  choose(g, "领取今日牛奶");
  expect(g.a.bag.milk).toBe(2);
  g = reload(g);
  talk(g, secretary);
  expect(confirmedFacts(g, secretary)).toContain("今天已领过牛奶");
  expect(g.page).not.toHaveProperty(
    "actions",
    expect.arrayContaining([expect.objectContaining({ label: "领取今日牛奶" })]),
  );
  choose(g, "查询学园日程");
  expect(g.page).toBe("people");
  expect(g.a.town.books[secretary]?.ties.trainer?.count).toBeGreaterThan(0);
  g.change(secretary);
  expect(g.a.week.enrolled).toBe(false);
  for (const kind of ["practice", "strength", "swim"] as const)
    expect(canSchedule(g.a, { id: suzuka, day: g.a.day, kind })).toBe(false);
  expect(canSchedule(g.a, { id: suzuka, day: g.a.day, kind: "coffee" })).toBe(true);
  for (const [zone, action] of [
    ["main_lobby", "news"],
    ["training_ground", "practice"],
    ["racecourse", "tokyo"],
    ["gym", "strength"],
    ["pool", "swim"],
    ["riverbank", "long_run"],
  ] as const) {
    visit(g, zone, action);
    choose(g, "离开");
    expect(g.lap || g.coaching).toBeNull();
  }
});

it("keeps a staff member's coffee appointment on both calendars after switching roles", () => {
  let g = new Campus();
  g.change(secretary);
  talk(g, suzuka);
  expect(confirmedFacts(g, suzuka)).toContain("玩家是教职员");
  expect(g.page).not.toHaveProperty(
    "actions",
    expect.arrayContaining([expect.objectContaining({ label: "一起跑吧" })]),
  );
  expect(acceptInvitation(g.a, { id: suzuka, kind: "coffee", day: g.a.day })).toBe(true);
  g.change("trainer");
  g = new Campus(saveString(g.a));
  g.waitUntil(990);
  for (const id of [secretary, suzuka]) {
    expect(g.where(id).place).toBe("shopping_street");
    expect(g.today(id).find((s) => s.at === 990)?.label).toContain("喝咖啡");
  }
  g.change(secretary);
  go(g, "shopping_street");
  talk(g, suzuka);
  choose(g, "坐下喝咖啡");
  expect(g.a.bookings).toHaveLength(0);
  expect(g.a.town.books[suzuka]?.ties[secretary]?.count).toBeGreaterThan(0);
});

it.each([
  {
    player: secretary,
    npc: director,
    actor: "uma_akikawa_yayoi",
    location: "goddess_plaza",
    anchor: "wish",
    line: "出发！一起去喷泉边吧！",
  },
  {
    player: director,
    npc: secretary,
    actor: "hayakawa_tazuna",
    location: "main_lobby",
    anchor: "read",
    line: "好的，理事长，请往图书馆这边走。",
  },
] as const)(
  "binds the $npc card with $player in control",
  ({ player, npc, actor, location, anchor, line }) => {
    const g = new Campus();
    expect(sessionRequest(g, director, caps).character_names).toEqual(["秋川理事长"]);
    expect(confirmedFacts(g, director)).toContain("学园理事长");
    expect(confirmedFacts(g, director)).not.toContain("学员可用体力");
    g.change(player);
    go(g, location);
    const create = sessionRequest(g, npc, caps);
    expect(create.player_character_name).toBe(roster[player]);
    expect(create.character_names).toEqual([roster[npc]]);
    const session: StageSession = {
      schema_version: "agent_stage_session.v1",
      session_id: "staff",
      user_uuid: "test",
      turn_index: 0,
      participants: [
        { actor: { actor_id: "player", actor_type: "umamusume", display_name: roster[player]! } },
        { actor: { actor_id: actor, actor_type: "umamusume", display_name: roster[npc]! } },
      ],
    };
    const meta = {
      client_turn_id: "staff-1",
      world_revision: 1,
      invites: true,
      planner: true,
      company: true,
    };
    const question = "我们去旁边看看吧。";
    const turn = turnRequest(g, session, npc, question, meta);
    expect(turn.live_stage.invitation_options).toEqual([]);
    expect(turn.events[0]?.content).toContain("理事长秘书");
    expect(turn.events[0]?.content).toContain("学园理事长");
    expect(turn.events[0]?.content).not.toContain("双方已合练");
    expect(turn.allowed_actions).not.toContain("actor.follow");
    const python = process.env.TRACEN_AGENT_PYTHON;
    const tag = turn.live_stage.anchors.find((a) => a.tags.includes(anchor))!;
    const reply = python
      ? JSON.parse(
          execFileSync(python, ["-B", "tools/check_stage_contract.py"], {
            input: JSON.stringify({ create, turn, anchor, line }),
            encoding: "utf8",
          }),
        )
      : {
          session,
          result: {
            schema_version: "agent_stage_turn.v1",
            session_id: session.session_id,
            turn_index: 1,
            client_turn_id: meta.client_turn_id,
            world_revision: meta.world_revision,
            stage_actions: [
              { type: "actor.move_to", actor_id: npc, anchor_id: tag.id, action_id: "move" },
              { type: "dialogue.say", actor_id: npc, text: line },
            ],
          },
        };
    const bound = turnRequest(g, reply.session, npc, question, meta);
    expect(previewTurn(g, bound, 1, reply.result, 4, meta.world_revision)).toMatchObject([
      { type: "actor.move_to", anchor: tag.id },
      { type: "dialogue.say", text: line },
    ]);
  },
);
