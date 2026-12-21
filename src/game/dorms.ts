import campus from "./campus-life.json";
import students from "./students.json";

type Student = keyof typeof students;
type Occupants = readonly [Student] | readonly [Student, Student];
export type House = "ritto" | "miho";
export type Hall = keyof typeof halls;

// Room numbers are game assignments. Share a room only when the two residents
// are paired in the project's character cards. Other beds stay available.
export type Room = keyof typeof campus.rooms;
function occupantsOf(room: Room): Occupants {
  const ids = campus.rooms[room];
  if (ids.length < 1 || ids.length > 2 || !ids.every((id) => Object.hasOwn(students, id)))
    throw Error("Invalid room " + room);
  const [first, second] = ids as Student[];
  return second ? [first!, second] : [first!];
}
export const rooms = Object.fromEntries(
  (Object.keys(campus.rooms) as Room[]).map((room) => [room, occupantsOf(room)]),
) as Record<Room, Occupants>;

export const halls = {
  ritto_1f: "栗东寮一楼",
  ritto_2f: "栗东寮二楼",
  ritto_3f: "栗东寮三楼",
  ritto_4f: "栗东寮四楼",
  ritto_5f: "栗东寮五楼",
  ritto_6f: "栗东寮六楼",
  miho_1f: "美浦寮一楼",
  miho_2f: "美浦寮二楼",
  miho_3f: "美浦寮三楼",
  miho_4f: "美浦寮四楼",
};
export const roomIds = Object.keys(rooms) as Room[];
export const hallIds = Object.keys(halls) as Hall[];
export const isRoom = (id: string): id is Room => Object.hasOwn(rooms, id);
export const isHall = (id: string): id is Hall => Object.hasOwn(halls, id);
export const houseOf = (id: Room | Hall): House => (id.startsWith("ritto_") ? "ritto" : "miho");
export const houseName = (id: Room | Hall) => (houseOf(id) === "ritto" ? "栗东寮" : "美浦寮");
export const roomNumber = (id: Room) => id.slice(-3);
export function hallOf(id: Room): Hall {
  const hall = houseOf(id) + "_" + roomNumber(id)[0] + "f";
  if (!isHall(hall)) throw Error("Missing floor for " + id);
  return hall;
}
export function stairFrom(id: Hall, step: 1 | -1) {
  const target = houseOf(id) + "_" + (Number(id.at(-2)) + step) + "f";
  return isHall(target) ? target : undefined;
}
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
if (addresses.size !== Object.keys(students).length) throw Error("Missing student bed");
export function addressOf(id: string) {
  const address = addresses.get(id);
  if (!address) throw Error("Missing room for " + id);
  return address;
}
export function roommateOf(id: string) {
  if (!addresses.has(id)) return;
  const { place } = addressOf(id);
  return rooms[place].find((other) => other !== id);
}
