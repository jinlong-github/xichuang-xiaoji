import assert from "node:assert/strict";
import { deal } from "../demo/arcade-model.js";

async function select(page, id) {
  await page.locator("#game-tab-" + id).click();
  const panel = page.locator("#game-panel-" + id);
  await panel.locator(".arcade").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  return panel;
}

async function checkPairs(page) {
  const panel = await select(page, "pairs");
  const cards = panel.locator(".arcade-cell");
  const day = (await panel.locator(".arcade-best").innerText()).slice(0, 10);
  const { cells } = deal("pairs", day);
  assert.equal(await panel.locator('[data-face="back"]').count(), 12);
  await cards.first().press("Enter");
  await cards.first().press("ArrowRight");
  assert.equal(await cards.nth(1).evaluate(el => el === document.activeElement), true);
  await select(page, "lights");
  await select(page, "pairs");
  assert.equal(await cards.first().getAttribute("data-face"), "open");
  for (const face of new Set(cells)) {
    if (face !== cells[0]) await cards.nth(cells.indexOf(face)).click();
    await cards.nth(cells.lastIndexOf(face)).click();
  }
  assert.equal(await panel.locator('[data-face="found"]').count(), 12);
  assert.match(await panel.locator(".arcade-status").innerText(), /6 : 0/);
}

async function solveLights(panel) {
  const hint = panel.locator(".arcade-actions button").first();
  for (let i = 0; i < 9 && await hint.isEnabled(); i++) {
    await hint.click();
    await panel.locator("[data-hint]").press("Space");
  }
  assert.equal(await panel.locator('[data-face="sun"]').count(), 9);
  assert.ok(await hint.isDisabled());
}

async function checkLights(page) {
  const panel = await select(page, "lights");
  await solveLights(panel);
  if (!page.url().startsWith("file:")) {
    const best = await panel.locator(".arcade-best").innerText();
    assert.match(best, /本机最佳|Device best/);
    await page.reload();
    await select(page, "lights");
    assert.equal(await panel.locator(".arcade-best").innerText(), best);
  }
}

async function checkSlider(page) {
  const panel = await select(page, "slide");
  const tiles = panel.locator(".arcade-cell");
  const layout = await tiles.allTextContents();
  const gap = layout.indexOf("");
  assert.ok(gap >= 0);
  const blocked = layout.findIndex((value, i) => i > 0 && value &&
    Math.abs(Math.floor(i / 3) - Math.floor(gap / 3)) + Math.abs(i % 3 - gap % 3) > 1);
  const tile = tiles.nth(blocked);
  await tile.click();
  assert.deepEqual(await tiles.allTextContents(), layout, "Non-adjacent tiles do not move");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await tile.evaluate(el => el === document.activeElement && el.tabIndex === 0), true,
    "Tab returns to the last focused tile even after a blocked move");
  await tiles.nth(gap % 3 === 0 ? gap + 1 : gap - 1).click();
  assert.notDeepEqual(await tiles.allTextContents(), layout);
  const actions = panel.locator(".arcade-actions button");
  await actions.nth(0).click();
  assert.deepEqual(await tiles.allTextContents(), layout);
  await actions.nth(1).click();
  assert.match(await panel.locator("h3").innerText(), /练习|Practice/);
  await actions.nth(2).click();
  assert.deepEqual(await tiles.allTextContents(), layout);
}

async function measure(page) {
  await page.waitForLoadState("networkidle");
  const stats = await page.evaluate(() => {
    const code = performance.getEntriesByType("resource").filter(r => /\.(js|css)$/.test(r.name));
    return { requests: code.length, bytes: code.reduce((n, r) => n + r.encodedBodySize, 0),
      eager: code.filter(r => /\/(junqi|photo|arcade)-[\w-]+\.css$/.test(r.name)).length };
  });
  console.log("GAME_ENTRY_CODE", JSON.stringify(stats));
  assert.equal(stats.eager, 0);
}

