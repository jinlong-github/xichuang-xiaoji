import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import { fixture, claim, member, people } from "../tests/access-fixtures.mjs";
import { handleApi } from "../server/router.js";

const modulePath = process.env.PREVIEW_BROWSER_MODULE;
if (!modulePath) throw new Error("Set PREVIEW_BROWSER_MODULE to Playwright index.mjs.");
const { chromium } = await import(pathToFileURL(modulePath).href);
const env = fixture();
await claim(env);
for (const role of ["longlong", "jingjing"]) await member(env, role);
// Only this loopback fixture resolves test browser identities. The API itself is not mocked.
env.resolveIdentity = req => people[req.headers.get("Cookie")?.match(/^testSeat=(\w+)$/)?.[1]];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const requests = [];
let origin;

async function serve(req, res) {
  const path = new URL(req.url, origin).pathname;
  if (path.startsWith("/api/")) {
    requests.push({ path, method: req.method, seat: req.headers.cookie });
    const input = new Request(origin + path, { method: req.method, headers: req.headers,
      ...(!["GET", "HEAD"].includes(req.method) ? { body: req, duplex: "half" } : {}) });
    const output = await handleApi(input, env);
    res.writeHead(output.status, Object.fromEntries(output.headers));
    return res.end(Buffer.from(await output.arrayBuffer()));
  }
  const name = path === "/" ? "index.html" : path.slice(1);
  if (!/^[a-z0-9./_-]+$/i.test(name) || !types[extname(name)]) return res.writeHead(404).end();
  try {
    const bytes = await readFile(new URL("../demo/" + name, import.meta.url));
    res.writeHead(200, { "Content-Type": types[extname(name)] }).end(bytes);
  } catch { res.writeHead(404).end(); }
}

const server = createServer((req, res) => serve(req, res).catch(() => res.destroy()));
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
origin = "http://127.0.0.1:" + server.address().port;
const link = (kind = "gomoku") => origin + "/?mode=account#game?tab=online&kind=" + kind;
const board = (page, kind) => page.locator('[data-kind="' + kind + '"] .online-cell');
const panel = (page, kind) => page.locator('[data-online-kind="' + kind + '"]');
const start = (page, kind) => panel(page, kind).locator("[data-online-start]");
const errors = [];
const browser = await chromium.launch();

async function open(seat, width) {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  if (seat) await context.addCookies([{ name: "testSeat", value: seat, url: origin }]);
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(link());
  await page.locator("#game-online-tab[aria-selected=true]").waitFor();
  if (seat) await panel(page, "gomoku").locator("[data-online-seat]").getByText(seat,
    { exact: false }).waitFor();
  return { context, page };
}

async function cell(page, kind, value, index) {
  const [name, content] = value;
  const grid = page.locator('[data-kind="' + kind + '"] .online-cell' +
    ':nth-child(' + (index + 1) + ')[' + name + '="' + content + '"]');
  await grid.waitFor({ timeout: 3500 });
}

async function playGomoku(a, b) {
  await start(a.page, "gomoku").click();
  await b.page.getByText("等待对方行动", { exact: true }).waitFor({ timeout: 3500 });
  assert.equal(await board(b.page, "gomoku").nth(112).getAttribute("aria-disabled"), "true");
  await board(b.page, "gomoku").nth(112).dispatchEvent("click");
  assert.equal(requests.some(r => r.method === "PUT" && r.seat === "testSeat=jingjing"), false);
  await board(a.page, "gomoku").nth(112).click();
  await cell(b.page, "gomoku", ["data-stone", 1], 112);
  await b.page.getByText("轮到你啦", { exact: true }).waitFor({ timeout: 3500 });
  await b.context.setOffline(true);
  await panel(b.page, "gomoku").locator("[data-online-refresh]").click();
  await panel(b.page, "gomoku").getByText("暂时无法同步，请重试。").waitFor();
  await b.context.setOffline(false);
  await panel(b.page, "gomoku").locator("[data-online-refresh]").click();
  await board(b.page, "gomoku").nth(113).click();
  await cell(a.page, "gomoku", ["data-stone", 2], 113);
  await a.page.reload();
  await cell(a.page, "gomoku", ["data-stone", 2], 113);
}

async function playJunqi(a, b) {
  await a.page.goto(link("junqi"));
  await b.page.goto(link("junqi"));
  await start(a.page, "junqi").click();
  await cell(b.page, "junqi", ["data-hidden-piece", "true"], 0);
  const data = await b.page.request.get(origin + "/api/room/game/junqi");
  assert.ok((await data.json()).match.game.board.board.every(piece =>
    !piece || Object.keys(piece).length === 1 && piece.faceUp === false));
  await board(a.page, "junqi").nth(0).click();
  await cell(b.page, "junqi", ["data-hidden-piece", "false"], 0);
  assert.equal(await b.page.locator(".online-toolbar select").inputValue(), "junqi");
  await a.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await a.page.locator("[data-online-share]").click();
  await a.page.getByText("对局链接已复制。").waitFor();
  assert.equal(await a.page.evaluate(() => navigator.clipboard.readText()), link("junqi"));
  assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}

try {
  const a = await open("longlong", 1440);
  const b = await open("jingjing", 390);
  const guest = await open(null, 320);
  await guest.page.locator("[data-online-login]:visible").waitFor();
  const denied = await guest.page.request.get(origin + "/api/room/game/gomoku");
  assert.equal(denied.status(), 401);
  await playGomoku(a, b);
  await playJunqi(a, b);
  assert.deepEqual(errors, []);
  console.log("PASS: isolated desktop/mobile browser sessions, server-side turn enforcement,");
  console.log("      reload/reconnect, Junqi fog-of-war, and guest denial");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
