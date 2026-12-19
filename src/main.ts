import Phaser from "phaser";
import { sheets } from "./art/scenery";
import { View } from "./art/view";
import { saveString } from "./game/archive";
import { actorURL } from "./art/actors";
import { bundle, saveKey } from "./game/life";
import { Campus } from "./game/simulation";
import { clamp } from "./game/world";
import { Hud } from "./ui/hud";
import { Sound } from "./ui/sound";
import "./ui/game.css";

function loadProgress() {
  try {
    return localStorage.getItem(saveKey);
  } catch {
    return null;
  }
}
const loading = document.querySelector("#loading small")!;
class Academy extends Phaser.Scene {
  private campus = new Campus(loadProgress());
  private view!: View;
  private hud!: Hud;
  private screen!: Phaser.Textures.CanvasTexture;
  private keys = new Set<string>();
  private soundtrack = new Sound();
  private eventsAbort = new AbortController();
  private failed = false;
  preload() {
    this.load.on("loaderror", () => {
      loading.textContent = "素材加载失败，请刷新重试。";
      this.failed = true;
    });
    this.load.on("progress", (fraction: number) => {
      if (!this.failed) loading.textContent = "正在准备春日校园 · " + Math.round(100 * fraction) + "%";
    });
    for (const id of sheets) this.load.image(id, "./scenery/" + id + ".webp");
    const { player, race } = this.campus.a;
    const key = bundle(player, race);
    this.load.image(key, actorURL(key));
  }
  create() {
    if (this.failed) return;
    const g = this.campus;
    this.view = new View(g, this.textures);
    this.hud = new Hud(g, this.view);
    this.screen = this.textures.createCanvas("world", 1, 1)!;
    this.add.image(0, 0, "world").setOrigin(0);
    const resize = () => {
      this.view.resize(innerWidth, innerHeight);
      this.scale.resize(this.view.width, this.view.height);
      this.screen.setSize(this.view.width, this.view.height);
    };
    resize();
    const signal = this.eventsAbort.signal;
    window.addEventListener("resize", resize, { signal });
    this.hud.onZoom = (d) => {
      this.view.zoom = d === 0 ? 1 : clamp(this.view.zoom + d * 0.125, 0.75, 1.5);
      resize();
    };
    let warned = false;
    g.onSave = (a) => {
      try {
        localStorage.setItem(saveKey, saveString(a));
      } catch {
        if (!warned) g.toast("无法保存，请检查浏览器存储权限。");
        warned = true;
      }
    };
    g.onSound = (cue) => {
      if (!g.a.muted) this.soundtrack.cue(cue);
    };
    const canvas = this.game.canvas;
    const pick = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return this.view.locate(
        ((e.clientX - r.left) * this.view.width) / r.width,
        ((e.clientY - r.top) * this.view.height) / r.height,
      );
    };
    document.addEventListener("pointerdown", () => this.soundtrack.unlock(), { signal, capture: true });
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (g.page || g.coaching || g.observing || e.button !== 0) return;
        const { p, target } = pick(e);
        g.moveTo(p, target);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        this.view.hover = pick(e).target;
        canvas.style.cursor = this.view.hover ? "pointer" : "crosshair";
      },
      { signal },
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (this.hud.talk.active) {
          if (!e.isComposing && e.key === "Escape") {
            e.preventDefault();
            this.hud.talk.close();
          }
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
        if (
          e.key !== "Escape" &&
          e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches("input, textarea, select"))
        )
          return;
        if (e.target instanceof HTMLButtonElement && ["Enter", " "].includes(e.key)) return;
        const key = e.key.toLowerCase();
        if ([" ", "arrowdown", "arrowup", "arrowleft", "arrowright"].includes(key)) e.preventDefault();
        if (e.repeat) return;
        this.soundtrack.unlock();
        if (!g.page) this.keys.add(key);
        this.hud.key(key);
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()), { signal });
    window.addEventListener("blur", () => this.keys.clear(), { signal });
    window.addEventListener("pagehide", () => {
      this.hud.talk.close(false);
      g.save();
    }, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) g.save();
      },
      { signal },
    );
    this.events.once("shutdown", () => {
      this.hud.talk.close(false);
      this.eventsAbort.abort();
    });
  }
  override update(_now: number, ms: number) {
    if (this.failed) return;
    const g = this.campus;
    if (g.page || g.observing || g.coaching) this.keys.clear();
    const held = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    const dt = Math.min(ms / 1000, 0.06);
    this.hud.talk.tick(dt);
    g.tick(
      dt,
      held("d", "arrowright") - held("a", "arrowleft"),
      held("s", "arrowdown") - held("w", "arrowup"),
      this.keys.has("shift"),
    );
    this.soundtrack.tick(g.music && !g.a.muted);
    this.view.paint(this.screen.context, dt);
    this.hud.update();
  }
}
new Phaser.Game({
  type: Phaser.CANVAS,
  parent: "game",
  width: 840,
  height: 490,
  pixelArt: true,
  banner: false,
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false },
  scene: Academy,
});
