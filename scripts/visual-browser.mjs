import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { checkWorkspaceLayout, checkHeaderLayout, checkChapterStrip } from "./layout-browser.mjs";
import { checkPhotoDashboard, checkPhotoLayout } from "./photo-browser.mjs";
import { checkRecapBreakpoints, decodeMedia } from "./timeline-media-browser.mjs";
import { checkRoseStyle } from "./rose-browser.mjs";

async function go(page, name) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator('[data-page="' + name + '"]').waitFor();
}

async function waitAxis(page, minimum = 1) {
  await page.waitForFunction(count => document.querySelectorAll(".axis-entry").length >= count,
    minimum);
}

async function geometry(page, desktop) {
  const result = await page.evaluate(wide => {
    const axis = document.querySelector(".memory-axis");
    const base = axis.getBoundingClientRect();
    const spine = getComputedStyle(axis, "::before");
    const center = base.left + parseFloat(spine.left);
    const errors = [];
    const rows = [...axis.querySelectorAll(".axis-entry")];
    const last = new Map();
    for (const [i, row] of rows.entries()) {
      const rect = row.getBoundingClientRect();
      const card = row.querySelector(".axis-memory").getBoundingClientRect();
      const node = row.querySelector(".axis-node").getBoundingClientRect();
      const join = getComputedStyle(row, "::before");
      const x0 = rect.left + parseFloat(join.left);
      const x1 = x0 + parseFloat(join.width);
      const left = wide && i % 2 === 0;
      const side = left ? "left" : "right";
      if (row.dataset.side !== (i % 2 ? "right" : "left")) errors.push("alternation " + i);
      if (Math.abs(node.left + node.width / 2 - center) > 1.5) errors.push("spine " + i);
      if (left ? card.right >= center : card.left <= center) errors.push("card side " + i);
      if (Math.abs((left ? x0 : x1) - (left ? card.right : card.left)) > 2) {
        errors.push("connector card end " + i);
      }
      if (Math.abs((left ? x1 : x0) - center) > 2) errors.push("connector node " + i);
      if (last.has(side) && card.top < last.get(side) - 1) errors.push("overlap " + i);
      last.set(side, card.bottom);
    }
    if (parseFloat(spine.height) < 100) errors.push("missing continuous line");
    if (document.documentElement.scrollWidth > innerWidth + 1) errors.push("page overflow");
    return { errors, count: rows.length };
  }, desktop);
  assert.ok(result.count >= 1);
  assert.deepEqual(result.errors, []);
}

async function checkTimelineCards(page, expectPhoto = true) {
  const cards = await page.locator(".axis-memory").evaluateAll(items => items.map(card => {
    const rect = card.getBoundingClientRect();
    const copy = card.querySelector(".axis-copy").getBoundingClientRect();
    const frame = card.querySelector(".axis-photo")?.getBoundingClientRect();
    const media = card.querySelector(".axis-photo > img, .axis-photo > .memory-placeholder");
    const image = media?.getBoundingClientRect();
    return { media: card.dataset.media, width: rect.width, height: rect.height,
      photoFirst: !frame || frame.bottom <= copy.top + 1,
      ratio: frame ? frame.width / frame.height : null,
      fits: frame && image && Math.abs(frame.width - image.width) < 1 &&
        Math.abs(frame.height - image.height) < 1 && Math.abs(frame.top - image.top) < 1 &&
        Math.abs(frame.left - image.left) < 1,
      noPhoto: !frame, noPlaceholder: !card.querySelector(".memory-placeholder") };
  }));
  assert.ok(cards.length);
  for (const card of cards) {
    assert.ok(card.width <= 18 * 16 + 1 && card.height <= 420,
      "Full timeline card must stay compact: " + JSON.stringify(card));
    if (card.media === "photo") {
      assert.ok(card.photoFirst && !card.noPhoto && card.fits, JSON.stringify(card));
      assert.ok(Math.abs(card.ratio - 4 / 3) < .04, "Actual photo keeps its 4:3 frame");
    } else {
      assert.equal(card.media, "text");
      assert.ok(card.noPhoto && card.noPlaceholder, "Text notes have no artificial photo");
      assert.ok(card.width <= 16 * 16 + 1);
    }
  }
  assert.ok(cards.some(card => card.media === (expectPhoto ? "photo" : "text")));
}

