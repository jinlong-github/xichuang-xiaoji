import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createMarkdown } from "../demo/markdown.js";
import { checkEnlargedHeader } from "./header-browser.mjs";
import { checkDeskReturn } from "./desk-return-browser.mjs";
import { fixture, claim, invite, member, people } from "../tests/access-fixtures.mjs";
import { handleApi } from "../server/router.js";
import { buildTencentEntry } from "./build-tencent-entry.mjs";
import { staticSite } from "../tencent/static.js";
import { login, logout, resolveIdentity } from "../tencent/auth.js";
import { passwordHash } from "../tencent/password.js";

const modulePath = process.env.PREVIEW_BROWSER_MODULE;
if (!modulePath) throw new Error("Set PREVIEW_BROWSER_MODULE to Playwright index.mjs.");
const { chromium } = await import(pathToFileURL(modulePath).href);
const env = fixture();
await claim(env);
await member(env, "longlong");
const partnerInvite = await invite(env, "jingjing");
const password = "only-for-loopback-regression";
const salt = "local-test-salt";
const authSchema = new URL("../tencent/login-schema.sql", import.meta.url);
env.DB.database.exec(await readFile(authSchema, "utf8"));
const digest = await passwordHash(password, salt);
for (const key of ["longlong", "jingjing"]) {
  const { id, email } = people[key];
  env.DB.database.prepare("INSERT INTO login_accounts VALUES (?,?,?,?)")
    .run(id, email, salt, digest);
}
Object.assign(env, { resolveIdentity, login, logout });
const release = await mkdtemp(join(tmpdir(), "xichuang-accounts-"));
await buildTencentEntry(release);
const site = await staticSite(pathToFileURL(release + "/"));
const requests = [];
let origin;

