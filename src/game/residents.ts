import campus from "./campus-life.json";
import { isPastime, type Pastime } from "./pastimes";
import students from "./students.json";
import { isStaff, staffRoles } from "./roles";
import { addressOf, roomNames } from "./dorms";
import { bedside, point, names, type Place } from "./world";

export { residents } from "./roles";
export function homeOf(id: string) {
  if (id === "trainer") return { place: "office" as const, pos: point(16, 26), label: "训练员办公室" };
  if (isStaff(id))
    return {
      place: "office" as const,
      pos: point(id === "akikawa-yayoi" ? 23 : 31, 20),
      label: staffRoles[id] + " · 办公室值班席",
    };
  const { place, side } = addressOf(id);
  return { place, pos: bedside(side), label: roomNames[place] + " · " + (side === 0 ? "左床" : "右床") };
}

// Morning destination, practice, evening destination and preferred free activity.
type Student = keyof typeof students;
export const interests = {} as Record<Student, [Place, Place, Place]>;
const likes = {} as Record<Student, Pastime>;
for (const id of Object.keys(students) as Student[]) {
  const [morning, practice, evening, hobby] = campus.routines[id];
  const valid = (place: string | undefined): place is Place => !!place && Object.hasOwn(names, place);
  if (!valid(morning) || !valid(practice) || !valid(evening) || !isPastime(hobby))
    throw Error("Invalid routine for " + id);
  interests[id] = [morning, practice, evening];
  likes[id] = hobby;
}
export const favorite = (id: string) => likes[id as Student];
