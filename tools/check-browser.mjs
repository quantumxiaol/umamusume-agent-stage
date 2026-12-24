// Test the production build under a Pages-style subdirectory on loopback.
// Use a fresh browser context per scenario. No gateway or external model.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const prefix = "/umamusume-agent-stage/";
const mime = { ".css": "text/css", ".js": "text/javascript", ".html": "text/html", ".png": "image/png", ".webp": "image/webp" };
const files = new Map();
for (const path of readdirSync("dist", { recursive: true })) {
  const type = mime[extname(path)];
  if (!type) continue;
  const raw = readFileSync(join("dist", path));
  const zip = !type.startsWith("image/");
  files.set(prefix + path, {
    data: zip ? gzipSync(raw) : raw,
    headers: {
      "content-type": type,
      "cache-control": path.endsWith(".html") ? "no-store" : "public, max-age=600",
      ...(zip ? { "content-encoding": "gzip" } : {}),
    },
  });
}
const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const file = files.get(path === prefix ? prefix + "index.html" : path);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, file.headers).end(file.data);
});
const errors = [];
const viewport = { width: 1280, height: 760 };
let browser, url;
async function freshPage(mockStage = false) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/content security policy/i.test(msg.text())) errors.push(msg.text());
  });
  page.on("response", (res) => {
    if (mockStage && res.url().startsWith(new URL("/api/stage/", url).href)) return;
    if (res.status() >= 400 || !res.url().startsWith(url)) errors.push(res.url());
  });
  return page;
}

async function benchmark() {
  const times = [];
  for (let trial = 1; trial <= 3; trial++) {
    const page = await freshPage();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: 60, downloadThroughput: 625000, uploadThroughput: 625000,
    });
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const hud = document.getElementById("hud");
        if (!hud || hud.hidden) return;
        observer.disconnect();
        requestAnimationFrame(() => performance.mark("game-visible"));
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => performance.getEntriesByName("game-visible").length, null, { timeout: 35000 });
    await page.waitForLoadState("networkidle");
    const result = await page.evaluate(() => {
      const entries = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")];
      return {
        ms: Math.round(performance.getEntriesByName("game-visible")[0].startTime),
        requests: entries.length,
        bytes: entries.reduce((n, entry) => n + entry.encodedBodySize, 0),
      };
    });
    console.log("Cold start", trial, result);
    times.push(result.ms);
    await page.close();
  }
  console.log("Median", times.sort((a, b) => a - b)[1], "ms");
}

async function campus() {
  const page = await freshPage();
  const scenes = [];
  const visible = (selector) => page.locator(selector).waitFor({ state: "visible" });
  const action = (name) => page.locator('[data-do="' + name + '"]').click();
  const key = (name) => page.keyboard.press(name);
  page.on("request", (req) => {
    const match = req.url().match(/\/assets\/scenery\/(\w+)-[0-9a-f]{12}\.webp$/);
    if (match) scenes.push(match[1]);
  });
  await page.goto(url);
  await visible("#hud");
  assert.deepEqual([...scenes].sort(), ["arcade", "fountain", "hall", "props", "stage", "trees"]);
  assert.match(await page.locator(".map.icon").evaluate((el) => getComputedStyle(el).backgroundImage), /\/assets\/ui\/icons-/);
  const width = () => page.locator("#game canvas").evaluate((el) => el.width);
  const initial = await width();
  await key("=");
  assert.ok(await width() < initial);
  await key("0");
  assert.equal(await width(), initial);
  await key("v");
  const search = page.locator(".student-filter");
  await search.fill("目白");
  await page.locator('.people-list [data-do="person/mejiro-mcqueen"]').click();
  await action("panel/memories");
  assert.equal(await search.inputValue(), "目白");
  await action("close");
  await key("j");
  await visible(".window.journal");
  await action("close");
  await key("m");
  await visible('.local canvas[width="720"]');
  assert.ok(scenes.includes("bridge"));
  await action("switchMap");
  await visible('.local canvas[width="800"]');
  await action("close");
  await key("v");
  await page.locator('.people-list [data-do="person/silence-suzuka"]').click();
  await action("panel/today");
  await action("observe/silence-suzuka");
  await visible("#watch");
  assert.match(await page.locator("#watch").textContent(), /主楼大厅/);
  await key("Escape");
  await page.locator("#watch").waitFor({ state: "hidden" });
  await key("c");
  await action("wear/silence-suzuka");
  await page.locator("#where").getByText("主楼大厅").waitFor();
  assert.ok(scenes.includes("lobby"));
  assert.equal(new Set(scenes).size, scenes.length);
  await key("Escape");
  await action("backup");
  const download = page.waitForEvent("download");
  await page.locator("[data-export]").click();
  await page.locator('input[type="file"]').setInputFiles(await (await download).path());
  await visible(".save-preview");
  await page.locator("[data-confirm]").click();
  await page.locator("#overlay").waitFor({ state: "hidden" });
  scenes.length = 0;
  await page.reload();
  await visible("#hud");
  assert.match(await page.locator("#where").textContent(), /主楼大厅/);
  assert.ok(scenes.includes("lobby") && !scenes.includes("hall") && !scenes.includes("fountain"));
  await key("v");
  await page.locator('.people-list [data-do="person/special-week"]').click();
  await action("observe/special-week");
  await visible("#watch");
  await action("clock");
  await page.locator('.clock-jump input').fill("22:45");
  await page.locator('.clock-jump [type="submit"]').click();
  await page.locator("#watch").getByText(/栗东寮 101 室/).waitFor();
  assert.ok(scenes.includes("residence"));
  assert.match(await page.locator("#where").textContent(), /栗东寮 101 室/);
  await key("Escape");
  await page.locator("#watch").waitFor({ state: "hidden" });
  assert.match(await page.locator("#where").textContent(), /主楼大厅/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector("#game canvas").width < 500);
  await page.close();
  console.log("Plaza, controls, directory, journal, maps, role, backup, restored lobby, follow, dorm and resize passed.");
}

