import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { createServer, type ViteDevServer } from "vite";
import { expect, it } from "vitest";
import { actorURL } from "../src/art/actors";

// Run Vite's actual static and HTML middlewares without opening a network port.
async function request(server: ViteDevServer, key: string) {
  const wire = new PassThrough() as unknown as Socket;
  const req = new IncomingMessage(wire);
  req.method = "GET";
  req.url = new URL(actorURL(key), "http://localhost/").pathname;
  req.headers = { host: "localhost", accept: "image/png,image/*,*/*" };
  const res = new ServerResponse(req);
  const chunks: Buffer[] = [];
  wire.on("data", (chunk) => chunks.push(chunk));
  res.assignSocket(wire);
  const finished = once(res, "finish");
  server.middlewares(req, res);
  await finished;
  const response = Buffer.concat(chunks);
  const end = response.indexOf("\r\n\r\n");
  const headers = response.subarray(0, end).toString();
  expect(headers).toMatch(/^HTTP\/1\.1 200 /);
  expect(headers).toMatch(/Content-Type: image\/png/i);
  return response.subarray(end + 4);
}

it("serves new outfits even if a bulk import missed Vite's public directory watcher", async () => {
  const root = mkdtempSync(join(tmpdir(), "tracen-actors-"));
  mkdirSync(join(root, "content/characters"), { recursive: true });
  writeFileSync(join(root, "index.html"), "<body>game</body>");
  const server = await createServer({
    root,
    configFile: resolve("vite.config.ts"),
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    for (const key of ["biko-pegasus-uniform", "biwa-hayahide-race-outfit"]) {
      const dir = join(root, "content/characters", key);
      const png = readFileSync(join("content/characters", key, "atlas.png"));
      mkdirSync(dir);
      writeFileSync(join(dir, "atlas.png"), png);
      expect((await request(server, key)).equals(png), key).toBe(true);
    }
  } finally {
    await server.close();
    rmSync(root, { recursive: true, force: true });
  }
});
