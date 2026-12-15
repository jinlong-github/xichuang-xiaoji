import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

async function route(page, name) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator('[data-page="' + name + '"]').waitFor({ state: "visible" });
}

export async function checkRenderingPerformance(page) {
  await page.locator(".dashboard-event-card").first().waitFor();
  assert.equal(await page.locator("#album-list .album-card").count(), 0);
  assert.equal(await page.locator("#planet-view > *").count(), 0);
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
  await page.locator("#album-list .album-card").first().waitFor();
  assert.equal(await page.locator(".page-art").count(), 1);
  await route(page, "planet");
  await page.locator("#planet-view .planet-dot").first().waitFor({ state: "attached" });
  assert.equal(await page.locator(".page-art").count(), 2);
  await route(page, "album");
  assert.equal(await page.locator(".page-art").count(), 2, "Reopening must not duplicate art");
  await route(page, "home");
  assert.equal(await card.evaluate(node => node.isConnected), true);
  await card.dispose();
  console.log("PASS: deferred album/planet rendering, stable recap and independent search");
}

async function moveClock(page, target, visible) {
  const deadline = new AbortController();
  try {
    await Promise.race([
      page.locator(".love-clock").evaluate((clock, { target, visible }) =>
        new Promise(resolve => {
          const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting !== visible) return;
            observer.disconnect();
            resolve();
          });
          observer.observe(clock);
          document.querySelector(target).scrollIntoView({ block: "center", behavior: "instant" });
        }), { target, visible }),
      delay(5000, undefined, { signal: deadline.signal }).then(() => {
        throw Error("Clock viewport did not change while scrolling to " + target);
      })
    ]);
  } finally { deadline.abort(); }
}

async function readClock(seconds) {
  return seconds.evaluate(node => {
    const start = Date.parse(document.querySelector("#encounter-start").dateTime);
    return { actual: Number(node.textContent), expected: Math.floor((Date.now() - start) / 1000) % 60 };
  });
}

export async function checkOffscreenClock(browser, url) {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    try {
      // Pause before navigation so timers created by app startup use the same clock.
      const now = new Date("2027-01-01T00:00:00Z");
      await page.clock.install({ time: now });
      await page.clock.pauseAt(new Date(now.getTime() + 5000));
      await page.goto(url + "#album");
      await route(page, "home");
      const seconds = page.locator('.love-clock [data-elapsed="seconds"]');
      await moveClock(page, ".love-clock", true);
      const initial = await readClock(seconds);
      assert.equal(initial.actual, initial.expected, "Visible clock paints the current time");
      await page.clock.runFor(1000);
      const before = await readClock(seconds);
      assert.equal(before.actual, (initial.actual + 1) % 60, "Visible clock advances");

      await moveClock(page, "#memory-timeline", false);
      await seconds.evaluate(node => {
        window.testClockWrites = 0;
        new MutationObserver(records => { window.testClockWrites += records.length; })
          .observe(node, { childList: true });
      });
      await page.clock.runFor(4200);
      const writes = await page.evaluate(() => window.testClockWrites);
      assert.equal(writes, 0, "No clock writes while reading lower home content");
      assert.equal((await readClock(seconds)).actual, before.actual, "Offscreen clock remains paused");

      await moveClock(page, ".love-clock", true);
      const resumed = await readClock(seconds);
      assert.notEqual(resumed.actual, before.actual, "Returning replaces the paused value");
      assert.equal(resumed.actual, resumed.expected, "Returning restores the current time before the next tick");
      await page.clock.runFor(1000);
      const later = await readClock(seconds);
      assert.equal(later.actual, (resumed.actual + 1) % 60, "Timer restarts after returning");
      console.log("PASS: offscreen clock writes = 0, immediate catch-up and restart at " + width);
    } finally { await page.close(); }
  }
}
