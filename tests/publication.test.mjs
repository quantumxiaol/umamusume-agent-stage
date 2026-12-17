import { afterEach, expect, it, vi } from "vitest";
import { configurePages } from "../tools/enable-pages-agent.mjs";
import { pagesRoot, spaceStage } from "../src/agent/pages";
const html = "<head></head><body></body>";
const caps = {
  schema_version: "agent_stage_api.v1",
  player_character: 1,
  activity_invites: 1,
  action_types: ["activity.invite"],
};

afterEach(() => vi.unstubAllGlobals());

it("publishes only a verified public code on an authenticated, non-redirected Stage endpoint", async () => {
  const fake = vi.fn(async (_, init) =>
    init.headers["X-API-Key"] ? Response.json(caps) : new Response(null, { status: 401 }),
  );
  vi.stubGlobal("fetch", fake);
  expect(await configurePages(html, 'public&"><$&')).toContain('content="public&amp;&quot;&gt;&lt;$&amp;"');
  expect(fake).toHaveBeenCalledTimes(2);
  for (const [url, init] of fake.mock.calls) {
    expect(url).toBe(spaceStage + "capabilities");
    expect(init.headers.Origin).toBe(new URL(pagesRoot).origin);
    expect(init.redirect).toBe("error");
  }
});

it("leaves unconfigured builds offline and won't publish provider credentials, invalid codes or an unverified value", async () => {
  const fake = vi.fn(async () => Response.json(caps));
  vi.stubGlobal("fetch", fake);
  expect(await configurePages(html, undefined)).toBe(html);
  for (const code of ["sk-example", "hf_example", "abc\nxyz"]) {
    await expect(configurePages(html, code)).rejects.toThrow("public Stage");
  }
  expect(fake).not.toHaveBeenCalled();
  await expect(configurePages(html, "anonymous-endpoint")).rejects.toThrow("check failed");
  expect(fake).toHaveBeenCalledTimes(1);
  fake.mockImplementation(async () => new Response(null, { status: 401 }));
  await expect(configurePages(html, "wrong-code")).rejects.toThrow("check failed");
});
