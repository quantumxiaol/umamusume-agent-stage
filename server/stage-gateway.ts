// The local game and its gateway share a single origin. Never send the service key
// to Vite's client, the static build, a caller-supplied destination or a redirect.
import type { IncomingMessage, ServerResponse } from "node:http";
import { isIP } from "node:net";

const routes = new Set(["GET /capabilities", "POST /sessions", "POST /sessions/recover", "POST /letter", "POST /turn"]);
const prefix = "/api/stage";
const loopback = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
const limit = 96 * 1024;
const responseLimit = 512 * 1024;

async function readResponse(response: Response) {
  const stream = response.body;
  if (!stream || !response.headers.get("content-type")?.includes("application/json") ||
    Number(response.headers.get("content-length")) > responseLimit) {
    await stream?.cancel();
    throw Error("Unexpected Stage response");
  }
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > responseLimit) {
        await reader.cancel();
        throw Error("Oversize Stage response");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

export function stageGateway(env: Record<string, string | undefined>, upstream = fetch) {
  const base = env.UMAMUSUME_AGENT_URL?.trim();
  const key = env.UMAMUSUME_AGENT_API_ACCESS_KEY?.trim();
  const target = base ? new URL(base) : null;
  if (target && (target.username || target.password || target.search || target.hash ||
    (target.protocol !== "https:" && !(loopback(target.hostname) && target.protocol === "http:"))))
    throw Error("Agent 地址需为 HTTPS 或本机 HTTP");
  const active = new Map<string, number>();
  const recent: number[] = [];

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith(prefix + "/")) return next();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status: number, data: unknown = {}) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };
    const path = req.url.slice(prefix.length);
    if (!routes.has(req.method + " " + path)) return send(404);
    const host = req.headers.host ?? "";
    const remote = req.socket.remoteAddress ?? "";
    if (
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
      !isIP(remote) || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote) ||
      (req.headers.origin !== undefined && req.headers.origin !== "http://" + host) ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
    ) return send(403);
    const token = req.headers["x-user-token"];
    if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return send(401);
    if (!target) return send(503, { code: "not_configured" });

    const now = Date.now();
    while (recent.length && recent[0]! <= now - 60_000) recent.shift();
    if (recent.length >= 40 || active.size >= 6 || (active.get(token) ?? 0) >= 2) {
      res.setHeader("Retry-After", String(recent.length >= 40
        ? Math.max(1, Math.ceil((recent[0]! + 60_000 - now) / 1000)) : 2));
      return send(429);
    }
    recent.push(now);
    active.set(token, (active.get(token) ?? 0) + 1);
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    const timeout = setTimeout(() => abort.abort(), 55_000);
    try {
      const headers: Record<string, string> = { "X-User-Token": token, Accept: "application/json" };
      if (key) headers["X-API-Key"] = key;
      let body: string | undefined;
      if (req.method === "POST") {
        if (req.headers.origin !== "http://" + host) return send(403);
        if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415);
        const rejectLarge = () => {
          res.setHeader("Connection", "close");
          res.once("finish", () => req.destroy());
          return send(413);
        };
        if (Number(req.headers["content-length"]) > limit) return rejectLarge();
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > limit) return rejectLarge();
          chunks.push(chunk);
        }
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString());
          if (!data || typeof data !== "object" || Array.isArray(data)) return send(400);
          body = JSON.stringify(data);
        } catch {
          return send(400);
        }
        headers["Content-Type"] = "application/json";
      }
      const response = await upstream(target.href.replace(/\/$/, "") + "/stage" + path, {
        method: req.method!, headers, redirect: "error", signal: abort.signal,
        ...(body ? { body } : {}),
      });
      if (!response.ok) {
        const delay = response.headers.get("Retry-After");
        if (delay && /^\d{1,6}$/.test(delay)) res.setHeader("Retry-After", delay);
        await response.body?.cancel();
        return send(response.status);
      }
      const result = await readResponse(response);
      send(200, result);
    } catch {
      if (!res.destroyed) send(abort.signal.aborted ? 504 : 502);
    } finally {
      clearTimeout(timeout);
      const count = active.get(token)! - 1;
      if (count) active.set(token, count);
      else active.delete(token);
    }
  };
}
