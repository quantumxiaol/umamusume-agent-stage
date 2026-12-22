import { chapterIndex, milestones, type Choice } from "./bonds";
import { rememberMoment } from "./community";
import { isStudent, type StudentId } from "./roles";
import type { Campus } from "./simulation";
import { stories } from "./stories";
import { dist } from "./world";

export function storyStep(g: Campus, id: StudentId) {
  const a = g.a;
  const index = chapterIndex(a, id);
  const goal = milestones[index];
  const heart = a.hearts[id] ?? 0;
  const nearby = g.walkers.some((w) => w.id === id && dist(a.pos, w) <= 2.3);
  const here = index === 1 ? a.place === stories[id].place : nearby;
  const ready = goal !== undefined && heart >= goal && here && id !== a.player &&
    !g.lap && !g.coaching && !g.observing;
  return { index, goal, heart, nearby, here, ready };
}

// Resolve against the live world, not a button's cached eligibility. The
// expected chapter also makes double clicks and stale callbacks harmless.
export function advanceStory(g: Campus, id: string, expected: number, choice?: Choice) {
  if (!isStudent(id) || g.page !== "stories") return false;
  const { index, ready } = storyStep(g, id);
  if (!ready || index !== expected) return false;
  if (index === 1 ? choice !== 0 && choice !== 1 : choice !== undefined) return false;
  const a = g.a;
  const album = (a.stories ??= {});
  const record = (album[id] ??= { days: [] });
  if (choice !== undefined) record.choice = choice;
  record.days.push(a.day);
  const story = stories[id];
  // Visiting a site on your own doesn't put the other student there.
  const note = choice !== undefined ? story.options[choice] :
    index === 0 ? "记下心愿" : index === 2 ? "分享见闻" : story.gift;
  rememberMoment(a, "story", index === 1 ? undefined : id, story.title + " · " + note);
  g.save();
  g.onSound(index === 3 ? "reward" : "click");
  return true;
}
