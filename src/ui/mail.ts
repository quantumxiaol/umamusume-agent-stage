import type { Transport } from "../agent/client";
import { pendingLetter, requestLetter, supportsLetters } from "../agent/letter";
import {
  boxLimit, claim, discard, echoes, enclosed, readLetter, recipients, replyQuick, sendLetter,
  starLimit, titles, topics, treasure, unread, type Letter, type Topic,
} from "../game/letters";
import { items, roster, type Progress, type Item } from "../game/life";
import type { Campus } from "../game/simulation";
import { portrait } from "./directory";
import { button, escapeText } from "./elements";

const option = (key: string, title: string) => `<option value="${key}">${title}</option>`;
function compose(a: Progress) {
  const peers = recipients(a);
  if (a.done.includes("posted")) return "<p>今天的信已经寄出。明早七点来拆回信吧。</p>";
  if (!peers.length) return "<p>达到 10 好感或有过共同经历，就可以给对方写信了。</p>";
  return `<details class="stationery" data-compose><summary>写一封信　·　今日可寄 1 封</summary>
    <label>收信人<select name="peer">${peers.map(id => option(id, roster[id]!)).join("")}</select></label>
    <label>主题<select name="topic">${topics.map(t => option(t, t)).join("")}</select></label>
    <label>正文 <small>1 到 100 字</small><textarea rows="4"></textarea></label>
    <label>附赠一件物品<select name="gift"><option value="">不附赠</option>
    ${(Object.keys(items) as Item[]).filter(k => a.bag[k] > 0)
      .map(k => option(k, items[k].name + " × " + a.bag[k])).join("")}</select></label>
    <small>随信物品立即扣除，双方好感 +3。次日收到本地回信，寄出和过夜不调用模型。</small>
    <footer><button class="primary" data-send>寄出</button></footer><p role="status"></p></details>`;
}

export function mailbox(a: Progress) {
  const box = a.mail?.box ?? [];
  const due = a.mail?.pending.filter(l => l.day <= a.day).length ?? 0;
  return `<div class="switch"><b>未读 ${unread(a)}　·　信件 ${box.length}/${boxLimit}</b>
    <span>★ ${box.filter(l => l.star).length}/${starLimit}</span></div>
    ${compose(a)}
    ${due ? "<p>还有 " + due + " 封待投递。删除旧信腾出位置后即可收到。</p>" : ""}
    ${box.length ? box.map((l, i) => `<article class="stationery envelope" data-index="${i}">
      ${portrait(l.peer)}<div><b>${l.star ? "★ " : ""}${roster[l.peer]}</b>
      <small>春 ${l.day} 日 · ${l.topic ? l.topic + "的回信" : titles[l.kind]}${enclosed(l) && !l.claimed ? " · 附礼" : ""}</small></div>
      <button class="${l.read ? "" : "primary"}" data-read>${l.read ? "重读" : l.ai ? "拆开 AI 回信" : "拆信"}</button>
    </article>`).reverse().join("") : "<p>信匣里还没有信。试试寄封问候，或指导担当刷新圈速纪录。</p>"}
    <footer>${button("journal", "返回手帐")}</footer>`;
}

export function letterPage(l: Letter) {
  const item = enclosed(l);
  return `<article class="stationery">
    <h2>${roster[l.peer]} · ${l.topic ?? titles[l.kind]}</h2>
    <small>春 ${l.day} 日　${l.ai ? "AI 亲笔回信" : l.body ? "本地回信" : "校园来信"}</small>
    ${l.body ? `<p><small>我的信${l.gift ? " · 附赠" + items[l.gift].name : ""}</small><br>${escapeText(l.body)}</p>` : ""}
    <p>${escapeText(l.text)}</p>
    ${item ? l.claimed ? "<small>已领取" + items[item].name + "</small>" :
      '<button data-claim class="primary">领取' + items[item].name + " ×1</button>" : ""}
    ${l.echo === undefined ? '<h3>快捷回信</h3>' +
      echoes.map((s, i) => `<button data-echo="${i}">${s}</button>`).join("") :
      '<p>已回信 · ' + echoes[l.echo] + '</p>'}
    <p role="status" data-status></p>
    <footer><button data-star>${l.star ? "取消珍藏" : "★ 珍藏"}</button><button data-remove>删除</button></footer>
    </article><footer>${button("mail", "返回信匣")}${button("journal", "返回手帐")}</footer>`;
}

