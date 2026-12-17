import { companyIntent } from "../game/company";
import { acceptInvitation, operationLabel, slotFor, summary, when } from "../game/invitations";
import { roster } from "../game/life";
import { planInvitations } from "../game/planner";
import type { Campus } from "../game/simulation";

export function plannerPanel(g: Campus) {
  return `<p>与${roster[g.meetingPartner]}安排活动。可直接点选，也可以输入时间和地点。</p>
    <div class="plan-input"><input maxlength="180" aria-label="活动、地点或改约时间" placeholder="明天下午三点去图书馆自习">
    <button data-clear type="button">清空</button></div>
    <p class="hint">本地日程 · 试试「跟我走」「改到明天四点」或「取消自习」。按 T 自由交谈可听听她的想法。</p>
    <div class="plan-options"></div>`;
}
export function bindPlanner(root: HTMLElement, g: Campus) {
  const input = root.querySelector("input")!;
  const list = root.querySelector<HTMLElement>(".plan-options")!;
  const render = () => {
    list.replaceChildren();
    const intent = companyIntent(input.value);
    if (intent) {
      const id = g.meetingPartner;
      const reason =
        intent === "follow" ? g.joinBlock(id) : !g.companion(id) ? "当前没有和她同行。" : undefined;
      if (reason) {
        list.textContent = reason;
        return;
      }
      const button = document.createElement("button");
      button.textContent = intent === "follow" ? "现在邀请同行" : "结束同行";
      button.onclick = () => g.inviteAlong(id);
      list.append(button);
      return;
    }
    const options = planInvitations(g.a, g.meetingPartner, input.value);
    if (!options.length) list.textContent = "没有合适的时段，请检查时间、体力和双方已有的安排。";
    for (const offer of options) {
      const slot = slotFor(offer);
      const label = operationLabel(offer);
      const button = document.createElement("button");
      const title = offer.kind === "practice" && g.a.player === "trainer" ? "场边指导" : slot.title;
      button.textContent = (offer.operation ? label + " · " : "") + title;
      for (const text of [when(g.a.day, offer), slot.location]) {
        const detail = document.createElement("small");
        detail.textContent = text;
        button.append(detail);
      }
      button.onclick = () =>
        g.open({
          title: label + " · " + roster[offer.id],
          portrait: offer.id,
          body:
            summary(g.a.day, offer) +
            (offer.operation === "cancel" ? "。取消后双方将恢复自己的日程。" : "。" + slot.note),
          actions: [
            {
              label: "确认" + label,
              run: () => {
                const ok = acceptInvitation(g.a, offer);
                g.populate();
                g.open(null);
                g.toast(
                  ok
                    ? offer.operation === "cancel"
                      ? "已取消约定"
                      : "已记入手帐 · J 查看日程"
                    : "日程发生变化，请重新安排。",
                );
              },
            },
            { label: "返回", run: () => g.open("planner") },
          ],
        });
      list.append(button);
    }
  };
  root.querySelector<HTMLButtonElement>("[data-clear]")!.onclick = () => {
    input.value = "";
    render();
    input.focus();
  };
  input.oninput = render;
  render();
}