async function checkCompactHint(browser, url) {
  const page = await browser.newPage({ viewport: { width: 320, height: 350 }, hasTouch: true });
  try {
    await page.goto(url + "#game");
    const panel = await select(page, "lights");
    const hint = panel.getByRole("button", {name: "提示", exact: true});
    const board = panel.getByRole("group", {name: /小窗点灯/});
    const help = await board.getAttribute("aria-describedby");
    assert.match(await panel.locator("#" + help).innerText(), /方向键/);
    await hint.evaluate(button => button.scrollIntoView({ block: "start", behavior: "instant" }));
    await hint.tap();
    const target = panel.locator("[data-hint]");
    await target.waitFor();
    assert.ok(await target.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return button === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
    }), "Hint brings the keyboard focus to a fully visible tile in a short viewport");
    await page.keyboard.press("Space");
    assert.equal(await target.count(), 0);
    await hint.evaluate(button => button.scrollIntoView({ block: "start", behavior: "instant" }));
    await page.keyboard.press("Home");
    assert.ok(await board.locator("[tabindex='0']").evaluate(button => {
      const rect = button.getBoundingClientRect();
      return button === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
    }), "Board keyboard navigation brings the active cell into the viewport");
  } finally { await page.close(); }
}

async function checkLightsResult(page) {
  const panel = await select(page, "lights");
  const share = panel.getByRole("button", {name: "复制成绩"});
  assert.ok(!await share.isVisible());
  await page.clock.setFixedTime(new Date("2026-12-31T16:00:01Z"));
  await solveLights(panel);
  await share.tap();
  const summary = panel.locator(".arcade-share textarea");
  await summary.waitFor();
  assert.ok(await summary.evaluate(node =>
    node.readOnly && node.selectionEnd === node.value.length));
  assert.match(await summary.inputValue(), /^小窗点灯 · 2026-12-31（北京时间） · \d+ 步 · 使用了提示$/);
  await panel.getByRole("button", {name: "换一局"}).click();
  await solveLights(panel);
  assert.ok(!await share.isVisible());
  await panel.getByRole("button", {name: "今日题"}).click();
  assert.match(await panel.locator(".arcade-best").innerText(), /^2027-01-01/);
}

// A fixed legal path for the December 31 deal, using zero-based tile positions.
const decemberMoves = [6, 3, 4, 5, 8, 7, 4, 5, 2, 1, 0, 3, 6, 7, 4, 1, 0, 3, 6, 7, 8];

async function checkSlideResult(page) {
  await page.clock.setFixedTime(new Date("2026-12-31T15:59:59Z"));
  const panel = await select(page, "slide");
  const tiles = panel.locator(".arcade-cell");
  for (const tile of decemberMoves) await tiles.nth(tile).tap();
  assert.match(await panel.locator(".arcade-status").innerText(), /过关/);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true,
      value: { writeText: async value => { window.copiedResult = value; } } });
  });
  await panel.getByRole("button", {name: "复制成绩"}).tap();
  assert.equal(await page.evaluate(() => window.copiedResult),
    "数字归家 · 2026-12-31（北京时间） · 21 步");
  assert.equal(await panel.locator(".arcade-share textarea").isVisible(), false);
  assert.match(await panel.locator(".arcade-share [role=status]").innerText(), /已复制/);
}

export async function checkArcadeShare(browser, url) {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true });
  try {
    await page.clock.setFixedTime(new Date("2026-12-31T15:59:59Z"));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true,
        value: { writeText: async () => { throw new DOMException("Denied", "NotAllowedError"); } }
      });
    });
    await page.goto(url + "#game");
    await page.locator(".gomoku-point").first().waitFor();
    await checkLightsResult(page);
    await checkSlideResult(page);
    console.log("PASS: daily result, midnight, hint, blocked clipboard, practice exclusion");
  } finally { await page.close(); }
}

