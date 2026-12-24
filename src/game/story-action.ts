import { chapterIndex, isChoice, milestones, storyNotes, type Choice } from "./bonds";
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
  const playing = id !== a.player && !g.lap && !g.coaching && !g.observing;
  const reselect = index >= 2 && !a.stories?.[id]?.event;
  const ready = playing && (reselect || (goal !== undefined && heart >= goal && here));
  return { index, goal, heart, nearby, here, ready, reselect };
}

// Resolve against the live world, not a button's cached eligibility. The
// expected chapter also makes double clicks and stale callbacks harmless.
export function advanceStory(g: Campus, id: string, expected: number, choice?: Choice) {
  if (!isStudent(id) || g.page !== "stories") return false;
  const { index, ready, reselect } = storyStep(g, id);
  if (!ready || index !== expected) return false;
  if (index === 1 || reselect ? !isChoice(choice) : choice !== undefined) return false;
  const a = g.a;
  const album = (a.stories ??= {});
  const record = (album[id] ??= { days: [] });
  if (choice !== undefined) {
    record.choice = choice;
    record.event = "newYear";
    if (reselect) {
      g.save();
      return true;
    }
  }
  record.days.push(a.day);
  const story = stories[id];
  // Visiting a site on your own doesn't put the other student there.
  const note = [story.title, storyNotes[index]!];
  if (index === 1 || index === 2) note.push(story.newYear.routes[record.choice!]!.zh);
  rememberMoment(a, "story", index === 1 ? undefined : id, note.join(" · "));
  g.save();
  g.onSound(index === 3 ? "reward" : "click");
  return true;
}
