import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The skill may be linked, run in-place, or copied without node_modules.
// Private plans, game assets and dependencies stay in the Stage workspace.
function findStage() {
  const requested = process.env.TRACEN_STAGE_ROOT?.trim();
  const skill = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
  const candidates = requested ? [resolve(requested)] : [resolve(skill, "../.."), process.cwd()];
  for (const path of candidates) {
    if (
      [
        "package.json",
        "src/art/sprites.ts",
        "src/art/motions.json",
        "src/game/students.json",
        "src/game/staff.json",
        "content/characters",
      ].every((name) => existsSync(resolve(path, name)))
    )
      return realpathSync(path);
  }
  throw new Error(
    "找不到 Stage 仓库。请将 TRACEN_STAGE_ROOT 设为 umamusume-agent-stage 的根目录，或在仓库根目录运行。已检查 " +
      candidates.join("、"),
  );
}

export const root = findStage();
const fromStage = createRequire(resolve(root, "package.json"));
export function stageModule(name) {
  try {
    return fromStage(name);
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    throw new Error("无法从 " + root + " 加载 " + name + "。请在 Stage 仓库中执行 pnpm install。", {
      cause: error,
    });
  }
}