async function stories() {
  const page = await freshPage();
  const act = (name) => page.locator('[data-do="' + name + '"]').click();
  const key = (name) => page.keyboard.press(name);
  const loaded = [];
  page.on("request", (req) => {
    if (/\/storybook-[^/]+\.js$/.test(req.url())) loaded.push(req.url());
  });
  const entry = "story/silence-suzuka";
  const meet = async () => {
    await key("v");
    await page.locator('.people-list [data-do="person/silence-suzuka"]').click();
    await act("seek");
    await page.locator(".dialogue").waitFor();
    assert.match(await page.locator(".dialogue .talk p").textContent(), /头上沾了花瓣/);
    assert.doesNotMatch(await page.locator(".dialogue .talk p").textContent(), /好感|指导|邀约/);
    await page.locator(".dialogue .encounter-notes").waitFor();
    await act(entry);
  };
  await page.goto(url);
  await page.locator("#hud").waitFor();
  await key("j");
  await page.getByRole("dialog", { name: "学园手帐" }).waitFor();
  // Seed only this private context with a late-game relationship. The story
  // itself is played via normal interactions and travel, without a debug API.
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem("tracen.spring.v1")));
  Object.assign(save, { place: "main_lobby", pos: { x: 32, y: 31 }, hearts: { "silence-suzuka": 100 } });
  await page.addInitScript((save) => {
    if (sessionStorage.seeded) return;
    localStorage.setItem("tracen.spring.v1", JSON.stringify(save));
    sessionStorage.seeded = "yes";
  }, save);
  await page.reload();
  await page.locator("#hud").waitFor();
  assert.equal(loaded.length, 0);
  await meet();
  await page.locator(".story-letter").waitFor();
  assert.equal(loaded.length, 1);
  await page.getByRole("button", { name: "翻开故事 1" }).click();
  await page.locator("[data-visit]").click();
  await page.locator("#where").getByText("训练场", { exact: true }).waitFor({ timeout: 30000 });
  await page.locator('[data-record="2"]').waitFor();
  assert.equal(await page.locator('[data-record]').count(), 3);
  await page.getByRole("button", { name: "先放松一下吧！" }).click();
  await act("seek/silence-suzuka");
  await page.locator("#where").getByText("主楼大厅").waitFor({ timeout: 30000 });
  await page.locator(".dialogue").waitFor();
  await act(entry);
  await page.getByRole("button", { name: "查看回应" }).click();
  assert.match(await page.locator(".story-letter").textContent(), /散散步/);
  await page.getByRole("button", { name: "收藏纪念册" }).click();
  await page.locator(".keepsake").waitFor();
  assert.equal(loaded.length, 1);
  await page.reload();
  await page.locator("#hud").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await key("j");
  await act("story");
  await page.getByRole("searchbox").fill("铃鹿");
  await page.locator("[data-gifts]").click();
  await page.locator(".collected .souvenir").waitFor();
  await act(entry);
  assert.match(await page.locator(".keepsake").textContent(), /草莓大福/);
  assert.match(await page.locator(".story-letter").textContent(), /故事 1.*故事 2.*回应.*故事 3.*故事 4/s);
  await act("story");
  await page.locator("[data-gifts][aria-pressed=true]").waitFor();
  assert.equal(await page.getByRole("searchbox").inputValue(), "铃鹿");
  await act(entry);
  await page.locator(".keepsake").waitFor();
  assert.equal(await page.locator(".story-original").count(), 0);
  assert.doesNotMatch(await page.locator(".stories").textContent(), /第\s*[七7]\s*话|新年|情人节|温泉旅行|501002101|いちご大福/);
  await page.locator(".stories .inside").evaluate((el) => { el.scrollTop = 0; });
  assert.ok(await page.locator(".stories .inside").evaluate((el) => el.scrollWidth <= el.clientWidth));
  if (process.argv.includes("--capture")) await page.screenshot({ path: "draft/story-phone.png" });
  await page.goto(url + "?debug=1");
  await page.locator("#hud").waitFor();
  await key("j");
  await act("story");
  await act(entry);
  await page.locator(".story-original summary").click();
  assert.match(await page.locator(".story-original").textContent(), /个人剧情 · 第 7 话.*41002007/s);
  assert.match(await page.locator(".story-original").textContent(), /501002101 · #19/);
  assert.match(await page.locator(".story-original").textContent(), /いちご大福/);
  await page.close();
  console.log("Lazy story, lobby encounter, walk, branching choice, keepsake, reload and phone layout passed.");
}

