import students from "./students.json";
import { addressOf, roomNames } from "./dorms";
import { bedside, point, type Place } from "./world";

export const residents = Object.keys(students);
export function homeOf(id: string) {
  if (id === "trainer") return { place: "office" as const, pos: point(16, 26), label: "训练员办公室" };
  const { place, side } = addressOf(id);
  return { place, pos: bedside(side), label: roomNames[place] + " · " + (side === 0 ? "左床" : "右床") };
}

// Morning gathering, preferred practice, evening pastime.
export const interests = {
  "special-week": ["cafeteria", "training_ground", "bakery_shop"],
  "silence-suzuka": ["main_lobby", "training_ground", "dormitory"],
  "tokai-teio": ["classroom", "training_ground", "goddess_plaza"],
  "mejiro-mcqueen": ["main_lobby", "training_ground", "shopping_street"],
  "rice-shower": ["goddess_plaza", "library", "shrine"],
  "admire-vega": ["goddess_plaza", "training_ground", "riverbank"],
  "kitasan-black": ["academy_gate", "gym", "shrine"],
  "satono-diamond": ["academy_gate", "pool", "bakery_shop"],
  "almond-eye": ["library", "training_ground", "clubroom"],
  "aston-machan": ["goddess_plaza", "clubroom", "shopping_street"],
  "cheval-grand": ["classroom", "pool", "riverbank"],
  "chrono-genesis": ["library", "gym", "station"],
  "curren-bouquetdor": ["council", "pool", "shopping_street"],
  "curren-chan": ["main_lobby", "clubroom", "shopping_street"],
  "daiwa-scarlet": ["classroom", "gym", "library"],
  gentildonna: ["training_ground", "gym", "clubroom"],
  "grass-wonder": ["library", "training_ground", "shrine"],
  "loves-only-you": ["main_lobby", "pool", "goddess_plaza"],
  "manhattan-cafe": ["library", "library", "shopping_street"],
  "mayano-top-gun": ["cafeteria", "pool", "park"],
  "mihono-bourbon": ["training_ground", "gym", "riverbank"],
  "neo-universe": ["goddess_plaza", "library", "goddess_plaza"],
  "nice-nature": ["academy_gate", "training_ground", "park"],
  "smart-falcon": ["goddess_plaza", "clubroom", "station"],
  "still-in-love": ["dormitory", "library", "shrine"],
  verxina: ["council", "training_ground", "library"],
  "victoire-pisa": ["training_ground", "gym", "clubroom"],
  vivlos: ["cafeteria", "pool", "station"],
  "win-variation": ["dormitory", "training_ground", "riverbank"],
} satisfies Record<keyof typeof students, [Place, Place, Place]>;
