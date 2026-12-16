import assert from "node:assert/strict";

async function navigate(page, url) {
  await page.goto(url + "#planet");
  const stage = page.locator(".planet-stage");
  await stage.locator(".planet-dot").first().waitFor({ state: "attached" });
  await stage.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  return stage;
}

async function gesture(session, x, y, segments) {
  const at = (type, x, y) => session.send("Input.dispatchTouchEvent", {
    type, touchPoints: type === "touchEnd" ? [] : [{ x, y }]
  });
  await at("touchStart", x, y);
  for (const [dx, dy] of segments) {
    x += dx;
    y += dy;
    await at("touchMove", x, y);
  }
  await at("touchEnd", x, y);
}

const styles = stage => stage.locator(".planet-dot").evaluateAll(dots =>
  dots.map(dot => dot.style.cssText));
const waitForRotation = (page, prior) => page.waitForFunction(previous =>
  [...document.querySelectorAll(".planet-dot")].some((dot, i) => dot.style.cssText !== previous[i]),
prior);

export async function checkPlanetGestures(browser, url, touchWidth = 320) {
  const touch = await browser.newPage({
    viewport: { width: touchWidth, height: 520 }, hasTouch: true, isMobile: true
  });
  try {
    const stage = await navigate(touch, url);
    const rect = await stage.boundingBox();
    const start = await styles(stage);
    const scroll = await touch.evaluate(() => scrollY);
    const cdp = await touch.context().newCDPSession(touch);
    const x = rect.x + rect.width * .29;
    const y = rect.y + rect.height * .77;
    await gesture(cdp, x, y, Array.from({ length: 8 }, () => [14, 0]));
    await waitForRotation(touch, start);
    assert.equal(await touch.evaluate(() => scrollY), scroll, "Horizontal touch should still rotate");
    const turned = await styles(stage);
    await gesture(cdp, x, y, Array.from({ length: 10 }, () => [0, -14]));
    await touch.waitForFunction(previous => scrollY - previous >= 95, scroll);
    assert.deepEqual(await styles(stage), turned, "Vertical touch should scroll and not tilt the planet");
    assert.equal(await touch.locator("#reader[open]").count(), 0, "Swipes must not open the reader");
    await touch.locator(".planet-list-item").first().tap();
    await touch.locator("#reader[open]").waitFor();
  } finally { await touch.close(); }

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const stage = await navigate(desktop, url);
    const start = await styles(stage);
    const rect = await stage.boundingBox();
    const x = rect.x + rect.width * .3;
    const y = rect.y + rect.height * .7;
    await desktop.mouse.move(x, y);
    await desktop.mouse.down();
    await desktop.mouse.move(x, y - 90, { steps: 10 });
    await desktop.mouse.up();
    await waitForRotation(desktop, start);
    const turned = await styles(stage);
    await stage.press("ArrowRight");
    await waitForRotation(desktop, turned);
    assert.equal(await desktop.locator("#reader[open]").count(), 0);
  } finally { await desktop.close(); }
  console.log("PASS: planet touch paging, sideways rotation, mouse pitch, keyboard and reader");
}
