import {
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

function owner(lock) {
  const info = lstatSync(lock);
  // Earlier releases used a plain PID file. Never follow a symlink or remove unknown files.
  const entries = info.isDirectory() ? readdirSync(lock) : [];
  const token = info.isFile() ? readFileSync(lock, "utf8").trim() : entries.length === 1 ? entries[0] : "";
  const pid = Number(token);
  if (!/^[1-9]\d*$/.test(token) || !Number.isSafeInteger(pid) || pid > 2147483647)
    throw Error("无法识别渲染锁，请检查 " + lock);
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === "ESRCH") return info.isDirectory() ? join(lock, token) : lock;
    if (error.code !== "EPERM") throw error;
  }
  throw Error("工作目录已锁定，进程 " + pid + " 正在渲染 " + lock);
}

// Publish a nonempty directory in one rename. A stale contender can unlink
// only the dead PID's entry, never the PID of a newer renderer.
export function acquireLock(work) {
  const lock = join(work, "render.lock");
  const token = String(process.pid);
  const tmp = mkdtempSync(lock + ".");
  const entry = join(tmp, token);
  writeFileSync(entry, token, { flag: "wx" });
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        renameSync(tmp, lock);
        break;
      } catch (error) {
        if (!["ENOTEMPTY", "EEXIST", "ENOTDIR", "EISDIR"].includes(error.code) || attempt >= 3) throw error;
        try {
          unlinkSync(owner(lock));
          // On POSIX the next rename replaces the empty directory atomically.
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
      }
    }
  } catch (error) {
    unlinkSync(entry);
    rmdirSync(tmp);
    throw error;
  }
  let owned = true;
  function release() {
    if (!owned) return;
    owned = false;
    process.off("exit", release);
    try {
      unlinkSync(join(lock, token));
      rmdirSync(lock);
    } catch (error) {
      // An empty directory can already have been claimed by a new owner.
      if (!["ENOENT", "ENOTEMPTY", "ENOTDIR", "EEXIST"].includes(error.code)) throw error;
    }
  }
  process.once("exit", release);
  return release;
}

// Keep the lock while the browser and encoder are shutting down.
export async function withRenderLock(work, fn) {
  const controller = new AbortController();
  const cancel = (name) => {
    process.exitCode = name === "SIGINT" ? 130 : 143;
    controller.abort(new Error("渲染已中断 " + name));
  };
  const onInt = () => cancel("SIGINT"),
    onTerm = () => cancel("SIGTERM");
  process.once("SIGINT", onInt);
  process.once("SIGTERM", onTerm);
  let release;
  try {
    release = acquireLock(work);
    const result = await fn(controller.signal);
    controller.signal.throwIfAborted();
    return result;
  } finally {
    process.off("SIGINT", onInt);
    process.off("SIGTERM", onTerm);
    release?.();
  }
}
