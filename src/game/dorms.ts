import students from "./students.json";

type Student = keyof typeof students;
type Occupants = readonly [Student, Student?];
export type House = "ritto" | "miho";
export type Hall = `${House}_${1 | 2}f`;

// Room numbers are game assignments. Share a room only when the two residents
// are paired in the project's character cards. Other beds stay available.
export const rooms = {
  ritto_101: ["special-week", "silence-suzuka"],
  ritto_102: ["tokai-teio", "mayano-top-gun"],
  ritto_103: ["kitasan-black", "satono-diamond"],
  ritto_104: ["admire-vega", "curren-chan"],
  ritto_105: ["neo-universe", "still-in-love"],
  ritto_106: ["cheval-grand", "win-variation"],
  ritto_107: ["mejiro-mcqueen"],
  ritto_201: ["daiwa-scarlet"],
  ritto_202: ["mihono-bourbon"],
  ritto_203: ["nice-nature"],
  ritto_204: ["aston-machan"],
  ritto_205: ["smart-falcon"],
  ritto_206: ["gentildonna"],
  ritto_207: ["vivlos"],
  miho_101: ["rice-shower"],
  miho_102: ["grass-wonder"],
  miho_103: ["manhattan-cafe"],
  miho_104: ["almond-eye"],
  miho_105: ["chrono-genesis"],
  miho_201: ["curren-bouquetdor"],
  miho_202: ["loves-only-you"],
  miho_203: ["verxina"],
  miho_204: ["victoire-pisa"],
} as const satisfies Record<`${House}_${number}`, Occupants>;

export type Room = keyof typeof rooms;
export const halls: Record<Hall, string> = {
  ritto_1f: "栗东寮一楼",
  ritto_2f: "栗东寮二楼",
  miho_1f: "美浦寮一楼",
  miho_2f: "美浦寮二楼",
};
export const roomIds = Object.keys(rooms) as Room[];
export const hallIds = Object.keys(halls) as Hall[];
export const isRoom = (id: string): id is Room => Object.hasOwn(rooms, id);
export const isHall = (id: string): id is Hall => Object.hasOwn(halls, id);
export const houseOf = (id: Room | Hall): House => (id.startsWith("ritto_") ? "ritto" : "miho");
export const houseName = (id: Room | Hall) => (houseOf(id) === "ritto" ? "栗东寮" : "美浦寮");
export const roomNumber = (id: Room) => id.slice(-3);
export const hallOf = (id: Room): Hall => `${houseOf(id)}_${roomNumber(id).startsWith("1") ? 1 : 2}f`;
export const roomsOn = (hall: Hall) => roomIds.filter((id) => hallOf(id) === hall);
export const occupants = (id: Room): Occupants => rooms[id];
export const nameplate = (id: Room) => rooms[id].map((who) => students[who]).join(" · ");
export const roomNames = Object.fromEntries(
  roomIds.map((id) => [id, houseName(id) + " " + roomNumber(id) + " 室"]),
) as Record<Room, string>;

const addresses = new Map<string, { place: Room; side: number }>();
for (const place of roomIds) {
  rooms[place].forEach((id, side) => {
    if (addresses.has(id)) throw Error("Duplicate room assignment for " + id);
    addresses.set(id, { place, side });
  });
}
export function addressOf(id: string) {
  const address = addresses.get(id);
  if (!address) throw Error("Missing room for " + id);
  return address;
}
export function roommateOf(id: string) {
  if (id === "trainer") return;
  const { place } = addressOf(id);
  return rooms[place].find((other) => other !== id);
}