export async function checkYesterday(browser, url, width = 390) {
  const options = { viewport: { width, height: 640 }, hasTouch: width < 400 };
  const before = await browser.newPage(options);
  const after = await browser.newPage(options);
  const yesterday = new Date("2026-12-31T15:59:59Z");
  const today = new Date("2026-12-31T16:00:01Z");
  try {
    await before.clock.setFixedTime(yesterday);
    await after.clock.setFixedTime(today);
    await after.addInitScript(() => {
      const { getItem, setItem } = Storage.prototype;
      window.recordAccess = [];
      for (const game of ["lights", "slide"]) {
        localStorage.setItem("xichuang.arcade.v1." + game, '{"date":"2026-12-31","steps":1}');
      }
      Storage.prototype.getItem = function (key) {
        if (key.startsWith("xichuang.arcade.")) window.recordAccess.push("read");
        return getItem.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("xichuang.arcade.")) window.recordAccess.push("write");
        return setItem.call(this, key, value);
      };
      Object.defineProperty(navigator, "clipboard", { configurable: true,
        value: { writeText: async value => { window.yesterdayResult = value; } } });
    });
    await before.goto(url + "#game");
    await after.goto(url + "#game");
    assert.equal(await (await select(after, "pairs")).getByRole("button", { name: "补玩昨天" }).count(), 0);
    for (const id of ["lights", "slide"]) {
      const prior = await select(before, id);
      const previousDeal = await prior.locator(".arcade-cell").allTextContents();
      const panel = await select(after, id);
      const cells = panel.locator(".arcade-cell");
      assert.match(await panel.locator(".arcade-best").innerText(), /^2027-01-01/);
      const currentDeal = await cells.allTextContents();
      assert.notDeepEqual(currentDeal, previousDeal);
      await after.evaluate(() => { window.recordAccess.length = 0; });
      const replay = panel.getByRole("button", { name: "补玩昨天" });
      await replay.press("Enter");
      assert.deepEqual(await cells.allTextContents(), previousDeal);
      assert.match(await panel.locator(".arcade-best").innerText(), /^2026-12-31 .*不计入纪录$/);
      await after.clock.setFixedTime(new Date("2027-01-01T16:00:01Z"));
      await panel.getByRole("button", { name: "重来" }).click();
      assert.deepEqual(await cells.allTextContents(), previousDeal);
      if (id === "lights") await solveLights(panel);
      else for (const tile of decemberMoves) await cells.nth(tile).click();
      await panel.getByRole("button", { name: "复制成绩" }).click();
      const result = await after.evaluate(() => window.yesterdayResult);
      if (id === "lights") assert.match(result, /^小窗点灯 · 2026-12-31（北京时间） · \d+ 步 · 使用了提示$/);
      else assert.equal(result, "数字归家 · 2026-12-31（北京时间） · 21 步");
      assert.deepEqual(await after.evaluate(() => window.recordAccess), []);
      await after.clock.setFixedTime(today);
      await panel.getByRole("button", { name: "今日题" }).click();
      assert.deepEqual(await cells.allTextContents(), currentDeal);
      assert.match(await panel.locator(".arcade-best").innerText(), /^2027-01-01/);
    }
    console.log("PASS: replay yesterday's two deals across Beijing New Year, share without ranking");
  } finally {
    await after.close();
    await before.close();
  }
}

export async function checkCompactGamePicker(browser, url) {
  const page = await browser.newPage({ viewport: { width: 320, height: 350 }, hasTouch: true });
  try {
    await page.goto(url + "#game");
    const choice = page.locator("#game-tab-slide");
    await choice.tap();
    const board = page.locator('.arcade-board[data-kind="slide"]');
    const first = board.locator(".arcade-cell").first();
    await first.waitFor();
    assert.ok(await first.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight &&
        node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    }), "Touch selection should bring the board into the short viewport");
    const cells = board.locator(".arcade-cell");
    const initial = await cells.allTextContents();
    const gap = initial.indexOf("");
    await cells.nth(gap % 3 ? gap - 1 : gap + 1).tap();
    const inProgress = await cells.allTextContents();
    assert.notDeepEqual(inProgress, initial);

    const back = page.getByRole("button", { name: "换个游戏" });
    await back.tap();
    assert.ok(await choice.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
    }));
    await page.keyboard.press("Home");
    assert.equal(await page.locator("#game-tab-gomoku").getAttribute("aria-selected"), "true");
    await page.keyboard.press("End");
    assert.ok(await choice.evaluate(node => node === document.activeElement &&
      node.getBoundingClientRect().bottom <= innerHeight), "Arrow-based selection leaves focus on the menu");
    await choice.tap();
    assert.deepEqual(await cells.allTextContents(), inProgress, "Navigation must not reset the puzzle");
    assert.equal(await page.evaluate(() => location.hash), "#game");
    console.log("PASS: compact game picker, visible board, return, keyboard and retained puzzle");
  } finally { await page.close(); }
}

export async function checkArcade(browser, url) {
  await checkCompactGamePicker(browser, url);
  await checkCompactHint(browser, url);
  await checkArcadeShare(browser, url);
  await checkYesterday(browser, url);
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 400 });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      if (width === 1440) await page.addInitScript(() => {
        localStorage.setItem("xichuang-language", "en");
      });
      await page.goto(url + "#game");
      await page.locator(".gomoku-point").first().waitFor();
      if (width === 390) await measure(page);
      await checkPairs(page);
      await checkLights(page);
      await checkSlider(page);
      await page.locator("#game-tab-junqi").click();
      await page.locator(".junqi-cell").first().waitFor();
      await page.locator("#game-tab-photo").click();
      await page.locator("#game-panel-photo .panel").first().waitFor();
      assert.deepEqual(errors, []);
      console.log("PASS: local games at", width);
    } finally { await page.close(); }
  }
}
