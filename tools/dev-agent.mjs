// Run the sibling backend with its own model configuration. Vite only receives
// an ephemeral gateway credential. No model credentials are copied to this repo.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer as socket } from "node:net";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createServer } from "vite";

const root = resolve(process.env.TRACEN_AGENT_DIR || "../umamusume-agent");
const python = resolve(process.env.TRACEN_AGENT_PYTHON || root + "/.venv/bin/python");
if (!existsSync(python) || !existsSync(root + "/src/umamusume_agent/server")) {
  console.error("找不到本机 Agent。请检查 TRACEN_AGENT_DIR 和 TRACEN_AGENT_PYTHON。");
  process.exit(1);
}
const reserve = socket();
await new Promise((ok, fail) => reserve.on("error", fail).listen(0, "127.0.0.1", ok));
const port = reserve.address().port;
await new Promise((ok) => reserve.close(ok));
const key = randomBytes(32).toString("hex");
const base = "http://127.0.0.1:" + port;
const api = spawn(python, [
  "-B", "-m", "uvicorn", "umamusume_agent.server.dialogue_server:app",
  "--host", "127.0.0.1", "--port", String(port), "--no-access-log",
], {
  cwd: root, stdio: "inherit",
  env: { ...process.env, API_ACCESS_KEY: key, ENABLE_TTS: "false" },
});
let vite;
let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  if (api.exitCode === null && !api.killed) api.kill("SIGTERM");
  await vite?.close();
}
api.on("error", (error) => { console.error(error.message); void stop(1); });
api.on("exit", (code) => void stop(code ?? 1));
process.once("SIGINT", () => void stop(0));
process.once("SIGTERM", () => void stop(0));
try {
  for (let i = 0; !stopping; i++) {
    if (i > 120) throw Error("本机 Agent 启动超时");
    const response = await fetch(base + "/stage/capabilities", {
      headers: { "X-API-Key": key }, signal: AbortSignal.timeout(1000), redirect: "error",
    }).catch(() => null);
    if (response?.ok) break;
    await wait(250);
  }
  if (!stopping) {
    process.env.UMAMUSUME_AGENT_URL = base;
    process.env.UMAMUSUME_AGENT_API_ACCESS_KEY = key;
    vite = await createServer({ server: { port: 4180 } });
    await vite.listen();
    vite.printUrls();
    console.log("本机 Stage 已就绪。和同学互动，选择「自由交谈」。");
  }
} catch (error) {
  console.error(error.message);
  await stop(1);
}
