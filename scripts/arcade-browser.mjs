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

async function checkLights(page) {
  const panel = await select(page, "lights");
  const hint = panel.locator(".arcade-actions button").first();
  for (let i = 0; i < 9 && await hint.isEnabled(); i++) {
    await hint.click();
    await panel.locator("[data-hint]").press("Space");
  }
  assert.equal(await panel.locator('[data-face="sun"]').count(), 9);
  assert.ok(await hint.isDisabled());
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

export async function checkArcade(browser, url) {
  await checkCompactHint(browser, url);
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
