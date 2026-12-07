import assert from "node:assert/strict";
import { join } from "node:path";
import { checkDashboardCards, decodeMedia } from "./timeline-media-browser.mjs";

async function go(page, hash) {
  await page.evaluate(value => { location.hash = value; }, hash);
  await page.waitForFunction(value => location.hash === "#" + value, hash);
}

export async function checkPhotoDashboard(page) {
  await go(page, "home");
  await page.locator("#home-dashboard").waitFor();
  const portrait = page.locator(".hero-portrait img");
  assert.equal(await portrait.evaluate(async image => {
    await image.decode();
    return image.naturalWidth;
  }), 480);
  await page.waitForFunction(() => document.querySelectorAll(".dashboard-photo").length === 4);
  const dates = await page.locator(".dashboard-event-date").evaluateAll(times =>
    times.map(time => time.dateTime));
  assert.equal(dates.length, 3);
  assert.deepEqual(dates, [...dates].sort());
  const room = page.locator("#home-dashboard .world-art image");
  const width = await room.evaluate(async element => {
    const image = new Image();
    image.src = element.getAttribute("href");
    await image.decode();
    return image.naturalWidth;
  });
  assert.equal(width, 320);
  await page.waitForFunction(() =>
    document.querySelector("[data-dashboard-pet-level]").textContent === "1");
  assert.equal(await page.locator(".dashboard-pet img").evaluate(async image => {
    await image.decode();
    return image.naturalWidth;
  }), 155);
  await page.locator(".dashboard-event-card").first().click();
  await page.locator("#reader[open]").waitFor();
  await page.locator(".reader-close").click();
  await page.locator("#reader").waitFor({ state: "hidden" });
  const light = page.locator("#home-dashboard .world-light");
  const before = await light.getAttribute("aria-pressed");
  await light.click();
  assert.notEqual(await light.getAttribute("aria-pressed"), before);
  await light.click();
  console.log("PASS: actual photographic assets, live dashboard, reader and room lighting");
}

export async function checkPhotoLayout(page, width, folder) {
  const result = await page.locator("#home-dashboard").evaluate(root => {
    const sidebar = document.querySelector(".site-sidebar");
    const cards = [...root.children].map(child => child.getBoundingClientRect());
    const main = document.querySelector("main").getBoundingClientRect();
    const portrait = document.querySelector(".hero-portrait").getBoundingClientRect();
    return { desktop: getComputedStyle(sidebar).position === "fixed",
      columns: cards[0].top === cards[2].top ? 3 : cards[0].top === cards[1].top ? 2 : 1,
      inMain: portrait.left >= main.left - 1 && portrait.right <= main.right + 1,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.equal(result.desktop, width >= 1120);
  assert.equal(result.columns, width > 1328 ? 3 : width > 768 ? 2 : 1);
  assert.equal(result.inMain, true);
  assert.equal(result.overflow, false);
  await decodeMedia(page, ".dashboard-event-photo img");
  await checkDashboardCards(page);
  if (folder) {
    await page.locator(".dashboard-story").screenshot({
      path: join(folder, "home-timeline-" + width + ".png"), animations: "disabled"
    });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: join(folder, "photo-home-" + width + ".png"),
      animations: "disabled" });
  }
  console.log("PASS: photo dashboard and sidebar layout at " + width);
}
