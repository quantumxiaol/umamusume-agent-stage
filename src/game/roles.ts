import staff from "./staff.json";
import students from "./students.json";

export type StudentId = keyof typeof students;
export type StaffId = keyof typeof staff;
export const isStaff = (id: unknown): id is StaffId => typeof id === "string" && Object.hasOwn(staff, id);
export const isStudent = (id: unknown): id is StudentId =>
  typeof id === "string" && Object.hasOwn(students, id);

// Keep bed assignments, student training and leisure simulation scoped to students.
export const residents = Object.keys(students);
export const staffIds = Object.keys(staff) as StaffId[];
export const walkers = [...residents, ...staffIds];
export const roster: Record<string, string> = { ...students, ...staff, trainer: "训练员" };
export const looks = { trainer: "经典 T", "trainer-man": "男训练员", "trainer-woman": "女训练员" };
export type Look = keyof typeof looks;
export const isLook = (id: unknown): id is Look => typeof id === "string" && Object.hasOwn(looks, id);
export const directory = ["trainer", ...staffIds, ...residents];
export const staffRoles: Record<StaffId, string> = {
  "akikawa-yayoi": "学园理事长",
  "hayakawa-tazuna": "理事长秘书",
};

export function raceOutfit(id: string, place: string) {
  return isStudent(id) && (place === "training_ground" || place === "racecourse");
}

export function bundle(id: string, race = false, look = "trainer") {
  if (id === "trainer") return look;
  return isStudent(id) ? id + (race ? "-race-outfit" : "-uniform") : id;
}
export const bundles = residents.flatMap((id) => [bundle(id), bundle(id, true)]).concat(Object.keys(looks), staffIds);
