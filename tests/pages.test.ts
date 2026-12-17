import { afterEach, expect, it, vi } from "vitest";
import { browserTransport } from "../src/agent/client";
import { connection, pagesRoot, spaceStage } from "../src/agent/pages";

const signal = new AbortController().signal;
const target = connection(new URL(pagesRoot), "public-code");

afterEach(() => vi.unstubAllGlobals());

it("only enables direct Stage requests on the configured official site", () => {
  for (const other of [
    "https://quantumxiaol.github.io/umamusume-agent/",
    "https://example.org/umamusume-agent-stage/",
    "https://quantumxiaol.github.io/umamusume-agent-stage-other/",
    "http://quantumxiaol.github.io/umamusume-agent-stage/",
  ])
    expect(connection(new URL(other), "public-code")).toBeNull();
  expect(connection(new URL(pagesRoot))).toBeNull();
  expect(connection(new URL(pagesRoot + "?agent=https://other.example"), "public-code")).toEqual(target);
  expect(target).toEqual({ publicCode: "public-code" });
  expect(connection(new URL("http://127.0.0.1:4173/"), "ignored")).toBe("gateway");
});

it("uses a separate stable Stage identity on Pages and contacts only the fixed Space after opening talk", async () => {
  const keys = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => keys.get(k),
    setItem: (k: string, v: string) => keys.set(k, v),
  });
  const request = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true }));
  vi.stubGlobal("fetch", request);
  const first = browserTransport(target);
  expect(keys.size).toBe(0);
  expect(request).not.toHaveBeenCalled();
  await first("capabilities", signal);
  await first("sessions", signal, { character_names: ["无声铃鹿"] });
  await first("turn", signal, { text: "一起去训练吧" });
  await browserTransport(target)("sessions/recover", signal, {});
  expect(request.mock.calls.map(([url]) => url)).toEqual(
    ["capabilities", "sessions", "turn", "sessions/recover"].map((route) => spaceStage + route),
  );
  const id = keys.get("tracen.stage.owner.v1");
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  for (const [, init] of request.mock.calls) {
    expect(init).toMatchObject({
      mode: "cors",
      credentials: "omit",
      redirect: "error",
      headers: { "X-API-Key": "public-code", "X-User-Token": id },
    });
    expect(JSON.stringify(init.body ?? "")).not.toContain(id!);
    expect(JSON.stringify(init.body ?? "")).not.toContain("public-code");
  }
  expect(keys.size).toBe(1);
});

it("keeps the local gateway same-origin and works even when browser storage is denied", async () => {
  vi.stubGlobal("localStorage", {
    getItem() {
      throw Error("denied");
    },
  });
  const request = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal("fetch", request);
  const local = browserTransport("gateway");
  await local("capabilities", signal);
  expect(request).toHaveBeenCalledWith(
    "/api/stage/capabilities",
    expect.objectContaining({
      mode: "same-origin",
      headers: {
        "X-User-Token": expect.stringMatching(/^[0-9a-f]{64}$/),
        "Content-Type": "application/json",
      },
    }),
  );
  await expect(browserTransport(null)("capabilities", signal)).rejects.toMatchObject({ status: 503 });
  expect(request).toHaveBeenCalledTimes(1);
});

it("carries the Space's Retry-After cooldown back to the conversation without exposing a server error", async () => {
  vi.stubGlobal(
    "fetch",
    async () => new Response("server details", { status: 429, headers: { "Retry-After": "19" } }),
  );
  await expect(browserTransport(target)("turn", signal, {})).rejects.toMatchObject({
    status: 429,
    delay: 19,
    message: "交谈过于频繁，稍后再试。",
  });
});
