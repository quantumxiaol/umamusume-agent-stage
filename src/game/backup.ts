import { saveString } from "./archive";
import { fresh, personal, restore, type Progress } from "./life";
import { landing } from "./navigation";
import { makeLife } from "./pastimes";
import { places, world, type Point } from "./world";
import { migrateTrainer } from "./trainer";
import { roster } from "./roles";

export const maxBackupBytes = 2 * 1024 * 1024;
const format = "tracen-campus";
const version = 3;

export function exportBackup(a: Progress) {
  // Paths and animation phases are transient. Preserve each companion's feet
  // and deadline, as on a normal page reload.
  const companions = a.companions.map((c) => ({ ...c, moving: false }));
  const campus = JSON.parse(saveString({ ...a, companions }));
  return JSON.stringify({ format, version, campus });
}

// Local autosaves recover individual damaged profiles and diary rows. A manual
// replacement must be lossless: reject the file if recovery changed any data.
function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (!x || !y || typeof x !== "object" || typeof y !== "object" || Array.isArray(x) !== Array.isArray(y))
    return false;
  const entries = Object.entries(x);
  return (
    entries.length === Object.keys(y).length &&
    entries.every(([k, v]) => Object.hasOwn(y, k) && same(v, (y as Record<string, unknown>)[k]))
  );
}

function checkKeys(value: unknown, depth = 0) {
  if (depth > 20 || (typeof value === "number" && Math.abs(value) > Number.MAX_SAFE_INTEGER))
    throw Error("Invalid backup value");
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor") throw Error("Invalid key");
    checkKeys(child, depth + 1);
  }
}

// Only documented defaults may be added before the lossless round trip.
function migrateV1(a: Progress) {
  if (!a.town.life?.needs || !Object.keys(a.town.life.needs).length) throw Error("Missing life");
  a.town.life.needs = { ...makeLife(a.day).needs, ...a.town.life.needs };
  for (const slot of [a, ...Object.values(a.lives)]) {
    if (!Object.hasOwn(slot, "tokyoBest")) slot.tokyoBest = 0;
    if (!Object.hasOwn(slot.bag, "bento")) slot.bag.bento = 0;
  }
}

function migrateDoors(a: Progress) {
  for (const slot of [a, ...Object.values(a.lives)]) {
    if (!places.includes(slot.place)) throw Error("Unknown place");
    const moveOffDoor = (p: Point) => {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw Error("Invalid position");
      const { x, y } = landing(world[slot.place], p);
      Object.assign(p, { x, y });
    };
    moveOffDoor(slot.pos);
    if (slot === a) a.companions.forEach(moveOffDoor);
  }
}

export function readBackup(text: string): Progress {
  if (text.length > maxBackupBytes || new TextEncoder().encode(text).byteLength > maxBackupBytes)
    throw Error("Backup too large");
  const file = JSON.parse(text);
  if (file?.format !== format || ![1, 2, version].includes(file.version) || !file.campus) throw Error("Unknown backup");
  const data = file.campus;
  checkKeys(data);
  const fields = personal(fresh());
  const optional = new Set(["unplayed", "stories", "trainerProfile", "notebook", "mailV1"]);
  const validProfile = (slot: unknown) =>
    !!slot && typeof slot === "object" && !Array.isArray(slot) &&
    Object.keys(slot).every((key) => optional.has(key) || Object.hasOwn(fields, key));
  const { lives, town, companions, day, minute, muted, ...active } = data;
  if (
    !validProfile(active) || active.unplayed !== undefined ||
    typeof active.player !== "string" || !Object.hasOwn(roster, active.player) ||
    !lives || !Object.values(lives).every(validProfile) ||
    !town?.archiveV1 || !Array.isArray(companions) || !Number.isSafeInteger(day) ||
    typeof minute !== "number" || typeof muted !== "boolean"
  ) throw Error("Invalid campus");
  if (file.version === 1) migrateV1(data);
  if (file.version < 3) {
    const a = data as Progress;
    migrateTrainer(a);
    if (a.lives.trainer) migrateTrainer(a.lives.trainer);
  }
  migrateDoors(data);
  const result = restore(JSON.stringify(data));
  if (!same(data, JSON.parse(saveString(result)))) throw Error("Incomplete backup");
  return result;
}
