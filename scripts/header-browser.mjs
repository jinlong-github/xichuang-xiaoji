import assert from "node:assert/strict";

async function checkHeaderGeometry(page, width) {
  await page.setViewportSize({ width, height: 620 });
  const metrics = await page.locator(".masthead-inner").evaluate(header => {
    const { left, right, width, height } = header.querySelector(".brand").getBoundingClientRect();
    const nav = header.querySelector(".primary-nav").getBoundingClientRect();
    const actions = header.querySelector(".header-actions").getBoundingClientRect();
    return {
      target: width >= 44 && height >= 44 && left >= 0 && right <= innerWidth,
      navAfterActions: nav.top >= actions.bottom,
      overflow: document.documentElement.scrollWidth > innerWidth
    };
  });
  assert.deepEqual(metrics, { target: true, navAfterActions: true, overflow: false },
    "Large text must not crowd out the home link at " + width + "px");
}

async function checkDisplayScroll(page, { width, height, scale, sheet }) {
  await page.setViewportSize({ width, height });
  await page.evaluate(value => { document.documentElement.style.fontSize = value + "%"; }, scale);
  const trigger = page.locator(".display-trigger");
  const panel = page.locator(".display-panel");
  await trigger.press("Enter");
  await panel.waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  const fits = await panel.evaluate(el => {
    const { top, bottom } = el.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight && el.scrollHeight > el.clientHeight;
  });
  assert.ok(fits, "Mobile appearance settings should scroll inside the visible viewport");
  assert.equal(await panel.getAttribute("data-sheet"), String(sheet));
  const language = panel.locator('select[name="language"]');
  await language.focus();
  assert.ok(await language.evaluate(el => {
    const { top, bottom } = el.getBoundingClientRect();
    const box = el.closest(".display-panel").getBoundingClientRect();
    return top >= box.top && bottom <= box.bottom;
  }), "Keyboard focus brings the language selector into view");
  await language.selectOption("en");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await language.selectOption("zh-CN");
  if (sheet) await panel.getByRole("button", { name: "关闭设置" }).click();
  else await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.ok(await trigger.evaluate(el => el === document.activeElement));
}

export async function checkEnlargedHeader(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 620 }, hasTouch: true, reducedMotion: "reduce"
  });
  try {
    await page.goto(url + "#account");
    await page.locator("#account-title").waitFor();
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    for (const width of [320, 390]) await checkHeaderGeometry(page, width);
    await checkDisplayScroll(page, { width: 320, height: 350, scale: 100, sheet: false });
    await checkDisplayScroll(page, { width: 390, height: 640, scale: 200, sheet: false });
    await checkDisplayScroll(page, { width: 320, height: 350, scale: 200, sheet: true });
    await page.locator(".brand").press("Enter");
    await page.waitForURL("**/#home");
  } finally { await page.close(); }
}