async function serve(req, res) {
  const url = new URL(req.url, origin);
  const path = url.pathname;
  if (path.startsWith("/api/")) {
    requests.push({ path, method: req.method });
    const input = new Request(url, { method: req.method, headers: req.headers,
      ...(!["GET", "HEAD"].includes(req.method) ? { body: req, duplex: "half" } : {}) });
    const output = await handleApi(input, env);
    res.writeHead(output.status, Object.fromEntries(output.headers));
    return res.end(Buffer.from(await output.arrayBuffer()));
  }
  const output = await site(path, req.method, new Headers(req.headers));
  res.writeHead(output.status, Object.fromEntries(output.headers));
  return res.end(Buffer.from(await output.arrayBuffer()));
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

async function open(seat, width, kind = "gomoku") {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  await context.addInitScript(() => sessionStorage.setItem("xichuang-preview-mode-v1", "demo"));
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  // Even a forced demo query and old preview preference cannot simulate a production account.
  await page.goto(link(kind).replace("mode=account", "mode=demo"));
  await page.locator("#game-online-tab[aria-selected=true]").waitFor();
  const signIn = page.getByRole("link", { name: "登录并返回这局游戏" });
  await signIn.waitFor();
  assert.equal(await page.locator("#preview-banner").isVisible(), false);
  if (!seat) return { context, page };
  await signIn.click();
  await page.waitForURL("**/login.html?game=" + kind);
  await page.getByText("登录成功后会回到你打开的对局。").waitFor();
  assert.equal(await page.locator('link[href="/signin.css"]').count(), 1);
  assert.equal(await page.locator(".signin-card").evaluate(
    el => getComputedStyle(el).borderTopLeftRadius), "24px");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.getByLabel("邮箱").fill(people[seat].email);
  if (seat === "longlong") {
    await page.getByLabel("密码").fill("not-the-test-password");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.getByText("邮箱或密码错误。").waitFor();
  }
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL(link(kind));
  if (seat === "jingjing") await bindPartner(page, kind);
  await panel(page, kind).locator("[data-online-seat]").getByText(seat, { exact: false }).waitFor();
  const cookie = (await context.cookies()).find(cookie => cookie.name === "__Host-xichuang");
  assert.ok(cookie?.httpOnly && cookie?.secure && cookie?.sameSite === "Lax");
  return { context, page };
}

async function bindPartner(page, kind) {
  const bind = page.getByRole("link", { name: "接受邀请后返回棋局" });
  await bind.waitFor();
  assert.equal(await bind.getAttribute("href"), "#account?game=" + kind);
  await bind.click();
  await page.waitForURL(url => url.hash === "#account?game=" + kind);
  await page.reload();
  const field = page.getByLabel("邀请链接或邀请码");
  const accept = page.getByRole("button", { name: "接受邀请", exact: true });
  const screenshotDir = process.env.VISUAL_SCREENSHOT_DIR;
  if (screenshotDir) {
    await mkdir(screenshotDir, { recursive: true });
    await page.locator(".account-invitation").screenshot({
      path: join(screenshotDir, "online-binding-390.png"), animations: "disabled",
    });
  }
  const attempted = page.waitForResponse(response =>
    response.url().endsWith("/api/invites/accept"));
  await field.fill("A".repeat(43));
  await accept.click();
  assert.equal((await attempted).ok(), false);
  assert.ok(page.url().endsWith("#account?game=" + kind));
  // An invitation in the fragment is scrubbed without dropping the intended game.
  await page.goto(origin + "/#account?game=" + kind + "&invite=" + partnerInvite);
  await page.waitForFunction(token => document.querySelector('[name="invitation"]')?.value === token,
    partnerInvite);
  assert.ok(page.url().endsWith("#account?game=" + kind));
  await accept.click();
  await page.waitForURL(url => url.hash === "#game?tab=online&kind=" + kind);
  assert.equal(await page.locator(".online-toolbar select").inputValue(), kind);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("xichuang-pending-invite")), null);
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
  assert.equal(requests.filter(r => r.method === "PUT" &&
    r.path === "/api/room/game/gomoku").length, 1);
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
  const boardState = await b.page.evaluate(async () => {
    const response = await fetch("/api/room/game/junqi", { cache: "no-store" });
    if (!response.ok) throw Error("Unexpected game response: " + response.status);
    return (await response.json()).match.game.board.board;
  });
  assert.ok(boardState.every(piece =>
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

function zipEntries(bytes) {
  const entries = [];
  for (let cursor = 0; bytes.readUInt32LE(cursor) === 0x04034b50;) {
    const size = bytes.readUInt32LE(cursor + 18);
    const pathLength = bytes.readUInt16LE(cursor + 26);
    const extra = bytes.readUInt16LE(cursor + 28);
    const name = bytes.toString("utf8", cursor + 30, cursor + 30 + pathLength);
    const start = cursor + 30 + pathLength + extra;
    entries.push([name, bytes.subarray(start, start + size)]);
    cursor = start + size;
  }
  return entries;
}

async function checkDraftConflict(a, b) {
  const title = "Two editor regression";
  const savedText = "First member saved this";
  const draftText = "Second member kept this draft";
  const form = page => page.locator(".desk-form");
  const edit = async page => {
    await page.locator('[data-el="list"]').getByText(title, { exact: true }).click();
    await page.getByRole("button", { name: "编辑", exact: true }).click();
  };
  await a.page.goto(origin + "/#desk");
  await a.page.locator('[data-do="write"]').click();
  await form(a.page).locator('[name="title"]').fill(title);
  await form(a.page).locator('[name="mine"]').fill("First revision");
  await form(a.page).locator('[type="submit"]').click();
  const row = a.page.locator('[data-el="list"] button').filter({ hasText: title });
  await row.waitFor();
  await row.focus();
  const rowNode = await row.elementHandle();
  const reload = a.page.waitForResponse(response =>
    response.request().method() === "GET" && new URL(response.url()).pathname === "/api/notes");
  await a.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal((await reload).ok(), true);
  await a.page.waitForLoadState("networkidle");
  assert.equal(await rowNode.evaluate(node => node === document.activeElement), true,
    "Refreshing unchanged journal entries must preserve the focused row");
  await rowNode.dispose();
  await b.page.goto(origin + "/#desk");
  await edit(b.page);
  await edit(a.page);
  await form(b.page).locator('[name="mine"]').fill(draftText);
  const photo = Buffer.from(await b.page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const context = canvas.getContext("2d");
    context.fillStyle = "#e883a8";
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL("image/png").split(",")[1];
  }), "base64");
  await form(b.page).locator('[name="photo"]').setInputFiles({
    name: "memory.png", mimeType: "image/png", buffer: photo,
  });
  await form(a.page).locator('[name="mine"]').fill(savedText);
  const update = a.page.waitForResponse(res => res.request().method() === "PUT" &&
    new URL(res.url()).pathname.startsWith("/api/notes/"));
  await form(a.page).locator('[type="submit"]').click();
  assert.equal((await update).ok(), true);
  const stale = b.page.waitForResponse(res => res.request().method() === "PUT" &&
    new URL(res.url()).pathname.startsWith("/api/notes/"));
  await form(b.page).locator('[type="submit"]').click();
  assert.equal((await stale).status(), 409);
  await form(b.page).locator("[data-review-latest]").click();
  const latest = form(b.page).locator("[data-latest-source]");
  await latest.waitFor();
  assert.match(await latest.textContent(), new RegExp(savedText));
  assert.equal(await form(b.page).locator('[name="mine"]').inputValue(), draftText);
  assert.ok(await form(b.page).locator('[type="submit"]').isDisabled());
  const downloading = b.page.waitForEvent("download");
  await form(b.page).locator("[data-draft-zip]").click();
  const bytes = await readFile(await (await downloading).path());
  const entries = zipEntries(bytes);
  assert.equal(entries.length, 2);
  assert.match(entries.find(([name]) => name.endsWith(".md"))[1].toString(), new RegExp(draftText));
  assert.deepEqual(entries.find(([name]) => name.endsWith(".png"))[1], photo);
  assert.equal(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await b.page.setViewportSize({ width: 320, height: 844 });
  assert.equal(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  const screenshotDir = process.env.VISUAL_SCREENSHOT_DIR;
  if (screenshotDir) {
    await mkdir(screenshotDir, { recursive: true });
    await form(b.page).locator("[data-edit-conflict]").screenshot({
      path: join(screenshotDir, "desk-conflict-320.png"), animations: "disabled",
    });
  }
  const notes = await a.page.evaluate(async () => {
    const response = await fetch("/api/notes", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not verify the committed journal entry");
    return (await response.json()).notes;
  });
  const note = notes.find(note => note.source.includes(savedText));
  assert.ok(note && !note.source.includes(draftText) && note.assets.length === 0);
  console.log("PASS: concurrent journal editor, preserved draft/photo ZIP, no overwrite, 320/390px");
}


async function checkDeferredCatalogue(account) {
  const insert = env.DB.database.prepare("INSERT INTO access_notes VALUES (?,?,?,?,?,?,?,?,?,?)");
  const latestTitle = "Catalogue check newest";
  const now = Date.now();
  for (let index = 0; index < 200; index++) {
    const last = index === 199;
    const title = last ? latestTitle : "Catalogue check " + index;
    const source = createMarkdown({ title, date: last ? "2026-12-09" : "2024-04-01", body: last ? "![Sample](photos/sample.png)" : "Synthetic." });
    const { id } = people.longlong;
    insert.run("draft:catalogue-" + index, "catalogue-" + index + ".md", source, "{}",
      "seed-" + index, 0, id, id, now + index, now + index);
  }
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rduIAAAAASUVORK5CYII=", "base64");
  const key = "notes/catalogue/photo";
  env.DB.database.prepare("INSERT INTO access_photos (id,note_id,object_key,path,mime,size) VALUES (?,?,?,?,?,?)")
    .run("catalogue-photo", "draft:catalogue-199", key, "photos/sample.png", "image/png", image.length);
  await env.BUCKET.put(key, image);
  assert.equal(env.DB.database.prepare("SELECT count(*) AS total FROM access_notes").get().total, 201);

  const page = await account.context.newPage();
  const counts = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname === "/api/notes") counts.push(url.search);
  });
  const refocus = async () => {
    const result = page.waitForResponse(res => new URL(res.url()).pathname === "/api/session");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    assert.equal((await result).ok(), true);
  };
  try {
    await page.goto(link("gomoku"));
    await panel(page, "gomoku").locator("[data-online-seat]").getByText("longlong", { exact: false }).waitFor();
    await refocus();
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("#love-entrance").isVisible(), false);
    const duringGame = counts.length;
    await page.goto(origin + "/#account");
    await page.reload();
    await page.getByRole("link", { name: "退出登录" }).or(page.getByRole("button", { name: "退出登录" })).waitFor();
    await refocus();
    await page.waitForLoadState("networkidle");
    const duringAccount = counts.length - duringGame;
    const beforeAlbum = counts.length;
    await page.goto(origin + "/#album");
    const entry = page.locator('[data-page="album"]').getByText(latestTitle, { exact: true }).first();
    await entry.waitFor();
    assert.equal(counts.length - beforeAlbum, 6);
    assert.ok(counts.slice(beforeAlbum + 1).every(search => search.startsWith("?cursor=")));
    console.log("CATALOGUE_ROUTE_COUNTS", JSON.stringify({ game: duringGame, account: duringAccount, album: 6 }));
    assert.equal(duringGame, 0, "Game and focus must not load the catalogue");
    assert.equal(duringAccount, 0, "Account and focus must not load the catalogue");
    const homeCatalogue = page.waitForResponse(async response =>
      new URL(response.url()).pathname === "/api/notes" && response.ok() &&
      (await response.json()).nextCursor === null);
    await page.evaluate(() => { location.hash = "home"; });
    await page.locator('[data-page="home"]').waitFor();
    await homeCatalogue;
    await page.evaluate(() => { location.hash = "game?tab=online&kind=gomoku"; });
    await panel(page, "gomoku").locator("[data-online-seat]").getByText("longlong", { exact: false }).waitFor();
    const returning = counts.length;
    await refocus();
    await page.waitForLoadState("networkidle");
    assert.equal(counts.length, returning, "Previously mounted home must not reload on game focus");
    await page.evaluate(() => { location.hash = "account"; });
    await page.getByRole("button", { name: "退出登录" }).waitFor();
    await account.context.clearCookies();
    const changed = page.waitForResponse(res => new URL(res.url()).pathname === "/api/session");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    assert.equal((await (await changed).json()).canReadPrivate, false);
    await page.waitForFunction(title => !document.querySelector('[data-page="album"]').textContent.includes(title),
      latestTitle);
    assert.equal(counts.length, returning, "Clearing identity must not reload a hidden catalogue");
  } finally { await page.close(); }
}