async function addTimelineRecords(page) {
  await page.evaluate(async () => {
    const { apiFetch } = await import("/access.js");
    const { createMarkdown } = await import("/markdown.js");
    for (const [id, date, time] of [
      ["one", "2026-10-02", "10:00"], ["two", "2026-10-02", "20:00"],
      ["three", "2026-11-30", "12:00"]
    ]) {
      const title = "Timeline QA " + id;
      const form = new FormData();
      const source = createMarkdown({ title, date, time, body: "Visual regression note." });
      form.append("note", JSON.stringify({ path: id + ".md", source, assets: [] }));
      await apiFetch("/api/notes/" + encodeURIComponent("draft:visual-" + id),
        { method: "PUT", body: form });
    }
  });
}

async function dates(page) {
  return page.locator(".axis-meta time").evaluateAll(nodes => nodes.map(node => node.dateTime));
}

async function checkTimelineFilters(page) {
  await page.locator("#search").fill("Ｔｉｍｅｌｉｎｅ QA");
  await page.locator("#timeline-year").selectOption("2026");
  await page.locator("#timeline-media").selectOption("text");
  assert.equal(await page.locator(".axis-entry").count(), 3);
  await page.locator('[data-layout="cards"]').click();
  assert.equal(await page.locator(".moment-letter").count(), 3);
  assert.equal(await page.locator(".moment-image").count(), 0);
  await page.locator("#timeline-media").selectOption("photos");
  await page.locator(".timeline-empty").waitFor();
  await page.locator(".timeline-filters button").click();
  assert.equal(await page.locator("#search").inputValue(), "");
  assert.equal(await page.locator("#story-order").inputValue(), "newest");
  assert.equal(await page.locator("#axis-source").inputValue(), "personal");
  await page.locator('[data-layout="axis"]').click();
}

export async function checkCompactTimelineFilters(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 540 }, hasTouch: true, reducedMotion: "reduce"
  });
  try {
    await page.goto(url + "#memory-timeline");
    const first = page.locator(".axis-entry").first();
    await first.waitFor();
    await page.waitForFunction(() => scrollY > 400 &&
      document.querySelector("#timeline-title").getBoundingClientRect().top < 160);
    const filter = page.locator(".timeline-advanced");
    assert.equal(await filter.evaluate(node => node.open), false);
    assert.ok(await first.evaluate(node => node.getBoundingClientRect().top < innerHeight),
      "Collapsed filters leave the first result in the short viewport");

    const search = page.locator("#search");
    const title = await first.locator(".axis-title").textContent();
    const year = (await first.locator(".axis-meta time").getAttribute("datetime")).slice(0, 4);
    await search.fill(title);
    assert.equal(await page.locator(".axis-entry").count(), 1);
    const summary = filter.locator("summary");
    // Keyboard and touch both operate the same disclosure button.
    await summary.press("Enter");
    await page.locator("#timeline-year").selectOption(year);
    await page.locator("#timeline-media").selectOption("text");
    await page.locator("#story-order").selectOption("newest");
    await page.locator(".timeline-empty").waitFor();
    const count = filter.locator(".timeline-filter-count");
    assert.equal(await count.textContent(), "3 项已设置");
    await summary.tap();
    assert.equal(await filter.evaluate(node => node.open), false);
    assert.ok(await count.isVisible());
    await summary.tap();
    await filter.locator(".timeline-filters button").click();
    assert.equal(await search.inputValue(), "");
    assert.equal(await page.locator("#story-order").inputValue(), "newest");
    assert.equal(await count.textContent(), "1 项已设置");
    assert.ok(await search.evaluate(node => node === document.activeElement));
    assert.ok(await page.locator(".axis-entry").count() > 1);
    console.log("PASS: compact timeline, search, touch and keyboard filters without changing sort semantics");
  } finally { await page.close(); }
}

