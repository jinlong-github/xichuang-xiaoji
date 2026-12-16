import assert from "node:assert/strict";
import { checkPlanetGestures } from "./planet-gesture-browser.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkVisual } from "./visual-browser.mjs";
import { checkRenderingPerformance, checkOffscreenClock } from "./performance-browser.mjs";
import { checkStartupPerformance } from "./startup-browser.mjs";
import { checkLife } from "./life-browser.mjs";
import { checkDates, seedLegacyDate } from "./date-browser.mjs";
import { checkCoupleWorkflows } from "./couple-workflow-browser.mjs";
import { checkMailbox } from "./mail-browser.mjs";
import { checkGallery } from "./gallery-browser.mjs";
import { checkDeskReturn } from "./desk-return-browser.mjs";
import { checkRouteEntries } from "./route-entry-browser.mjs";
import { checkReaderPhoto } from "./reader-photo-browser.mjs";
import { checkAnniversaryCard } from "./anniversary-browser.mjs";
import { checkHeartPreference } from "./rose-browser.mjs";

const modulePath = process.env.PREVIEW_BROWSER_MODULE;
if (!modulePath) throw new Error("Set PREVIEW_BROWSER_MODULE to Playwright index.mjs");
const { chromium } = await import(pathToFileURL(modulePath).href);
const root = fileURLToPath(new URL("../demo/", import.meta.url));
const calls = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const guest = { authenticated: false, user: null, canWrite: false, canAdmin: false,
  canReadPrivate: false, permissions: {} };

async function serve(request, response) {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path.startsWith("/api/")) {
    calls.push(path);
    const value = path === "/api/session" ? guest : path === "/api/notes" ? { notes: [] } : {};
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(value));
    return;
  }
  const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
  if (!file.startsWith(resolve(root) + sep) || !types[extname(file)]) {
    response.writeHead(404).end(); return;
  }
  try {
    const bytes = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] });
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
}

const server = createServer((req, res) => { serve(req, res).catch(() => res.destroy()); });
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const errors = [];
function watch(page) {
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
}

async function ready(page, slot = "longlong") {
  await page.waitForFunction(async expected => {
    const { accessState } = await import("/access.js");
    return accessState().ready && accessState().user?.id === "preview:" + expected;
  }, slot);
}

async function route(page, name) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator('[data-page="' + name + '"]').waitFor({ state: "visible" });
}

async function call(page, path, method = "GET", body = undefined) {
  return page.evaluate(async ({ path, method, body }) => {
    const { apiFetch } = await import("/access.js");
    return apiFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  }, { path, method, body });
}

async function noOverflow(page) {
  assert.equal(await page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth + 1), true);
}

async function checkHome(page) {
  await page.goto(url);
  await page.locator("#love-entrance[open] .entrance-enter").waitFor();
  await page.locator(".entrance-enter").click();
  await page.locator("#love-entrance").waitFor({ state: "hidden" });
  await ready(page);
  await page.locator("#preview-banner").waitFor();
  await noOverflow(page);
  console.log("PASS: no-login entry and explicit entrance");
}

async function checkTextRecovery(page) {
  const form = page.locator(".desk-form");
  await page.locator('[data-do="write"]').click();
  await form.locator('[name="title"]').fill("Unsaved draft");
  await form.locator('[name="mine"]').fill("Resume without publication");
  await form.locator('[name="published"]').check();
  await page.reload();
  await ready(page);
  await page.locator(".desk-recovery summary").click();
  await page.locator(".desk-recovery button").first().click();
  assert.equal(await form.locator('[name="title"]').inputValue(), "Unsaved draft");
  assert.equal(await form.locator('[name="published"]').isChecked(), false);
}

async function checkNotes(page) {
  await route(page, "desk");
  await checkTextRecovery(page);
  const form = page.locator(".desk-form");
  await form.locator('[name="title"]').fill("Preview memory");
  await form.locator('[name="mine"]').fill("A note stored only in this browser.");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const context = canvas.getContext("2d");
    context.fillStyle = "#d97b9b";
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const pixel = Buffer.from(png, "base64");
  await form.locator('[name="photo"]').setInputFiles({
    name: "preview.png", mimeType: "image/png", buffer: pixel });
  await form.locator('[type="submit"]').click();
  await page.locator('[data-el="list"]').getByText("Preview memory", { exact: true }).waitFor();
  await page.reload();
  await ready(page);
  await page.locator('[data-el="list"]').getByText("Preview memory", { exact: true }).waitFor();
  assert.equal(await page.locator('[data-do="legacy"]').isVisible(), false);
  await route(page, "planet");
  await page.locator(".planet-list").getByText("Preview memory", { exact: true }).waitFor();
  const dot = page.locator('.planet-dot[aria-label="Preview memory"]');
  await dot.waitFor({ state: "attached" });
  for (let i = 0; i < 12 && !await dot.isVisible(); i++) {
    await page.locator('[data-rotate="1"]').click();
  }
  assert.equal(await dot.isVisible(), true, "Rotate the stored memory to the front");
  const photo = dot.locator("img");
  await photo.waitFor();
  assert.match(await photo.getAttribute("src"), /^blob:/);
  await photo.evaluate(async image => {
    image.loading = "eager";
    await image.decode();
    if (image.naturalWidth !== 16) throw new Error("Stored preview photo did not decode");
  });
  await noOverflow(page);
  console.log("PASS: photo note, persistence, planet thumbnail");
}

