import { activities, bookingToday, promisedPractice } from "../game/invitations";
import { clock, roster } from "../game/life";
import { clockSpeeds, type Campus } from "../game/simulation";

export const speedLabel = (speed: number) => (speed ? "×" + speed : "暂停");

export function clockPanel(g: Campus, day: string) {
  const a = g.a;
  const now = Math.floor(a.minute);
  const heading = `
    <div class="clock-face">
      <span class="icon ${now < 1110 ? "sun" : "moon"}"></span>
      <span>${day}</span><time>${clock(now)}</time>
    </div>`;
  if (g.lap) return heading + "<p>跑圈计时期间使用正常流速，结束计时后可调速或快进。</p>";

  const rates = clockSpeeds.map(
    (speed) => `
    <button type="button" data-do="rate/${speed}" aria-pressed="${speed === g.speed}">${speedLabel(speed)}</button>`,
  );
  const flow = `
    <h2>时间流速</h2>
    <div class="clock-rates">${rates.join("")}</div>
    <p>暂停后仍可走动，上课、自习等活动照常耗时。</p>`;
  if (now === 1439) return heading + flow + "<p>今天已到最后一分钟。</p>";

  const practice = promisedPractice(a);
  const booking = bookingToday(a);
  const slot = practice ? activities.practice : booking && activities[booking.kind];
  const partner = practice?.id ?? booking?.id;
  const next = g.nextStop;
  const deadline = slot && slot.end > now ? slot.end : 0;
  const appointment =
    slot && partner && deadline
      ? `<p class="clock-date">${roster[partner]} · ${slot.title}　${clock(slot.start)}–${clock(slot.end)}</p>`
      : "";
  const target = next?.at ?? (slot && slot.start > now ? slot.start : Math.min(now + 30, 1439));
  const presets = [
    [now + 30, "+30分"],
    [720, "中午"],
    [900, "练习"],
    [1080, "傍晚"],
    [1330, "回寮"],
  ] as const;
  return (
    heading +
    flow +
    `
    <h2>今日快进</h2>
    ${next ? `<p class="clock-date">下一站　${clock(next.at)} · ${next.label}</p>` : ""}
    ${appointment}
    <form class="clock-jump" data-deadline="${deadline}">
      <div class="clock-presets">${presets
        .map(
          ([minute, label]) => `
        <button type="button" data-minute="${minute}" ${minute <= now || minute >= 1440 ? "disabled" : ""}>
          ${label}<small>${minute >= 1440 ? "明天" : clock(minute)}</small>
        </button>`,
        )
        .join("")}</div>
      <div class="clock-target">
        <input type="time" aria-label="快进目标时间" required min="${clock(now + 1)}" max="23:59" value="${clock(target)}">
        <button type="submit" class="primary">确认快进</button>
      </div>
      <p role="status"></p>
    </form>`
  );
}

export function bindClock(overlay: HTMLElement, g: Campus) {
  const form = overlay.querySelector<HTMLFormElement>(".clock-jump");
  if (!form) return;
  const time = form.querySelector("input")!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const hint = form.querySelector("p")!;
  const presets = form.querySelectorAll<HTMLButtonElement>("[data-minute]");
  const deadline = Number(form.dataset.deadline);
  const minute = () => time.valueAsNumber / 60000;
  const update = () => {
    for (const b of presets) b.setAttribute("aria-pressed", String(Number(b.dataset.minute) === minute()));
    submit.disabled = !time.validity.valid;
    const missed = deadline > 0 && minute() >= deadline;
    hint.classList.toggle("danger", missed || submit.disabled);
    if (submit.disabled) hint.textContent = "请选择今天 " + time.min + " 至 23:59 之间的时间。";
    else if (missed) hint.textContent = "快进到这个时间会错过今天的约定，保存后无法撤回。";
    else hint.textContent = "快进会同步全校日程并保存进度，无法倒退时间。";
  };
  for (const b of presets) {
    b.onclick = () => {
      time.value = clock(Number(b.dataset.minute));
      update();
    };
  }
  time.oninput = update;
  form.onsubmit = (event) => {
    event.preventDefault();
    if (time.validity.valid) g.waitUntil(minute());
  };
  update();
}