async function checkOrdering(page) {
  await page.locator("#axis-source").selectOption("personal");
  await page.waitForFunction(() => document.querySelectorAll(".axis-month").length >= 2);
  await page.locator("#story-order").selectOption("oldest");
  const ascending = await dates(page);
  assert.ok(ascending.length >= 3);
  assert.deepEqual(ascending, [...ascending].sort());
  await page.locator("#story-order").selectOption("newest");
  assert.deepEqual(await dates(page), ascending.toReversed());
  await checkTimelineFilters(page);
  await page.locator("#search").fill("Timeline QA two");
  assert.equal(await page.locator(".axis-entry").count(), 1);
  await page.locator(".axis-memory").click();
  await page.locator("#reader[open]").waitFor();
  await page.locator(".reader-close").click();
  await page.locator("#reader").waitFor({ state: "hidden" });
  await page.locator("#search").fill("No matching QA record here");
  await page.locator(".timeline-empty").waitFor();
  assert.equal(await page.locator(".memory-axis").count(), 0);
  await page.locator("#search").fill("");
  await page.locator('[data-layout="cards"]').click();
  assert.ok(await page.locator(".moment-grid .moment-card").count() >= 3);
  await page.locator('[data-layout="axis"]').click();
  await geometry(page, true);
  await checkTimelineCards(page, false);
  await page.locator("#axis-source").selectOption("sample");
  await page.locator("#story-order").selectOption("oldest");
  await waitAxis(page, 4);
  console.log("PASS: connected timeline, multi-month order, search, photo view and reader");
}

async function appearance(page, theme, language) {
  await page.evaluate(({ theme, language }) => {
    for (const [name, value] of [["theme", theme], ["language", language]]) {
      const picker = document.querySelector('[data-appearance] select[name="' + name + '"]');
      picker.value = value;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, { theme, language });
}

async function capture(page, selector, name, folder) {
  if (!folder) return;
  const element = page.locator(selector).first();
  await element.scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.querySelectorAll("main section:not([hidden]) img")) {
      if (!image.closest("[hidden]")) image.loading = "eager";
    }
  });
  await element.screenshot({ path: join(folder, name + ".png"), animations: "disabled" });
}

async function checkPages(page, width, folder) {
  for (const name of ["album", "planet", "day", "room", "game", "desk", "account"]) {
    await go(page, name);
    const panel = page.locator('[data-page="' + name + '"]');
    await panel.locator(".page-art").waitFor();
    const result = await panel.evaluate(node => {
      const art = node.querySelector(".page-art").getBoundingClientRect();
      const heading = node.querySelector("h1").getBoundingClientRect();
      return { width: art.width, separated: art.left >= heading.right - 1,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    assert.ok(result.width > 0 && result.separated, name + " header illustration");
    assert.equal(result.overflow, false, name + " overflow at " + width);
    if (folder) await capture(page, '[data-page="' + name + '"]', name + "-" + width, folder);
  }
}

export async function checkVisual(page) {
  const folder = process.env.VISUAL_SCREENSHOT_DIR;
  if (folder) await mkdir(folder, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await addTimelineRecords(page);
  // Refresh the collection through normal navigation/focus before testing its views.
  await go(page, "home");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await checkOrdering(page);
  await checkPhotoDashboard(page);
  await checkRecapBreakpoints(page, folder);
  await decodeMedia(page, ".axis-photo img");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await go(page, "home");
    for (const theme of ["rose", "ocean", "sage", "lavender"]) {
      for (const language of ["zh-CN", "en"]) {
        await appearance(page, theme, language);
        await geometry(page, width > 768);
        await checkTimelineCards(page);
        await checkHeaderLayout(page, width);
      }
    }
    await appearance(page, "rose", "zh-CN");
    await checkRoseStyle(page, width);
    await checkPhotoLayout(page, width, folder);
    if (width !== 320) {
      await capture(page, ".hero", "home-cover-" + width, folder);
      await capture(page, ".memory-axis", "timeline-" + width, folder);
    }
    await checkWorkspaceLayout(page, width, folder && width !== 320 ? folder : null);
    await checkPages(page, width, width === 320 ? null : folder);
    await appearance(page, "lavender", "en");
    await checkPages(page, width, null);
    await appearance(page, "rose", "zh-CN");
    if (width < 1120) await checkChapterStrip(page, width, folder);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  console.log("PASS: center spine geometry at 320/390/1440, four themes and both languages");
  console.log("PASS: chapter illustration and overflow checks on seven other pages");
}
