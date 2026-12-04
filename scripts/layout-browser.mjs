import assert from "node:assert/strict";
import { join } from "node:path";

async function go(page, hash, view) {
  await page.evaluate(value => { location.hash = value; }, hash);
  await page.locator('[data-page="' + view + '"]').waitFor();
}

export async function checkHeaderLayout(page, width) {
  const result = await page.evaluate(() => {
    const header = document.querySelector(".masthead-inner");
    const rect = header.getBoundingClientRect();
    const role = document.querySelector("#preview-role").getBoundingClientRect();
    const settings = document.querySelector("#account-entry").getBoundingClientRect();
    const nav = document.querySelector(".primary-nav");
    return { height: rect.height, roleVisible: role.width > 0,
      contained: role.left >= rect.left && settings.right <= rect.right + 1,
      navCount: nav.querySelectorAll("a").length,
      sidebar: getComputedStyle(document.querySelector(".site-sidebar")).position === "fixed",
      separated: document.querySelector("main").getBoundingClientRect().left >=
        document.querySelector(".site-sidebar").getBoundingClientRect().right - 1,
      shortcutsFirst: Boolean(document.querySelector(".feature-cards")
        .compareDocumentPosition(document.querySelector("#together-today")) & 4),
      overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.ok(result.roleVisible && result.contained, "Header actions fit at " + width);
  assert.ok(result.height < 160, "Header should be compact at " + width);
  assert.equal(result.navCount, 12);
  assert.equal(result.sidebar, width >= 1120);
  if (result.sidebar) assert.equal(result.separated, true);
  assert.equal(result.shortcutsFirst, true);
  assert.equal(result.overflow, false);
}

async function selected(page, id, panel) {
  await page.locator("#" + panel).waitFor();
  assert.equal(await page.locator("#" + id).getAttribute("aria-selected"), "true");
  const count = await page.locator('[data-workspace-panel]:visible').count();
  assert.equal(count, 1, "Only the active workspace panel should be visible");
}

async function capture(page, id, width, folder) {
  if (!folder) return;
  await page.locator("#" + id).screenshot({
    path: join(folder, id + "-" + width + ".png"), animations: "disabled"
  });
}

async function room(page, width, folder) {
  await go(page, "room?tab=decor", "room");
  await selected(page, "room-decor-tab", "decor-studio");
  await capture(page, "decor-studio", width, folder);
  await page.locator("#room-decor-tab").press("ArrowRight");
  await selected(page, "room-companions-tab", "companions");
  await capture(page, "companions", width, folder);
  await page.locator("#room-mail-tab").click();
  await selected(page, "room-mail-tab", "room-demo");
  const title = page.locator('[data-wish-form] [name="title"]');
  await title.fill("Unsaved layout QA");
  await page.locator("#room-decor-tab").click();
  await page.locator("#room-mail-tab").click();
  assert.equal(await title.inputValue(), "Unsaved layout QA");
  await title.fill("");
  await capture(page, "room-demo", width, folder);
  await page.locator("#room-life-tab").click();
  await selected(page, "room-life-tab", "life-space");
  assert.equal(await page.locator('[data-view="room-life"]').getAttribute("aria-current"), "page");
  await capture(page, "life-space", width, folder);
}

async function games(page, width, folder) {
  await go(page, "game?tab=online", "game");
  await selected(page, "game-online-tab", "game-online-panel");
  const match = page.locator('[data-kind="gomoku"] .online-cell');
  await page.locator(".online-toolbar select").selectOption("gomoku");
  await page.waitForFunction(() => document.querySelectorAll(
    '[data-kind="gomoku"] .online-cell[data-stone="1"]').length > 0);
  const before = await match.evaluateAll(items => items.map(item => item.dataset.stone));
  await page.locator("#game-local-tab").click();
  await selected(page, "game-local-tab", "game-local-panel");
  await capture(page, "game-local-panel", width, folder);
  await page.locator("#game-online-tab").click();
  await selected(page, "game-online-tab", "game-online-panel");
  assert.deepEqual(await match.evaluateAll(items => items.map(item => item.dataset.stone)), before);
  await capture(page, "game-online-panel", width, folder);
}

export async function checkWorkspaceLayout(page, width, folder) {
  await room(page, width, folder);
  await games(page, width, folder);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true);
  console.log("PASS: compact workspaces, keyboard tabs, draft and chess retention at " + width);
}