try {
  const a = await open("longlong", 1440);
  const b = await open("jingjing", 390, "junqi");
  await b.page.goto(link("gomoku"));
  const guest = await open(null, 320);
  await guest.page.locator("[data-online-login]:visible").waitFor();
  assert.equal(await guest.page.locator("[data-online-login]").getAttribute("href"),
    "/login.html?game=gomoku");
  await guest.page.goto(origin + "/#account?game=gomoku");
  const signInToBind = guest.page.getByRole("link", { name: "登录并继续" });
  await signInToBind.click();
  await guest.page.waitForURL("**/login.html?bindGame=gomoku");
  await guest.page.getByText("登录后接受邀请，即可返回原棋局。").waitFor();
  assert.equal(await guest.page.locator(".signin-back").getAttribute("href"), "/#account?game=gomoku");
  const denied = await guest.page.request.get(origin + "/api/room/game/gomoku");
  assert.equal(denied.status(), 401);
  await playGomoku(a, b);
  await playJunqi(a, b);
  await checkDraftConflict(a, b);
  const deskReader = await a.context.newPage();
  try { await checkDeskReturn(deskReader, origin + "/"); } finally { await deskReader.close(); }
  await checkDeferredCatalogue(a);
  await checkEnlargedHeader(browser, origin + "/");
  assert.deepEqual(errors, []);
  console.log("PASS: production bundle, real password sign-in, return to the match, two sessions,");
  console.log("      binding and return, reload/reconnect, Junqi fog-of-war, and guest denial");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  await rm(release, { recursive: true, force: true });
}
