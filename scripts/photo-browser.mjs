import assert from "node:assert/strict";
import { join } from "node:path";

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
  assert.deepEqual(await page.locator(".dashboard-event").evaluateAll(rows =>
    rows.map(row => row.dataset.side)), ["left", "right", "left"]);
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
  const events = await page.locator(".dashboard-event-card").evaluateAll(cards =>
    cards.map(card => {
      const rect = card.getBoundingClientRect();
      const photo = card.querySelector("img")?.getBoundingClientRect();
      const copy = card.querySelector(".dashboard-event-copy").getBoundingClientRect();
      return { width: rect.width, photoFirst: !photo || photo.bottom <= copy.top + 1,
        textOnly: card.dataset.media === "text", hasPhoto: !!photo,
        placeholder: !!card.querySelector(".memory-placeholder") };
    }));
  assert.ok(events.length);
  for (const event of events) {
    assert.ok(event.width <= 12 * 16 + 1 && event.photoFirst);
    if (event.textOnly) assert.ok(!event.hasPhoto && !event.placeholder);
  }
  if (folder) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: join(folder, "photo-home-" + width + ".png"),
      animations: "disabled" });
  }
  console.log("PASS: photo dashboard and sidebar layout at " + width);
}
