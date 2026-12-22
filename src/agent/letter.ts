import { sharedHistory } from "../game/community";
import type { Letter } from "../game/letters";
import { items, roster, type Progress } from "../game/life";
import { profile } from "../game/trainer";
import type { Transport } from "./client";

// Only called by the explicit unopened-letter button. No retries or session
// recovery. Keep the offline reply intact until we have a usable text result.
const pending = new WeakSet<Letter>();
export async function requestLetter(a: Progress, l: Letter, api: Transport, active: () => boolean) {
  if (!a.mail?.box.includes(l) || !l.body || l.ai || l.read || pending.has(l) || !active()) return false;
  pending.add(l);
  try {
    const data = await api("letter", AbortSignal.timeout(45_000), {
      recipient: roster[l.peer],
      sender: a.player === "trainer" ? "训练员 · " + profile(a).name : roster[a.player],
      topic: l.topic, body: l.body, gift: l.gift ? items[l.gift].name : "",
      memory: [...sharedHistory(a, l.peer)].slice(0, 360).join(""),
    });
    if (!active() || !a.mail.box.includes(l) || l.read ||
        !data || typeof data !== "object" || !("text" in data) || typeof data.text !== "string") return false;
    const text = data.text.trim();
    if (!text || [...text].length > 240) return false;
    l.text = text;
    l.ai = true;
    return true;
  } catch {
    return false;
  } finally {
    pending.delete(l);
  }
}
