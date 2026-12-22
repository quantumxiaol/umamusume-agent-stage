import { spaceStage, type Connection } from "./pages";

export class StageError extends Error {
  constructor(readonly status: number, message: string, readonly delay = 0) {
    super(message);
  }
}

export type Endpoint = "capabilities" | "sessions" | "sessions/recover" | "letter" | "turn";
export type Transport = (route: Endpoint, signal: AbortSignal, data?: unknown) => Promise<unknown>;

const errors: Record<number, string> = {
  401: "交谈服务的访问码未通过验证，请稍后重试。",
  403: "当前地址不能使用交谈服务，仍可使用日常互动。",
  404: "没有找到这位角色或会话。",
  409: "场景已经改变，请重新发起交谈。",
  413: "这段话太长了，请分成几句。",
  422: "服务没有接受这次交谈，请换个说法。",
  429: "交谈过于频繁，稍后再试。",
  502: "暂时联系不到对话服务。",
  503: "对话服务未就绪，仍可使用日常互动。",
  504: "等待回复超时，可以重试或返回。",
};

// Preserve one Stage rate-limit identity across reloads and tabs. Never
// reuse the Roleplay owner's token or include this credential in a save.
function browserIdentity() {
  const key = "tracen.stage.owner.v1";
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  try {
    const previous = localStorage.getItem(key);
    if (previous && /^[0-9a-f]{64}$/.test(previous)) return previous;
    localStorage.setItem(key, token);
  } catch {
    // Storage may be unavailable in a private browsing context.
  }
  return token;
}

export function browserTransport(target: Connection): Transport {
  let token: string | undefined;
  return async (route, signal, data) => {
    if (!target) throw new StageError(503, errors[503]!);
    const local = target === "gateway";
    token ??= browserIdentity();
    const timeout = AbortSignal.timeout(route === "turn" || route === "letter" ? 60_000 : 20_000);
    try {
      const response = await fetch((local ? "/api/stage/" : spaceStage) + route, {
        headers: {
          "X-User-Token": token,
          "Content-Type": "application/json",
          ...(local ? {} : { "X-API-Key": target.publicCode }),
        },
        ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
        signal: AbortSignal.any([signal, timeout]),
        credentials: "omit",
        mode: local ? "same-origin" : "cors",
        redirect: "error",
      });
      if (!response.ok) {
        const delay = Number(response.headers.get("Retry-After"));
        throw new StageError(
          response.status,
          errors[response.status] ?? "对话暂时中断，请稍后再试。",
          response.status === 429 ? Math.max(1, delay || 5) : 0,
        );
      }
      return await response.json();
    } catch (e) {
      if (signal.aborted || e instanceof StageError) throw e;
      if (timeout.aborted) throw new StageError(504, errors[504]!);
      throw new StageError(502, errors[502]!);
    }
  };
}
