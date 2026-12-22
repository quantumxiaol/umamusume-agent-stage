import album from "./text/album.json";
import type { StudentId } from "./roles";
import type { Region } from "./world";

export interface Quote {
  block: number;
  ja: string;
  zh: string;
  speaker?: string;
}

type Excerpt = Quote & { storyId: number };

export interface Chapter {
  title: string;
  original: string;
  place: Region;
  personal: Excerpt;
  newYear: Excerpt & {
    fork: number;
    routes: { next: number; ja: string; zh: string; reply: Quote }[];
  };
  valentine: Excerpt;
  onsen: Excerpt;
  home: { voiceId: number; text: string }[];
}

// TypeScript widens JSON strings to string. Test every destination against
// the actual world, independently of the source transcript audit.
const data: Record<StudentId, Omit<Chapter, "place"> & { place: string }> = album;
export const stories = data as Record<StudentId, Chapter>;
