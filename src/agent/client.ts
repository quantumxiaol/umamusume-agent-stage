export class StageError extends Error {
  constructor(readonly status: number, message: string, readonly delay = 0) {
    super(message);
  }
}

export type Endpoint = "capabilities" | "sessions" | "sessions/recover" | "turn";
export type Transport = (route: Endpoint, signal: AbortSignal, data?: unknown) => Promise<unknown>;

const errors: Record<number, string> = {
  401: "服务密钥未通过验证，请检查本机配置。",
  403: "当前地址不能使用交谈服务，请从本机打开游戏。",
  404: "没有找到这位同学或会话。",
  409: "场景已经改变，请重新发起交谈。",
  413: "这段话太长了，请分成几句。",
  422: "服务没有接受这次交谈，请换个说法。",
  429: "交谈过于频繁，稍后再试。",
  502: "暂时联系不到对话服务。",
  503: "对话服务未就绪，仍可使用日常互动。",
  504: "等待回复超时，可以重试或返回。",
};

// One anonymous identity per page, never persisted in the game save.
export function browserTransport(): Transport {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return async (route, signal, data) => {
    const timeout = AbortSignal.timeout(route === "turn" ? 60_000 : 20_000);
    try {
      const response = await fetch("/api/stage/" + route, {
        headers: { "X-User-Token": token, "Content-Type": "application/json" },
        ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
        signal: AbortSignal.any([signal, timeout]),
        credentials: "omit",
        mode: "same-origin",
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
