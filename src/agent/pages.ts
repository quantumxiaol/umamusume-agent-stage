// The official Pages site talks directly to this one Space. Personal Vite
// instances keep their existing same-origin gateway, even in preview mode.
export const pagesRoot = "https://quantumxiaol.github.io/umamusume-agent-stage/";
export const spaceStage = "https://quantumxiaol-umamusume-agent.hf.space/stage/";
export const accessMeta = "tracen-public-access";

export type Connection = "gateway" | { publicCode: string } | null;

export function connection(url: URL, code?: string): Connection {
  if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return "gateway";
  const publicCode = code?.trim();
  if (url.href.startsWith(pagesRoot) && publicCode) return { publicCode };
  return null;
}
