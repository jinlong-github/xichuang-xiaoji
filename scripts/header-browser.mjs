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

export async function checkEnlargedHeader(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 620 }, hasTouch: true, reducedMotion: "reduce"
  });
  try {
    await page.goto(url + "#account");
    await page.locator("#account-title").waitFor();
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    for (const width of [320, 390]) await checkHeaderGeometry(page, width);
    const appearance = page.locator(".display-trigger");
    await appearance.press("Enter");
    await page.locator(".display-panel").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".display-panel").waitFor({ state: "hidden" });
    await page.locator(".brand").press("Enter");
    await page.waitForURL("**/#home");
  } finally { await page.close(); }
}
