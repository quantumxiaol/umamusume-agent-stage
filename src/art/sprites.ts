import type { Kind } from "../game/world";

// The first two dimensions are the game's pixel footprint. The optional
// rectangle selects the original artwork before it is scaled for the game.
type Cut = [sheet: string, width: number, height: number, ...rect: [] | [number, number, number, number]];
export const cuts = {
  bedLeft: ["residence", 94, 143, 114, 40, 268, 445],
  bedRight: ["residence", 94, 143, 1154, 40, 268, 445],
  bayWindow: ["residence", 148, 125, 541, 75, 454, 390],
  nightstands: ["residence", 175, 98, 515, 610, 506, 350],
  deskLeft: ["residence", 112, 122, 67, 539, 385, 459],
  deskRight: ["residence", 112, 122, 1084, 548, 399, 452],
  bed: ["furniture", 95, 114, 56, 10, 342, 409],
  wardrobe: ["furniture", 82, 112, 472, 0, 303, 413],
  desk: ["furniture", 98, 86, 841, 18, 393, 391],
  chalkboard: ["furniture", 168, 113, 3, 451, 439, 347],
  pupil: ["furniture", 52, 54, 476, 455, 305, 369],
  window: ["furniture", 102, 111, 844, 418, 403, 409],
  counter: ["furniture", 146, 106, 0, 871, 430, 378],
  oven: ["furniture", 126, 134, 431, 834, 380, 411],
  station: ["station", 748, 283, 6, 6, 750, 304],
  bus: ["station", 280, 100, 843, 52, 671, 248],
  slides: ["park", 241, 152, 116, 317, 561, 352],
  gazebo: ["park", 245, 152, 874, 317, 584, 353],
  bridge: ["bridge", 607, 200, 5, 725, 794, 277],
  tree: ["trees", 162, 154, 0, 0, 615, 568],
  cherry: ["trees", 187, 164, 619, 0, 635, 572],
  linden: ["trees", 116, 174, 66, 576, 448, 645],
  oak: ["trees", 186, 158, 515, 580, 739, 636],
  bench: ["props", 65, 41, 32, 79, 374, 301],
  lamp: ["props", 26, 95, 565, 0, 124, 410],
  sign: ["props", 39, 55, 925, 40, 244, 362],
  roses: ["props", 74, 33, 10, 504, 392, 234],
  hedge: ["props", 76, 36, 430, 521, 392, 220],
  plant: ["props", 34, 47, 920, 425, 250, 385],
  board: ["props", 76, 77, 15, 845, 380, 380],
  vendor: ["props", 44, 66, 494, 848, 264, 380],
  table: ["props", 82, 56, 836, 875, 417, 338],
  fountain: ["fountain", 204, 174],
  hall: ["hall", 960, 373, 52, 0, 1878, 793],
  bakery: ["shops", 317, 240, 14, 4, 486, 495],
  florist: ["shops", 317, 226, 540, 47, 455, 453],
  cafe: ["shops", 317, 231, 1056, 37, 453, 464],
  dormRed: ["dorms", 413, 274, 4, 550, 504, 456],
  dormBlue: ["dorms", 413, 274, 516, 550, 504, 456],
  stage: ["stage", 232, 148, 1030, 581, 504, 420],
  glass: ["lobby", 1056, 260],
  arch: ["arcade", 490, 139, 84, 0, 2004, 724],
  gate: ["details", 48, 116, 164, 11, 190, 490],
  wall: ["details", 96, 52, 560, 205, 394, 269],
  stairs: ["details", 142, 138, 1024, 10, 490, 490],
  sofa: ["details", 82, 52, 17, 590, 480, 380],
  shelf: ["details", 95, 97, 1016, 548, 498, 424],
  jukebox: ["details", 51, 76, 593, 528, 307, 453],
  stand: ["stand", 696, 147, 24, 44, 2125, 647],
} as const satisfies Partial<Record<Kind, Cut>>;

export type Sprite = keyof typeof cuts;
export type Sheet = (typeof cuts)[Sprite][0];
export type Cell = [width: number, height: number, ...rect: [] | [number, number, number, number]];
export type Atlas = { url: string; cells: Partial<Record<Sprite, Cell>> };
export type Assets = {
  scenery: Record<Sheet, Atlas>;
  actors: Record<string, string>;
  icons: string;
  bento: string;
};
