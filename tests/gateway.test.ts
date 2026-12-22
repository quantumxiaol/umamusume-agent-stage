import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { expect, it, vi } from "vitest";
import { stageGateway } from "../server/stage-gateway";

const token = "a1".repeat(32);
const host = "127.0.0.1:4173";
const url = "https://agent.example.test";
const env = { UMAMUSUME_AGENT_URL: url, UMAMUSUME_AGENT_API_ACCESS_KEY: "gateway-only" };

function mockGateway(response = () => Response.json({ id: "reply" })) {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, _data?: RequestInit) => response());
  const middleware = stageGateway(env, fetcher);
  async function call(
    endpoint = "turn", method = "POST", options: Record<string, string> = {},
    body = '{"events":[]}', remote = "127.0.0.1",
  ) {
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      method, url: "/api/stage/" + endpoint, socket: { remoteAddress: remote },
      headers: {
        host, origin: "http://" + host, "content-type": "application/json",
        "x-user-token": token, cookie: "secret", "x-api-key": "do-not-forward",
        ...options,
      },
    });
    const headers: Record<string, string> = {};
    let content = "";
    const res = Object.assign(new EventEmitter(), {
      setHeader(key: string, value: string) { headers[key] = value; },
      statusCode: 0,
      end(data: string) { content = data; },
    });
    await middleware(req as unknown as IncomingMessage, res as unknown as ServerResponse,
      () => { throw Error("Unexpected pass-through"); });
    return { status: res.statusCode, headers, content };
  }
  return { fetcher, call };
}

it("keeps the service key server-side and forwards only the allowed routes and headers", async () => {
  const { call, fetcher } = mockGateway();
  const result = await call();
  expect(result.content).toBe('{"id":"reply"}');
  expect(result.status).toBe(200);
  expect(result.headers["Cache-Control"]).toBe("no-store");
  expect(fetcher).toHaveBeenCalledWith(url + "/stage/turn", expect.objectContaining({
    body: '{"events":[]}', redirect: "error",
    headers: {
      "X-API-Key": "gateway-only", "X-User-Token": token,
      "Content-Type": "application/json", Accept: "application/json",
    },
  }));
  for (const path of ["sessions", "sessions/recover"]) expect((await call(path)).status).toBe(200);
  expect((await call("capabilities", "GET")).status).toBe(200);
});
it("refuses other origins, unsupported paths, invalid credentials and oversized bodies before forwarding", async () => {
  const { call, fetcher } = mockGateway();
  for (const path of ["turn?key=1", "../chat", "turn/", "sessions/%2e%2e", "history", "capabilities"])
    expect((await call(path)).status).toBe(404);
  expect((await call("turn", "GET")).status).toBe(404);
  expect((await call("turn", "POST", { origin: "http://other.invalid" })).status).toBe(403);
  expect((await call("turn", "POST", { host: "localhost.example.test" })).status).toBe(403);
  expect((await call("turn", "POST", {}, "{}", "10.0.0.2")).status).toBe(403);
  expect((await call("turn", "POST", { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await call("turn", "POST", { "x-user-token": "" })).status).toBe(401);
  expect((await call("turn", "POST", { "content-type": "text/plain" })).status).toBe(415);
  expect((await call("turn", "POST", {}, "x")).status).toBe(400);
  expect((await call("turn", "POST", {}, "x".repeat(100_000))).status).toBe(413);
  expect(fetcher).not.toHaveBeenCalled();
  expect(() => stageGateway({ UMAMUSUME_AGENT_URL: "http://remote.invalid" })).toThrow();
});
it("retains rate-limit delays without exposing model or gateway diagnostics", async () => {
  const { call } = mockGateway(() => new Response("private diagnostic", {
    status: 429, headers: { "Retry-After": "7", "Set-Cookie": "example" },
  }));
  const { status, headers, content } = await call();
  expect(status).toBe(429);
  expect(headers["Retry-After"]).toBe("7");
  expect(headers).not.toHaveProperty("Set-Cookie");
  expect(content).toBe("{}");
});
it("bounds local requests even when the upstream accepts every request", async () => {
  const { call, fetcher } = mockGateway();
  for (let i = 0; i < 40; i++) expect((await call()).status).toBe(200);
  expect((await call()).status).toBe(429);
  expect(fetcher).toHaveBeenCalledTimes(40);
});

it("stops oversized streams without trusting Content-Length or exposing upstream content", async () => {
  const cancelled = vi.fn();
  const { call, fetcher } = mockGateway(() => new Response(new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array(65536)); },
    cancel: cancelled,
  }), { headers: { "Content-Type": "application/json", "Content-Length": "20" } }));
  expect(await call()).toMatchObject({ status: 502, content: "{}" });
  expect(cancelled).toHaveBeenCalledOnce();
  expect(await call("turn", "POST", {}, "a".repeat(100000))).toMatchObject({
    status: 413, headers: { Connection: "close" },
  });
  expect(fetcher).toHaveBeenCalledOnce();
});
