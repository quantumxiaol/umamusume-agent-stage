import { sharedHistory } from "../game/community";
import type { Letter } from "../game/letters";
import { items, roster, type Progress } from "../game/life";
import { profile } from "../game/trainer";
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
const pending = new WeakSet<Letter>();
export async function requestLetter(a: Progress, l: Letter, api: Transport, active: () => boolean): Promise<Result> {
  if (!a.mail?.box.includes(l) || !l.body || l.ai || l.read || !active()) return invalid;
  if (pending.has(l)) return { ok: false, reason: "上次请求还在进行中。" };
  pending.add(l);
  const timeout = AbortSignal.timeout(45_000);
  try {
    const data = await api("letter", timeout, {
      recipient: roster[l.peer],
      sender: a.player === "trainer" ? "训练员 · " + profile(a).name : roster[a.player],
      topic: l.topic, body: l.body, gift: l.gift ? items[l.gift].name : "",
      memory: [...sharedHistory(a, l.peer)].slice(0, 360).join(""),
    });
    if (!active() || !a.mail.box.includes(l) || l.read ||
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
  } finally {
    pending.delete(l);
  }
}
