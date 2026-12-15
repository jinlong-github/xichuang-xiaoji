import assert from "node:assert/strict";

const routes = [
  ["album", ".album-card"],
  ["planet", ".planet-list-item"],
  ["game", "#game-tab-gomoku"]
];

async function checkHeading(page, route, content) {
  await page.locator(content).first().waitFor();
  const metrics = await page.locator("#" + route + "-title").evaluate(async heading => {
    // Let the browser complete its fragment scroll and paint the mounted section.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { top, bottom } = heading.getBoundingClientRect();
    return { top, bottom, height: innerHeight, scroll: scrollY };
  });
  assert.ok(metrics.top >= 0 && metrics.bottom <= metrics.height && metrics.scroll <= 1,
    route + " should show its heading without a fragment jump: " + JSON.stringify(metrics));
}

async function checkEntry(page, url, route, content) {
  await page.goto("about:blank");
  await page.goto(url + "#" + route);
  await checkHeading(page, route, content);
  await page.locator("#account-entry").click();
  await page.locator("#account-title").waitFor();
  await page.locator('.primary-nav a[data-view="' + route + '"]').click();
  await checkHeading(page, route, content);
}

export async function checkRouteEntries(browser, url) {
  for (const [width, height] of [[320, 350], [390, 540], [1440, 900]]) {
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: width <= 390, reducedMotion: "reduce"
    });
    try {
      for (const [route, content] of routes) await checkEntry(page, url, route, content);
    } finally { await page.close(); }
  }
  console.log("PASS: album, memory planet and games show their titles at entry");
}
