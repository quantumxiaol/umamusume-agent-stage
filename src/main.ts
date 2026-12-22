import assets from "virtual:tracen-assets";
import { actorURL } from "./art/actors";
import { Scenery, loadImage } from "./art/resources";
import { View } from "./art/view";
import { saveString } from "./game/archive";
import { bundle, saveKey } from "./game/life";
import { Campus } from "./game/simulation";
import { clamp, names, world, type Place } from "./game/world";
import { Hud } from "./ui/hud";
import { bindControls } from "./ui/input";
import { showLoading } from "./ui/loading";
import { Sound } from "./ui/sound";
import "./ui/game.css";

function loadProgress() {
  try {
    return localStorage.getItem(saveKey);
  } catch {
    return null;
  }
}

async function start() {
  const g = new Campus(loadProgress());
  const scenery = new Scenery();
  const root = document.documentElement.style;
  // CSS variables resolve relative URLs against the consuming stylesheet,
  // which lives under assets/ on Pages. Resolve once against the game URL.
  for (const key of ["icons", "bento"] as const)
    root.setProperty("--" + key, 'url("' + new URL(assets[key], document.baseURI).href + '")');
  const player = bundle(g.a.player, g.a.race, g.a.trainerProfile?.look);
  let portrait!: HTMLImageElement;
  await showLoading([
    async () => {
      portrait = await loadImage(actorURL(player));
      if (portrait.naturalWidth !== 320 || portrait.naturalHeight !== 256) throw Error("Invalid actor atlas");
    },
    async () => { await loadImage(assets.icons); },
    ...scenery.missing(g.zone),
  ]);

  const view = new View(g, scenery.picture, portrait);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false })!;
  document.querySelector("#game")!.replaceChildren(canvas);
  const hud = new Hud(g, view);
  const soundtrack = new Sound();
  const events = new AbortController();
  const { signal } = events;
  const step = bindControls(canvas, g, view, hud, soundtrack, signal);

  function resize() {
    view.resize(innerWidth, innerHeight);
    canvas.width = view.width;
    canvas.height = view.height;
  }
  resize();
  window.addEventListener("resize", resize, { signal });
  hud.onZoom = (d) => {
    view.zoom = d === 0 ? 1 : clamp(view.zoom + d * 0.125, 0.75, 1.5);
    resize();
  };
  g.onSave = (a) => localStorage.setItem(saveKey, saveString(a));
  g.onSound = (cue) => {
    if (!g.a.muted) soundtrack.cue(cue);
  };

  let last: number | undefined;
  let ready = g.zone;
  let guideReady = false;
  let approaching: Place | undefined;
  let request = 0;
  let loading = false;
  function schedule() {
    if (!document.hidden && !request && !loading && !signal.aborted)
      request = requestAnimationFrame(frame);
  }
  function draw(dt: number, scene = g.scene()) {
    view.paint(context, dt, scene.zone);
    hud.update(scene);
  }
  function frame(now: number) {
    request = 0;
    const dt = last === undefined ? 0 : Math.min((now - last) / 1000, 0.06);
    last = now;
    hud.talk.tick(dt);
    step(dt);
    soundtrack.tick(g.music && !g.a.muted);
    const scene = g.scene();
    const { zone } = scene;
    const guide = g.page === "map" && !guideReady;
    if (ready !== zone || guide) {
      const jobs = scenery.missing(zone, guide);
      ready = zone;
      if (guide) guideReady = true;
      if (jobs.length) {
        loading = true;
        void showLoading(jobs, guide ? "学园地图" : names[zone.id]).then(() => {
          loading = false;
          last = undefined;
          draw(0);
          schedule();
        });
        return;
      }
    }
    // A planned walk gives us time to load the next room before reaching
    // its door. A failed speculative request will be retried on entry.
    const next = g.approach && "to" in g.approach ? g.approach.to : undefined;
    if (approaching !== next) {
      approaching = next;
      if (next) for (const load of scenery.missing(world[next])) void load().catch(() => {});
    }
    draw(dt, scene);
    schedule();
  }
  function suspend() {
    cancelAnimationFrame(request);
    request = 0;
    last = undefined;
    g.save();
  }
  document.addEventListener("visibilitychange", () => document.hidden ? suspend() : schedule(), { signal });
  window.addEventListener("pageshow", schedule, { signal });
  window.addEventListener("pagehide", (e) => {
    hud.talk.close(false);
    suspend();
    if (!e.persisted) events.abort();
  }, { signal });
  draw(0);
  schedule();
}

void start();
