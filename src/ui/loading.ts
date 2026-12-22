import { prepare, type Load } from "../art/resources";

export async function showLoading(jobs: Load[], destination?: string) {
  const panel = document.querySelector<HTMLElement>("#loading")!;
  const status = panel.querySelector("small")!;
  const retry = panel.querySelector("button")!;
  const hud = document.querySelector<HTMLElement>("#hud")!;
  const overlay = document.querySelector<HTMLElement>("#overlay")!;
  const wasInert = hud.inert;
  hud.inert = overlay.inert = true;
  panel.hidden = false;
  panel.classList.toggle("travel", !!destination);
  const label = destination ? "正在前往" + destination : "正在准备春日校园";
  await prepare(jobs, (n, total) => {
    status.textContent = label + " · " + Math.round(100 * n / total) + "%";
  }, () => new Promise<void>((resolve) => {
    status.textContent = "有素材未能加载，请检查网络后重试。";
    retry.hidden = false;
    retry.onclick = () => {
      retry.hidden = true;
      retry.onclick = null;
      resolve();
    };
    retry.focus();
  }));
  panel.hidden = true;
  hud.inert = wasInert;
  overlay.inert = false;
}
