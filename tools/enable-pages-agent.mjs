// Only the official Pages release runs this after pnpm check. The resulting
// access code is visible to players. Never read a developer's .env here.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { accessMeta, pagesRoot, spaceStage } from "../src/agent/pages.ts";

async function probe(code) {
  const headers = { Origin: new URL(pagesRoot).origin };
  if (code) headers["X-API-Key"] = code;
  const response = await fetch(spaceStage + "capabilities", {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return response.status;
  }
  const caps = await response.json();
  return caps.schema_version === "agent_stage_api.v1" &&
    caps.player_character === 1 &&
    caps.activity_invites === 1 &&
    caps.action_types?.includes("activity.invite")
    ? 200
    : 422;
}

export async function configurePages(html, rawCode) {
  const code = rawCode?.trim();
  if (!code) return html;
  if (!/^[\x20-\x7e]{1,512}$/.test(code) || /^(sk-|gh[pousr]_|github_pat_|hf_)/i.test(code))
    throw new Error("Expected a public Stage access code. Check the Pages configuration.");
  // If the Space accepts anonymous calls, a successful probe proves nothing
  // about the configured value. Fail closed rather than publishing it.
  if ((await probe()) !== 401 || (await probe(code)) !== 200)
    throw new Error("Public Stage access check failed. No access code published.");
  if (!html.includes("</head>") || html.includes(`name="${accessMeta}"`))
    throw new Error("Expected a fresh Pages build.");
  const escaped = code
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return html.replace("</head>", () => `<meta name="${accessMeta}" content="${escaped}" />\n  </head>`);
}

if (import.meta.main) {
  const path = new URL("../dist/index.html", import.meta.url);
  const original = await readFile(path, "utf8");
  const code = process.env.TRACEN_PUBLIC_ACCESS_CODE;
  for (let attempt = 0; ; attempt++) {
    try {
      const output = await configurePages(original, code);
      if (output !== original) await writeFile(path, output);
      console.log(
        output === original ? "Publishing offline mode." : "Public Stage access verified and enabled.",
      );
      break;
    } catch {
      if (attempt === 2) throw new Error("Unable to verify Pages access. Check the Space and public code.");
      await wait(5000);
    }
  }
}
