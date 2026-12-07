import assert from "node:assert/strict";

const filmPath = "/assets/entrance-cinematic.png";

async function openDirect(page, url, route) {
  const requests = [];
  const record = request => requests.push(new URL(request.url()).pathname);
  page.on("request", record);
  await page.goto(url + "?mode=demo#" + route);
  await page.waitForFunction(async () => (await import("/access.js")).accessState().ready);
  await page.locator('[data-page="' + route + '"]').waitFor();
  await page.waitForLoadState("load");
  page.off("request", record);
  assert.equal(requests.filter(path => path === filmPath).length, 0);
  assert.equal(await page.locator("#love-entrance").count(), 0);
  const report = await page.evaluate(() => {
    const entries = performance.getEntriesByType("resource");
    return {
      resources: entries.length,
      transferred: entries.reduce((n, x) => n + x.transferSize, 0),
      decoded: entries.reduce((n, x) => n + x.decodedBodySize, 0),
      domNodes: document.querySelectorAll("*").length
    };
  });
  console.log("STARTUP " + route + " " + JSON.stringify(report));
}

export async function checkStartupPerformance(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const account = await context.newPage();
    await openDirect(account, url, "account");
    const lazy = ["chapter", "timeline", "online-games", "companions", "life-space", "planet"];
    for (const id of lazy) {
      assert.equal(await account.locator("#" + id + " > *").count(), 0, id);
    }
    await account.close();
    const page = await context.newPage();
    await openDirect(page, url, "album");
    await page.locator(".album-card").first().waitFor();
    await page.evaluate(() => { location.hash = "home"; });
    await page.locator("#entrance-replay").waitFor();
    const response = page.waitForResponse(value => new URL(value.url()).pathname === filmPath);
    await page.locator("#entrance-replay").click();
    await page.locator("#love-entrance[open]").waitFor();
    const bytes = (await (await response).body()).length;
    assert.ok(bytes > 0);
    console.log("PASS: direct routes skip cinematic asset; explicit replay loads " + bytes + " B");
  } finally {
    await context.close();
  }
}