async function checkRoom(page, partner) {
  await route(page, "room");
  const wish = await call(page, "/api/room/wishes", "POST", { title: "Preview wish" });
  await call(page, "/api/room/letters", "POST",
    { title: "Preview letter", message: "A local test letter" });
  await call(page, "/api/room/pet", "PUT", { action: "feed", revision: null });
  await call(page, "/api/room/signal", "PUT", { kind: "hug", revision: null });
  await partner.goto(url + "#room");
  await ready(partner);
  await partner.locator("#preview-role").selectOption("jingjing");
  await ready(partner, "jingjing");
  await partner.locator("#room-mail-tab").click();
  const other = await call(partner, "/api/room/wishes");
  assert.equal(other.wishes[0].id, wish.wish.id);
  await partner.locator("[data-letter-inbox]").getByText("Preview letter").waitFor();
  await partner.locator("#room-companions-tab").click();
  await partner.waitForFunction(() =>
    document.querySelector("[data-signal-received]")?.textContent.includes("给你抱抱"));
  assert.equal(await partner.locator("[data-pet-count]").textContent(), "1");
  await noOverflow(partner);
  console.log("PASS: two roles share IndexedDB wishes, letters, pet and signals");
}

async function checkGames(page, partner) {
  const path = "/api/room/game/gomoku";
  const start = await call(page, path, "PUT", { action: "start", revision: null });
  const placed = await call(page, path, "PUT",
    { action: "place", index: 112, revision: start.match.revision });
  await call(partner, path, "PUT",
    { action: "place", index: 113, revision: placed.match.revision });
  await route(page, "game");
  await page.locator("#game-online-tab").click();
  await page.waitForFunction(() => {
    const cells = document.querySelectorAll('[data-kind="gomoku"] .online-cell');
    return cells[112]?.dataset.stone === "1" && cells[113]?.dataset.stone === "2";
  });
  assert.equal(await page.locator('[data-kind="junqi"] .online-cell').count(), 0);
  const junqi = "/api/room/game/junqi";
  const next = await call(page, junqi, "PUT", { action: "start", revision: null });
  assert.ok(next.match.game.board.board.every(piece => !Object.hasOwn(piece, "kind")));
  await page.locator(".online-toolbar select").selectOption("junqi");
  await page.waitForFunction(() => document.querySelectorAll(
    '[data-kind="junqi"] .online-cell[data-hidden-piece="true"]').length === 50);
  await noOverflow(page);
  console.log("PASS: two chess types share local turns and masked board");
}

async function checkAccount() {
  const account = await context.newPage();
  watch(account);
  await account.goto(url + "?mode=account#account");
  await account.waitForFunction(async () => {
    const { accessState } = await import("/access.js");
    return accessState().ready && !accessState().authenticated;
  });
  assert.equal(await account.locator("#preview-banner").isVisible(), false);
  assert.ok(calls.includes("/api/session"));
  console.log("PASS: account mode retains the API boundary");
  await account.close();
}

try {
  await checkStartupPerformance(browser, url);
  await checkOffscreenClock(browser, url);
  await checkPlanetGestures(browser, url);
  const page = await context.newPage();
  const partner = await context.newPage();
  watch(page); watch(partner);
  await seedLegacyDate(page, url);
  await checkHome(page);
  await checkRenderingPerformance(page);
  await checkHeartPreference(page);
  await checkNotes(page);
  await checkRoom(page, partner);
  await checkLife(page, partner);
  await checkDates(page, partner);
  await checkGames(page, partner);
  await checkVisual(page);
  await checkCoupleWorkflows(browser, url);
  await checkMailbox(browser, url);
  await checkRouteEntries(browser, url);
  await checkGallery(browser, url);
  const deskReader = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  try { await checkDeskReturn(deskReader, url); } finally { await deskReader.close(); }
  await checkReaderPhoto(browser, url);
  await checkAnniversaryCard(browser, url);
  assert.deepEqual(calls, [], "Preview must never send an API request");
  await checkAccount();
  assert.deepEqual(errors, []);
  console.log("PASS: no real API traffic in preview, no browser exceptions");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

await import("./online-browser.mjs");