export function bindMail(panel: HTMLElement, g: Campus, api?: Transport) {
  const a = g.a, revision = g.revision;
  const active = () => panel.isConnected && g.a === a && g.page === "mail" && g.revision === revision;
  const show = (l: Letter) => {
    if (!active()) return;
    readLetter(a, l);
    g.save();
    panel.innerHTML = letterPage(l);
    panel.scrollTop = 0;
    const one = (sel: string) => panel.querySelector<HTMLButtonElement>(sel)!;
    const take = one("[data-claim]");
    if (take) take.onclick = () => { if (active() && claim(a, l)) show(l); };
    for (const el of panel.querySelectorAll<HTMLButtonElement>("[data-echo]"))
      el.onclick = () => { if (active() && replyQuick(a, l, el.dataset.echo === "0" ? 0 : 1)) show(l); };
    one("[data-star]").onclick = () => {
      if (!active()) return;
      if (treasure(a, l)) show(l);
      else one("[data-status]").textContent = "最多珍藏 8 封。";
    };
    const del = one("[data-remove]");
    del.onclick = () => {
      if (!active()) return;
      if (!del.classList.contains("danger")) {
        del.classList.add("danger");
        del.textContent = "确认删除信和未领取的礼物";
      } else {
        discard(a, l);
        g.open("mail");
      }
    };
  };
  const send = panel.querySelector<HTMLButtonElement>("[data-send]");
  if (send) send.onclick = () => {
    if (!active() || !send.isConnected) return;
    const read = (key: string) => panel.querySelector<HTMLSelectElement>('[name="' + key + '"]')!.value;
    const gift = read("gift");
    const body = panel.querySelector("textarea")!.value;
    if (sendLetter(a, read("peer"), read("topic") as Topic, body, gift ? gift as Item : undefined))
      g.open("mail");
    else panel.querySelector("[role=status]")!.textContent = "请检查正文字数、背包和信匣剩余位置。";
  };
  // A reopened mailbox observes the same request. Only the initiating view
  // may open the reply automatically, and only if no draft would be lost.
  const eligible: (() => void)[] = [];
  for (const card of panel.querySelectorAll<HTMLElement>("[data-index]")) {
    const l = a.mail!.box[Number(card.dataset.index)]!;
    const read = card.querySelector<HTMLButtonElement>("[data-read]")!;
    read.onclick = () => show(l);
    if (l.read || l.ai || !l.body) continue;
    const current = () => active() && card.isConnected;
    const running = pendingLetter(l);
    const offer = () => {
      if (!current()) return;
      if (!panel.querySelector("[data-ai-info]"))
        panel.querySelector(".envelope")!.insertAdjacentHTML("beforebegin",
          "<p data-ai-info>可选 AI 回信会发送来信、主题、署名、礼物和近期共同回忆，消耗模型额度。直接拆信不调用模型。</p>");
      read.textContent = "直接拆信（本地回信）";
      const ai = document.createElement("button");
      ai.dataset.ai = "";
      ai.textContent = "请求 AI 亲笔回信";
      const status = document.createElement("small");
      status.setAttribute("role", "status");
      card.append(ai, status);
      const wait = async (task: ReturnType<typeof requestLetter>, initiated: boolean) => {
        ai.disabled = read.disabled = true;
        status.textContent = "正在等回信…关闭信匣后，回信会保留未读。请勿刷新网页。";
        const result = await task;
        if (result.ok && initiated) {
          if (current() && !panel.querySelector("[data-compose][open]") && !panel.querySelector("textarea")?.value)
            return show(l);
          g.save();
        }
        if (!current()) return;
        ai.disabled = read.disabled = false;
        if (result.ok) {
          read.textContent = "拆开 AI 回信";
          status.remove();
        } else {
          status.textContent = result.reason + " 信件仍未拆开，可以稍后重试或直接拆信。";
        }
        if (result.ok || !api || navigator.onLine === false) ai.remove();
        if (!panel.querySelector("[data-ai]")) panel.querySelector("[data-ai-info]")?.remove();
      };
      ai.onclick = () => {
        if (api && current() && !ai.disabled) void wait(requestLetter(g, l, api), true);
      };
      if (running) void wait(running, false);
    };
    if (running) offer();
    else eligible.push(offer);
  }
  if (!api || !eligible.length || navigator.onLine === false) return;
  void supportsLetters(api).then(supported => {
    if (supported && navigator.onLine !== false) eligible.forEach(offer => offer());
  });
}
