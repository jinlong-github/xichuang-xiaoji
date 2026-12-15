import assert from "node:assert/strict";

async function route(page, name) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator('[data-page="' + name + '"]').waitFor({ state: "visible" });
}

export async function checkRenderingPerformance(page) {
  await page.locator(".dashboard-event-card").first().waitFor();
  assert.equal(await page.locator("#album .album-card").count(), 0);
  assert.equal(await page.locator("#planet > *").count(), 0);
  assert.equal(await page.locator("#online-games > *").count(), 0);
  assert.equal(await page.locator("#companions > *").count(), 0);
  assert.equal(await page.locator("#life-space > *").count(), 0);
  assert.equal(await page.locator(".page-art").count(), 0, "Hidden headings wait for navigation");
  const card = await page.locator(".dashboard-event-card").first().elementHandle();
  const chapterStable = await page.evaluate(() => {
    const chapter = document.querySelector("#chapter");
    const original = chapter.firstElementChild;
    const search = document.querySelector("#search");
    const value = search.value;
    search.value = "performance-regression-no-match";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const stable = original && original === chapter.firstElementChild;
    search.value = value;
    search.dispatchEvent(new Event("input", { bubbles: true }));
    return Boolean(stable && original === chapter.firstElementChild);
  });
  assert.equal(chapterStable, true, "Search must not rebuild the chapter");
  await route(page, "album");
  await page.locator("#album .album-card").first().waitFor();
  assert.equal(await page.locator(".page-art").count(), 1);
  await route(page, "planet");
  await page.locator("#planet .planet-dot").first().waitFor({ state: "attached" });
  assert.equal(await page.locator(".page-art").count(), 2);
  await route(page, "album");
  assert.equal(await page.locator(".page-art").count(), 2, "Reopening must not duplicate art");
  await route(page, "home");
  assert.equal(await card.evaluate(node => node.isConnected), true);
  await card.dispose();
  console.log("PASS: deferred album/planet rendering, stable recap and independent search");
}

export async function checkOffscreenClock(page) {
  const clock = page.locator(".love-clock");
  const seconds = clock.locator('[data-elapsed="seconds"]');
  await clock.scrollIntoViewIfNeeded();
  const initial = await seconds.innerText();
  await page.waitForFunction(value =>
    document.querySelector('.love-clock [data-elapsed="seconds"]').textContent !== value, initial);
  await page.locator("#memory-timeline").evaluate(node =>
    node.scrollIntoView({ block: "start", behavior: "instant" }));
  await clock.evaluate(node => new Promise(resolve => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(node);
  }));
  const writes = await seconds.evaluate(node => new Promise(resolve => {
    let count = 0;
    const observer = new MutationObserver(records => { count += records.length; });
    observer.observe(node, { childList: true });
    setTimeout(() => { observer.disconnect(); resolve(count); }, 4200);
  }));
  console.log("HOME_CLOCK_OFFSCREEN_WRITES", writes);
  assert.equal(writes, 0, "No clock writes while reading lower home content");
  const paused = await seconds.innerText();
  await clock.scrollIntoViewIfNeeded();
  await page.waitForFunction(value => {
    const start = Date.parse(document.querySelector("#encounter-start").dateTime);
    const actual = document.querySelector('.love-clock [data-elapsed="seconds"]').textContent;
    const expected = Math.floor((Date.now() - start) / 1000) % 60;
    return actual !== value && Number(actual) === expected;
  }, paused, { timeout: 1500 });
}
