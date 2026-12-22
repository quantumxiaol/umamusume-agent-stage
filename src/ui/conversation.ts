import { browserTransport, type Transport } from "../agent/client";
import { accessMeta, connection } from "../agent/pages";
import { Conversation } from "../agent/conversation";
import { freeUntil } from "../game/company";
import { displayName } from "../game/trainer";
import { clock, roster } from "../game/life";
import { planInvitations } from "../game/planner";
import { slotFor,operationLabel, availableInvitations, summary, when } from "../game/invitations";
import type { Campus, PopUp } from "../game/simulation";

// Reuse the original popup underneath. Returning must never award another greeting.
export class TalkPanel {
  private chat: Conversation;
  readonly enabled: boolean;
  readonly transport: Transport;
  private lastSecond = 0;
  private render: () => void = () => {};
  constructor(private g: Campus, private overlay: HTMLElement) {
    const code = document.querySelector<HTMLMetaElement>(`meta[name="${accessMeta}"]`)?.content;
    const target = connection(new URL(location.href), code);
    this.enabled = !!target;
    this.transport = browserTransport(target);
    this.chat = new Conversation(g, this.transport);
    g.onReplace = () => this.chat.reset();
    this.chat.onChange = () => this.render();
  }
  get active() { return this.chat.active; }
  tick(dt: number) {
    this.chat.tick(dt);
    if (this.active && this.chat.cooldown !== this.lastSecond) this.render();
  }
  close(back = true) {
    if (!this.active) return;
    const page = back && this.chat.nearby && !this.chat.booked ? this.g.page : null;
    this.chat.close();
    this.g.open(page);
  }
  open(page: PopUp, portrait: string) {
    const w = page.contact;
    if (!this.enabled || !w || !this.g.walkers.includes(w) || this.g.lap || this.active) return;
    const chat = this.chat;
    const host = this.overlay;
    host.classList.add("chatting");
    // All user and model text goes through textContent or value, never markup.
    host.innerHTML = `
      <section role="dialog" aria-modal="true" aria-label="自由交谈" class="plate window stage">
        <div class="stage-who">${portrait}<strong></strong></div>
        <div class="stage-main">
          <header>
            <h1>自由交谈</h1>
            <span class="stage-status" role="status"></span>
            <button class="recent" aria-expanded="false" aria-controls="recent-talk">回看</button>
            <button class="close" aria-label="结束交谈" title="返回 (Esc)">×</button>
          </header>
          <div id="recent-talk" hidden></div>
          <p class="stage-line" aria-live="polite" dir="auto"></p>
          <section class="invite-card" aria-label="待确认的邀约" aria-live="polite" hidden>
            <span class="icon journal" aria-hidden="true"></span>
            <div><b></b><time></time><span></span></div>
            <div class="invite-choices">
              <button type="button" class="decline">婉拒</button>
              <button type="button" class="primary accept">接受邀约</button>
            </div>
          </section>
          <div class="ideas" role="group" aria-label="邀约话题" hidden></div>
          <form>
            <input type="text" maxlength="360" aria-label="输入对白" autocomplete="off" enterkeyhint="send">
            <button type="submit" class="primary">发送</button>
          </form>
          <small></small>
        </div>
      </section>`;
    const name = roster[w.id]!;
    const el = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
    el("strong").textContent = name;
    const input = el<HTMLInputElement>("input");
    const submit = el<HTMLButtonElement>("button[type=submit]");
    const recent = el<HTMLButtonElement>(".recent");
    const history = el("#recent-talk");
    const line = el(".stage-line");
    const status = el(".stage-status");
    const hint = el("small");
    const form = el<HTMLFormElement>("form");
    const invite = el(".invite-card");
    const ideas = el(".ideas");
    const decide = (yes: boolean) => {
      chat.decide(yes);
      toggleHistory(false);
      input.focus({ preventScroll: true });
    };
    el<HTMLButtonElement>(".accept").onclick = () => decide(true);
    el<HTMLButtonElement>(".decline").onclick = () => decide(false);
    const original = page.body.split(/　(?:好感|金币)/)[0]!;
    const suggestion = this.g.a.place === "main_lobby" ? "一起去图书馆看书吗？" : "今天过得怎么样？";
    input.placeholder = "对" + name + "说…";
    const toggleHistory = (show: boolean) => {
      recent.setAttribute("aria-expanded", String(show));
      recent.textContent = show ? "收起" : "回看";
      line.hidden = show;
      history.hidden = !show;
      if (!show) return;
      history.replaceChildren();
      for (const [index, { question, reply, decision, pinned }] of chat.history.entries()) {
        for (const [speaker, content] of [
          [displayName(this.g.a), question],
          [name, reply],
        ]) {
          const p = document.createElement("p"),
            b = document.createElement("b");
          b.textContent = speaker + "　";
          p.append(b, document.createTextNode(content!));
          history.append(p);
        }
        if (decision) {
          const note = document.createElement("div");
          note.textContent = decision;
          history.append(note);
        }
        const pin = document.createElement("button");
        pin.type = "button";
        pin.className = "save-line";
        pin.disabled = !!pinned || chat.phase !== "ready";
        pin.textContent = pinned ? "已存入共同回忆" : "记住这段 · 以后交谈时引用";
        pin.onclick = () => {
          chat.pin(index);
          toggleHistory(true);
        };
        history.append(pin);
      }
      history.scrollTop = history.scrollHeight;
    };
    recent.onclick = () => toggleHistory(history.hidden);
    el<HTMLButtonElement>(".close").onclick = () => this.close();
    let pending = false;
    const visual = window.visualViewport;
    const fit = () => {
      host.style.height = (visual?.height ?? window.innerHeight) + "px";
      host.style.top = (visual?.offsetTop ?? 0) + "px";
    };
    visual?.addEventListener("resize", fit);
    visual?.addEventListener("scroll", fit);
    fit();
    this.render = () => {
      if (chat.phase === "closed") {
        visual?.removeEventListener("resize", fit);
        visual?.removeEventListener("scroll", fit);
        host.style.removeProperty("height");
        host.style.removeProperty("top");
        host.classList.remove("chatting");
        this.render = () => {};
        return;
      }
      const { phase } = chat;
      const waiting = phase === "waiting", walking = phase === "walking", busy = waiting || walking;
      const checking = phase === "checking", error = phase === "error";
      const offer = phase === "ready" && chat.proposal?.offer;
      const walk = phase === "ready" && chat.companyProposal;
      invite.hidden = !offer && !walk;
      form.hidden = !invite.hidden;
      if (walk) {
        const join = walk.type === "actor.follow";
        el(".accept").textContent = join ? "一起出发" : "确认道别";
        el(".decline").textContent = join ? "下次再约" : "继续同行";
        el(".invite-card b").textContent = (join ? "结伴同行" : "结束同行") + " · " + name;
        el(".invite-card time").textContent = join
          ? "现在出发 · " + clock(freeUntil(this.g.a, w.id)) + " 离队"
          : "现在道别";
        el(".invite-card div span").textContent = join
          ? "穿过校门或进屋时同伴会跟来，按 P 选择活动。"
          : "她会继续今天的日程。";
      }
      if (offer) {
        const slot=slotFor(offer);
        el(".accept").textContent=offer.operation?"确认"+operationLabel(offer):"接受邀约";
        el(".decline").textContent=offer.operation?"保持原约":"婉拒";
        el(".invite-card b").textContent = (offer.operation?operationLabel(offer)+" · ":"")+(this.g.a.player==="trainer" && offer.kind==="practice" ? "场边指导" : slot.title) + " · " + slot.location;
        el(".invite-card time").textContent = when(this.g.a.day, offer);
        el(".invite-card div span").textContent = this.g.a.player==="trainer" && offer.kind==="practice" ? "由学员跑圈，您在场边指导" : slot.note;
      }
      const options =
        !walk && !offer && phase === "ready" && chat.supportsInvites
          ? chat.planner
            ? planInvitations(this.g.a, w.id, "")
            : availableInvitations(this.g.a, w.id)
          : [];
      ideas.hidden = options.length === 0;
      ideas.replaceChildren();
      if (
        !walk &&
        !offer &&
        phase === "ready" &&
        chat.supportsCompany &&
        (this.g.companion(w.id) || !this.g.joinBlock(w.id))
      ) {
        const joined = !!this.g.companion(w.id);
        const chip = document.createElement("button");
        chip.type = "button";
        chip.textContent = joined ? "道别" : "邀请同行";
        chip.onclick = () => {
          input.value = joined ? "就到这里吧，你先回去忙吧。" : "跟我走吧，我想带你去一个地方。";
          toggleHistory(false);
          input.focus({ preventScroll: true });
          input.select();
        };
        ideas.hidden = false;
        ideas.append(chip);
      }
      for (const option of options) {
        const chip = document.createElement("button");
        const slot = slotFor(option);
        chip.type = "button";
        chip.textContent = this.g.a.player==="trainer" && option.kind==="practice" ? "场边指导" : slot.title;
        chip.title = summary(this.g.a.day, option);
        chip.onclick = () => {
          const date = option.day === this.g.a.day ? "今天" : option.day === this.g.a.day + 1 ? "明天" : "周"+"一二三四五六日"[(option.day-1)%7];
          input.value = ({
            practice: this.g.a.player==="trainer"?"放学后来训练场吧，我在场边帮你计时。":"放学后要不要一起去训练场合练？",
            picnic: date + "一起去滑梯公园野餐好吗？我来准备便当。",
            shopping: "今天一起去商店街逛逛吧？我们在晴见花铺门口见，怎么样？",
          } as Record<string,string>)[option.kind]??(date+"我们去"+slot.location+"，一起"+slot.title+"好吗？");
          toggleHistory(false);
          input.focus({ preventScroll: true });
          input.select();
        };
        ideas.append(chip);
      }
      this.lastSecond = chat.cooldown;
      if (pending && !waiting && !chat.lastText) input.value = "";
      pending = waiting;
      status.textContent = error ? "连接提示" : busy || checking ? chat.hint : "时间暂停";
      status.classList.toggle("busy", busy || checking);
      line.textContent = error ? chat.hint : (chat.history.at(-1)?.reply ?? original);
      line.classList.toggle("problem", error);
      line.scrollTop = 0;
      recent.disabled = !chat.history.length;
      input.readOnly = waiting;
      input.disabled = error && !chat.connected;
      submit.disabled = checking || !!this.lastSecond;
      submit.textContent = this.lastSecond ? this.lastSecond + "s" : waiting ? "取消" : walking
        ? "停下" : !chat.connected ? "重连" : chat.canRetry && input.value.trim() === chat.lastText ? "重试" : "发送";
      submit.classList.toggle("danger", busy);
      submit.classList.toggle("primary", !busy);
      hint.textContent = walk
        ? "等你确认。按 Esc 离开会保持原状。"
        : offer
          ? "接受后写入双方日程。按 Esc 离开不会预约。"
          : busy
            ? "可随时停止，按 Esc 结束交谈"
            : !chat.connected && error
              ? "按 Esc 返回日常互动"
              : chat.hint && !error
                ? chat.hint + "　·　按 Enter 继续交谈"
                : chat.history.length
                  ? "按 Enter 发送　·　按 Esc 结束交谈"
                  : "发送后会将对白、场景和相关回忆交给 AI。" +
                    (options.length ? "点选话题可填写邀约。" : "试试「" + suggestion + "」");
    };
    input.oninput = () => {
      if (chat.canRetry && !chat.cooldown) submit.textContent = input.value.trim() === chat.lastText ? "重试" : "发送";
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && (e.isComposing || e.keyCode === 229 ||
          chat.phase === "waiting" || chat.phase === "walking")) e.preventDefault();
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      toggleHistory(false);
      if (chat.phase === "waiting" || chat.phase === "walking") chat.interrupt();
      else if (!chat.connected) void chat.connect();
      else if (input.value.trim()) void chat.send(input.value);
      input.focus({ preventScroll: true });
    };
    void chat.open(w);
    input.focus({ preventScroll: true });
  }
}