async function desk() {
  const page = await freshPage(true);
  const action = (op) => page.locator('[data-do="' + op + '"]').click();
  const key = (s) => page.keyboard.press(s);
  const capture = async (name) => {
    assert.ok(await page.locator(".window .inside").evaluate(el => el.scrollWidth <= el.clientWidth + 1), name);
    if (process.argv.includes("--capture")) await page.screenshot({ path: "draft/" + name + ".png" });
  };
  const calls = [];
  let service = "unconfigured", limit = true, held;
  await page.route("**/api/stage/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname.slice("/api/stage/".length);
    calls.push(req.method() + " " + path);
    if (path === "capabilities") return route.fulfill({
      status: service === "unconfigured" ? 503 : 200,
      json: service === "ready" ? { letter_reply: 1 } : {},
    });
    if (path === "letter") {
      if (limit) return route.fulfill({ status: 429, headers: { "Retry-After": "3" }, json: {} });
      if (held) await held.promise;
      return route.fulfill({ json: { text: "谢谢你的来信，花坛见！" } });
    }
    return route.abort();
  });
  await page.goto(url);
  await page.locator("#hud").waitFor();
  await key("j");
  const seed = await page.evaluate(() => JSON.parse(localStorage.getItem("tracen.spring.v1")));
  seed.hearts = { "silence-suzuka": 40 };
  await page.addInitScript(seed => {
    if (sessionStorage.desk) return;
    localStorage.setItem("tracen.spring.v1", JSON.stringify(seed));
    sessionStorage.desk = "yes";
  }, seed);
  await page.reload();
  await page.locator("#hud").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await key("c");
  await action("trainer-card");
  await page.locator(".trainer-card footer [data-do]").click();
  await page.locator(".wardrobe").waitFor();
  await action("trainer-card");
  await page.locator("[name=nickname]").fill("北原");
  await page.locator("[name=gender]").selectOption("female");
  await page.locator("[name=ageGroup]").selectOption("25-29");
  await page.locator("[name=bio]").fill("从府中来的田径社校友。喜欢在河堤散步，周末会带相机去看比赛。");
  await page.locator(".looks img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await page.locator("[value=trainer-woman]").check();
  for (const size of [viewport, { width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await capture(size.width === 390 ? "trainer-card" : "trainer-card-" + size.width);
  }
  await page.locator("[data-apply]").click();
  assert.match(await page.locator(".wardrobe .switch b").textContent(), /北原 · 女训练员/);
  const searchTrainer = async (grid) => {
    for (const [term, count] of [["经典", 0], ["女训练员", 1], ["北原", 1]]) {
      await page.locator(".student-filter").fill(term);
      assert.equal(await page.locator(grid + " button:visible").count(), count);
    }
  };
  await searchTrainer(".cast");
  await action("motions");
  const picker = page.getByLabel("预览角色");
  assert.equal(await picker.inputValue(), "trainer-woman");
  for (const [term, value] of [["经典", "trainer"], ["女训练员", "trainer-woman"]]) {
    await page.locator(".student-filter").fill(term);
    assert.equal(await picker.locator("option").count(), 1);
    assert.equal(await picker.inputValue(), value);
  }
  await page.locator(".student-filter").fill("");
  for (const id of ["trainer-woman", "trainer-man", "trainer", "hayakawa-tazuna"]) {
    await picker.selectOption(id);
    assert.equal(await page.locator(".poses figure").count(), 8);
    assert.equal(await page.locator(".gallery-looks button:visible").count(), 0);
    await page.locator(".poses img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
    if (id.startsWith("trainer-")) await capture(id + "-motions");
  }
  await picker.selectOption("silence-suzuka");
  assert.equal(await page.locator(".gallery-looks button:visible").count(), 2);
  await action("wardrobe");
  await action("wear/special-week");
  await page.locator("#overlay").waitFor({ state: "hidden" });
  await key("v");
  await searchTrainer(".people-list");
  await action("person/trainer");
  await page.locator(".person-head b").filter({ hasText: "北原" }).waitFor();
  assert.equal(await page.locator('[data-do="person/trainer"] small').textContent(), "三女神广场");
  assert.match(await page.locator(".person-head").textContent(), /三女神广场 · 待命/);
  await page.locator('.person-head [data-do="wear/trainer"]').click();
  await page.locator("#overlay").waitFor({ state: "hidden" });
  await key("j");
  assert.match(await page.locator(".journal .switch b").first().textContent(), /北原/);
  await action("team");
  await action("trainer-card");
  await page.locator(".trainer-card footer [data-do]").click();
  await page.locator(".career").waitFor();
  await action("trainer-card");
  await page.locator("[data-apply]").click();
  assert.match(await page.locator(".career").textContent(), /北原.*女 · 25–29 岁/);
  await capture("career");
  await key("j");
  await action("notes");
  await page.locator(".notes textarea").fill("私密文字<script>不可执行</script>");
  await page.locator("[data-write]").click();
  await page.locator("[data-toggle]").click();
  await page.getByText("收起上锁").click();
  assert.equal(await page.locator(".notes script").count(), 0);
  await action("journal");
  await action("mail");
  await page.locator("[data-compose] summary").click();
  await page.locator("select[name=peer]").selectOption("silence-suzuka");
  await page.locator("select[name=topic]").selectOption("日常问候");
  await page.locator(".mail textarea").fill("今天在花坛看到第一朵玫瑰开了。");
  await page.locator("[name=gift]").selectOption("rose");
  await capture("outgoing");
  await page.locator("[data-send]").click();
  await page.getByText(/今天的信已经寄出/).waitFor();
  await key("Escape");
  await action("clock");
  await page.locator('input[type="time"]').fill("23:59");
  await page.locator(".clock-jump button[type=submit]").click();
  await action("clock");
  await action("rate/20");
  await page.locator("#people.has-letter").waitFor();
  assert.deepEqual(calls, []); // Writing and delivery do not contact Stage.
  await key("j");
  for (service of ["unconfigured", "legacy"]) {
    const probe = page.waitForResponse("**/api/stage/capabilities");
    await action("mail");
    await (await probe).finished();
    assert.equal(await page.locator("[data-ai]").count(), 0);
    assert.doesNotMatch(await page.locator(".mail").textContent(), /消耗模型额度/);
    await action("journal");
  }
  const unreadSave = await page.evaluate(() => localStorage.getItem("tracen.spring.v1"));
  service = "ready";
  await action("mail");
  await page.locator("[data-ai]").click();
  await page.getByText(/3 秒后重试/).waitFor();
  await capture("letter-retry");
  assert.match(await page.locator(".mail").textContent(), /未读 1/);
  assert.ok(await page.locator("[data-ai]").isEnabled());
  await page.getByText("直接拆信（本地回信）").click();
  await page.getByText(/本地回信/, {exact: false}).first().waitFor();
  await capture("incoming");
  await page.locator("[data-echo='0']").click();
  await page.locator("[data-star]").click();
  await page.reload();
  await page.locator("#hud").waitFor();
  await key("j");
  await action("mail");
  await page.locator("[data-read]").click();
  assert.match(await page.locator(".mail").textContent(), /已回信/);
  assert.match(await page.locator(".mail").textContent(), /取消珍藏/);
  assert.deepEqual(calls, ["GET capabilities", "GET capabilities", "GET capabilities", "POST letter"]);

  // Retry on a fresh copy of the unopened envelope, then verify the AI reply survives a reload.
  await page.addInitScript(save => {
    if (sessionStorage.unread) return;
    localStorage.setItem("tracen.spring.v1", save);
    sessionStorage.unread = "yes";
  }, unreadSave);
  await page.reload();
  await page.locator("#hud").waitFor();
  await key("j");
  await action("mail");
  await page.locator("[data-ai]").click();
  await page.getByText(/3 秒后重试/).waitFor();
  limit = false;
  await page.locator("[data-ai]").click();
  await page.getByText("谢谢你的来信，花坛见！").waitFor();
  await page.reload();
  await page.locator("#hud").waitFor();
  await key("j");
  await action("mail");
  await page.locator("[data-read]").click();
  await page.getByText("谢谢你的来信，花坛见！").waitFor();
  assert.deepEqual(calls.slice(4), ["GET capabilities", "POST letter", "POST letter"]);
  // Hold the same kind of reply in flight while the player leaves the mailbox.
  for (const switchRole of [false, true]) {
    const before = calls.length;
    await page.evaluate(() => sessionStorage.removeItem("unread"));
    await page.reload();
    await page.locator("#hud").waitFor();
    await key("j");
    await action("mail");
    held = Promise.withResolvers();
    const posted = page.waitForRequest("**/api/stage/letter");
    await page.locator("[data-ai]").click();
    assert.equal((await posted).postDataJSON().sender, "训练员 · 北原");
    await key("Escape");
    await page.locator("#overlay").waitFor({ state: "hidden" });
    if (switchRole) {
      await key("c");
      await action("wear/special-week");
      await page.locator("#overlay").waitFor({ state: "hidden" });
    }
    await key("j");
    await action("mail");
    await page.locator(".mail").waitFor();
    if (!switchRole) {
      await page.getByText(/正在等回信/).waitFor();
      assert.ok(await page.locator("[data-ai]").isDisabled());
      assert.ok(await page.locator("[data-read]").isDisabled());
      assert.equal(await page.locator(".envelope button:visible").count(), 0);
      await capture("letter-pending");
      await page.locator("[data-compose] summary").click();
      await page.locator(".mail textarea").fill("写到一半的草稿");
    }
    held.resolve();
    await page.waitForFunction(() => localStorage.getItem("tracen.spring.v1").includes("谢谢你的来信，花坛见！"));
    if (switchRole) {
      assert.doesNotMatch(await page.locator(".mail").textContent(), /花坛见|拆开 AI 回信/);
      assert.match(await page.locator(".mail").textContent(), /未读 0/);
    } else {
      await page.getByText("拆开 AI 回信").waitFor();
      assert.equal(await page.locator(".mail textarea").inputValue(), "写到一半的草稿");
      assert.equal(await page.locator("[data-ai], [data-ai-info]").count(), 0);
    }
    await page.reload();
    await page.locator("#hud").waitFor();
    if (switchRole) {
      await key("c");
      await action("wear/trainer");
      await page.locator("#overlay").waitFor({ state: "hidden" });
    }
    await key("j");
    await action("mail");
    assert.match(await page.locator(".mail").textContent(), /未读 1/);
    await page.getByText("拆开 AI 回信").click();
    await page.getByText("谢谢你的来信，花坛见！").waitFor();
    assert.deepEqual(calls.slice(before), ["GET capabilities", "POST letter"]);
  }
  await page.close();
  console.log("Trainer navigation, look search, location, notes, 429, mail retry, pending replies, role switch and reload passed.");
}

async function retry() {
  const page = await freshPage();
  let attempts = 0, trees = 0;
  await page.route("**/assets/scenery/hall-*.webp", (route) =>
    ++attempts < 3 ? route.abort("failed") : route.continue());
  await page.route("**/assets/scenery/trees-*.webp", (route) => {
    trees++;
    return route.continue();
  });
  await page.goto(url);
  await page.locator("#loading button").click();
  await page.locator("#hud").waitFor();
  assert.equal(attempts, 3);
  assert.equal(trees, 1);
  await page.close();
  console.log("Automatic retry, manual retry and retained assets passed.");
}

try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = "http://127.0.0.1:" + server.address().port + prefix;
  browser = await chromium.launch();
  if (process.argv.includes("--bench")) await benchmark();
  else {
    await campus();
    await stories();
    await desk();
    await retry();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
  if (errors.length) console.error(errors);
}
