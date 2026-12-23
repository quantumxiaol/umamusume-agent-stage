import { sharedHistory } from "../game/community";
import type { Letter } from "../game/letters";
import { items, roster } from "../game/life";
import type { Campus } from "../game/simulation";
import { displayName } from "../game/trainer";
import { StageError, type Transport } from "./client";

// Probe only on opening a mailbox with an eligible envelope. This GET
// sends no letter, never creates a session and never requests generation.
export async function supportsLetters(api: Transport) {
  try {
    const caps = await api("capabilities", AbortSignal.timeout(8_000));
    return !!caps && typeof caps === "object" && "letter_reply" in caps && caps.letter_reply === 1;
  } catch {
    return false;
  }
}

type Result = { ok: true } | { ok: false; reason: string };
const invalid: Result = { ok: false, reason: "没有收到有效的回信。" };

// Only called by the explicit unopened-letter button. No retries or session
// recovery. Keep the offline reply intact until we have a usable text result.
const pending = new WeakMap<Letter, Promise<Result>>();
export const pendingLetter = (l: Letter) => pending.get(l);

export function requestLetter(g: Campus, l: Letter, api: Transport): Promise<Result> {
  if (!g.a.mail?.box.includes(l) || !l.body || l.ai || l.read) return Promise.resolve(invalid);
  const running = pending.get(l);
  if (running) return running;
  const task = generate(g, l, api).finally(() => pending.delete(l));
  pending.set(l, task);
  return task;
}

async function generate(g: Campus, l: Letter, api: Transport): Promise<Result> {
  const a = g.a, name = displayName(a);
  const timeout = AbortSignal.timeout(45_000);
  try {
    const data = await api("letter", timeout, {
      recipient: roster[l.peer],
      sender: a.player === "trainer" && name !== roster.trainer ? "训练员 · " + name : name,
      topic: l.topic, body: l.body, gift: l.gift ? items[l.gift].name : "",
      memory: [...sharedHistory(a, l.peer)].slice(0, 360).join(""),
    });
    // Switching identities keeps the same envelope. Reset/import replaces it,
    // even when the new mailbox has a letter with the same date and sender.
    const owner = g.a.player === a.player ? g.a : g.a.lives[a.player];
    if (!owner?.mail?.box.includes(l) || l.read || l.ai ||
        !data || typeof data !== "object" || !("text" in data) || typeof data.text !== "string") return invalid;
    const text = data.text.trim();
    if (!text || [...text].length > 240) return invalid;
    l.text = text;
    l.ai = true;
    return { ok: true };
  } catch (error) {
    if (error instanceof StageError && error.status === 429)
      return { ok: false, reason: "请求过于频繁，请在 " + (error.delay || 5) + " 秒后重试。" };
    if (timeout.aborted || (error instanceof StageError && error.status === 504))
      return { ok: false, reason: "等待回信超时。" };
    return { ok: false, reason: error instanceof StageError ? error.message : "暂时联系不到回信服务。" };
  }
}
