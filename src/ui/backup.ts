import { exportBackup, maxBackupBytes, readBackup } from "../game/backup";
import { displayName } from "../game/trainer";
import { escapeText } from "./elements";
import { clock, type Progress } from "../game/life";
import type { Campus } from "../game/simulation";
import { names } from "../game/world";
import { portrait } from "./directory";

function summary(a: Progress) {
  const count = 1 + Object.values(a.lives).filter((p) => !p.unplayed).length;
  return `春 ${a.day} 日 · ${clock(a.minute)}　${displayName(a)} · ${names[a.place]}　已解锁角色档 ${count} 个`;
}

export function backupPanel(g: Campus) {
  const a = g.a;
  return `<div class="save-current">${portrait(a.player, a.race, a.trainerProfile?.look)}
    <div><small>当前学园</small><b>${escapeText(summary(a))}</b></div></div>
    <p>一次备份整个学园，包括所有角色的进度、约定、私密随笔、书信和手动摘录。请妥善保管下载的 JSON 文件。</p>
    <div class="save-actions">
      <button class="primary" data-export>导出本地存档</button>
      <button data-import>导入本地存档</button>
      <input hidden type="file" accept=".json,application/json" aria-label="选择学园存档">
    </div>
    <p role="status" aria-live="polite">文件只在本机读取，确认后才会替换当前学园。</p>
    <div class="save-preview" hidden>
      <small>即将导入</small><b></b>
      <p>确认后会覆盖本机所有角色的进度，无法撤销。建议先导出当前存档。</p>
      <footer><button data-cancel>取消</button><button class="danger" data-confirm>确认覆盖当前进度</button></footer>
    </div>
    <footer><button data-do="options">返回设置</button></footer>`;
}

function download(a: Progress) {
  const text = exportBackup(a);
  // Never offer a file that the current importer cannot read back.
  readBackup(text);
  const blob = new Blob([text], { type: "application/json" });
  const link = document.createElement("a");
  const date = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  link.download = `tracen-campus-day${a.day}-${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}.json`;
  link.href = URL.createObjectURL(blob);
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }
}

export function bindBackup(panel: HTMLElement, g: Campus) {
  const file = panel.querySelector<HTMLInputElement>('.backup input[type="file"]');
  if (!file) return;
  const status = panel.querySelector<HTMLElement>('.backup [role="status"]')!;
  const preview = panel.querySelector<HTMLElement>(".save-preview")!;
  const button = (key: string) => panel.querySelector<HTMLButtonElement>(`[data-${key}]`)!;
  const revision = g.revision;
  const active = () => g.page === "backup" && g.revision === revision && file.isConnected;
  let pending: Progress | undefined;
  let reading = 0;
  button("export").onclick = () => {
    try {
      download(g.a);
      status.textContent = "已请求下载，请在浏览器中确认文件已保存。";
    } catch {
      status.textContent = "导出失败，请检查存档完整性、文件大小和下载权限。";
    }
  };
  button("import").onclick = () => file.click();
  file.onchange = async () => {
    const chosen = file.files?.[0];
    if (!chosen || !active()) return;
    const ticket = ++reading;
    file.value = "";
    pending = undefined;
    preview.hidden = true;
    if (chosen.size > maxBackupBytes) {
      button("import").disabled = false;
      status.textContent = "存档超过 2 MB，未导入。";
      return;
    }
    button("import").disabled = true;
    status.textContent = "正在检查存档…";
    try {
      const text = await chosen.text();
      if (!active() || ticket !== reading) return;
      pending = readBackup(text);
      preview.querySelector("b")!.textContent = summary(pending);
      status.textContent = "已读取文件，请核对日期和身份。";
      preview.hidden = false;
      button("cancel").focus();
    } catch {
      status.textContent = "文件损坏或版本不兼容。当前学园已保留。";
    } finally {
      if (active() && ticket === reading) button("import").disabled = false;
    }
  };
  button("cancel").onclick = () => {
    pending = undefined;
    preview.hidden = true;
    status.textContent = "已取消，当前学园未变更。";
    button("import").focus();
  };
  button("confirm").onclick = () => {
    if (!pending || !active()) return;
    if (!g.importBackup(pending)) status.textContent = "导入失败，当前学园已保留。请检查存储空间和权限。";
  };
}
