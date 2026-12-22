import type { Campus } from "../game/simulation";
import { isStudent, roster } from "../game/roles";
import { addNote, manageNote, noteLimit } from "../game/vignettes";
import { button, escapeText } from "./elements";

export function notesPanel(g: Campus) {
  const rows = g.a.notebook?.entries ?? [];
  return `<p>随笔 ${rows.length} / ${noteLimit}　默认上锁，仅保存在本机和备份中。</p>
    <p>摊开后，${isStudent(g.a.player) ? "本人寝室" : "办公室"}的访客可读。与访客或关联角色自由交谈时，这一篇会发给 AI。收起后不再发送，已发出的内容无法撤回。</p>
    <section class="stationery">${rows.length >= noteLimit ? "手帐已满，先撕下一篇再记。" : `
      <label>写一篇随笔 <small>最多 80 字</small><textarea rows="3" placeholder="今天想记住什么？"></textarea></label>
      <button data-write class="primary">上锁保存</button><small role="status"></small>`}</section>
    ${rows.map((n,i) => `<article class="stationery" data-note="${i}">
      <b>春 ${n.day} 日　${n.open ? "摊在桌上" : "私密上锁"}</b>${n.peer ? " · " + roster[n.peer] : ""}
      <p>${escapeText(n.text)}</p>
      <button data-toggle>${n.open ? "收起上锁" : "摊开留置"}</button>
      <button data-delete>撕下</button>
    </article>`).reverse().join("")}
    <footer>${button("journal", "返回手帐")}</footer>`;
}

export function bindNotes(panel: HTMLElement, g: Campus) {
  const save = () => { g.save(); g.refreshPage(); };
  const write = panel.querySelector<HTMLButtonElement>("[data-write]");
  if (write) write.onclick = () => {
    if (!write.isConnected || g.page !== "notes") return;
    const value = panel.querySelector("textarea")!.value;
    if (addNote(g.a, g.a.day, "manual", undefined, value)) save();
    else panel.querySelector("[role=status]")!.textContent = "请输入 1 到 80 字。";
  };
  for (const card of panel.querySelectorAll<HTMLElement>("[data-note]")) {
    const n = g.a.notebook!.entries[Number(card.dataset.note)]!;
    card.querySelector<HTMLButtonElement>("[data-toggle]")!.onclick = () => {
      if (!card.isConnected || g.page !== "notes") return;
      manageNote(g.a, n, n.open ? "lock" : "open");
      save();
    };
    const del = card.querySelector<HTMLButtonElement>("[data-delete]")!;
    del.onclick = () => {
      if (!card.isConnected || g.page !== "notes") return;
      if (del.classList.contains("danger")) { manageNote(g.a, n, "delete"); save(); }
      else { del.classList.add("danger"); del.textContent = "确认永久销毁"; }
    };
  }
}
