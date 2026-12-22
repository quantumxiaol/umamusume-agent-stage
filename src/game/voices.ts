// Spring home lines 90006 and 91012. The Japanese text and source IDs
// stay in the on-demand album, keeping this lookup small during play.
import spring from "./text/spring.json";
import type { StudentId } from "./roles";

export const voices: Record<StudentId, { voiceId: number; zh: string; trainerOnly?: boolean }[]> = spring;

export function springLine(id: StudentId, day: number, minute: number, trainer: boolean) {
  const lines = voices[id];
  const slot = (day - 1 + Number(minute >= 14 * 60)) % 2;
  const line = lines[slot]!;
  // The original home screen addresses a trainer. Avoid calling another
  // student or a member of staff "trainer" when we have a neutral alternative.
  return !trainer && line.trainerOnly ? lines[1 - slot]!.zh : line.zh;
}
