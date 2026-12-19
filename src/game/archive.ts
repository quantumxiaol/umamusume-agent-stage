import type { Progress } from "./life";
import type { Town } from "./community";

// Store repeated IDs once per save. The dictionary travels with the data so
// adding or reordering students doesn't change the meaning of old memories.
export function saveString(a: Progress) {
  const { books, news, ...town } = a.town;
  const words: string[] = [];
  const index = new Map<string, number>();
  function code(value?: string) {
    if (value === undefined) return -1;
    if (!index.has(value)) index.set(value, words.push(value) - 1);
    return index.get(value)!;
  }
  const diaries = Object.entries(books).map<DiaryRow>(([id, b]) => [
    code(id),
    b.practiceDays,
    Object.entries(b.ties).map(([other, t]) => [code(other), t.count, t.last, t.affinity, code(t.kind)]),
    b.events.map((e) => {
      const row: Row = [
        e.day,
        e.minute,
        code(e.place),
        code(e.kind),
        code(e.other),
        e.variant ?? -1,
        code(e.pastime),
      ];
      if (e.note !== undefined) row[7] = e.note;
      return row;
    }),
  ]);
  const meetings = news.map<Row>((m) => [
    m.day,
    m.minute,
    code(m.place),
    code(m.pair[0]),
    code(m.pair[1]),
    m.variant,
    code(m.pastime),
  ]);
  return JSON.stringify({ ...a, town: { ...town, archiveV1: { words, diaries, meetings } } });
}

type Row = [number, number, number, number, number, number, number, string?];
type TieRow = [number, number, number, number, number];
type DiaryRow = [number, number, TieRow[], Row[]];
type Archive = { words: string[]; diaries: DiaryRow[]; meetings: Row[] };

// A malformed tuple only invalidates its own diary or public meeting.
function unpack<T, U>(rows: T[], expand: (row: T) => U): U[] {
  const result: U[] = [];
  if (!Array.isArray(rows)) return result;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    try {
      result.push(expand(row));
    } catch {
      // A nested tie or event is malformed. Retain the other rows.
    }
  }
  return result;
}

// The existing readTown validator still checks every expanded record.
export function expandTown(town?: Town & { archiveV1?: Archive }) {
  if (!town?.archiveV1) return town;
  const { archiveV1, ...rest } = town;
  const { words, diaries, meetings } = archiveV1;
  if (!Array.isArray(words) || !words.every((w) => typeof w === "string")) return rest;
  const books = Object.fromEntries(
    unpack(diaries, ([id, practiceDays, relations, entries]) => [
      words[id],
      {
        practiceDays,
        ties: Object.fromEntries(
          relations.map(([peer, count, last, affinity, kind]) => [
            words[peer],
            { count, last, affinity, kind: words[kind] },
          ]),
        ),
        events: entries.map(([day, minute, place, kind, other, variant, pastime, note]) => ({
          day,
          minute,
          place: words[place],
          kind: words[kind],
          ...(other >= 0 ? { other: words[other] } : {}),
          ...(variant >= 0 ? { variant } : {}),
          ...(pastime >= 0 ? { pastime: words[pastime] } : {}),
          ...(note !== undefined ? { note } : {}),
        })),
      },
    ]),
  );
  const news = unpack(meetings, ([day, minute, place, x, y, variant, pastime]) => ({
    day,
    minute,
    place: words[place],
    pair: [words[x], words[y]],
    variant,
    ...(pastime >= 0 ? { pastime: words[pastime] } : {}),
  }));
  return { ...rest, books, news } as Town;
}
