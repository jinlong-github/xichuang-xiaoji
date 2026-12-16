import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";

async function route(page, name, selector) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator(selector).waitFor();
}

async function storedAssets(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("xichuang-development-preview-v1", 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    let notes;
    try {
      notes = await new Promise((resolve, reject) => {
        const request = db.transaction("sandbox").objectStore("sandbox").get("notes");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
    const note = notes.find(item => item.source.includes("QA gallery memory"));
    return Promise.all(note.assets.map(async asset => {
      const hash = await crypto.subtle.digest("SHA-256", await asset.blob.arrayBuffer());
      return { id: asset.id, path: asset.path, hash: Array.from(new Uint8Array(hash),
        value => value.toString(16).padStart(2, "0")).join("") };
    }));
  });
}

async function checkCompactDesk(page, form) {
  const details = form.locator(".desk-extra-fields");
  const mine = form.locator('[name="mine"]');
  assert.equal(await details.evaluate(node => node.open), false);
  assert.ok(await mine.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.top >= 0 && innerHeight - rect.top >= 70;
  }), "Short-screen writing starts within reach of the first viewport");
  await details.locator("summary").click();
  const place = details.locator('[name="place"]');
  await place.fill("QA coast");
  await page.setViewportSize({ width: 1440, height: 900 });
  await form.locator(".desk-fields > .desk-extra-fields[open]").waitFor();
  assert.equal(await place.evaluate(node => node === document.activeElement), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await form.locator("[data-desk-last-text] + .desk-extra-fields[open]").waitFor();
  assert.equal(await place.inputValue(), "QA coast");
  await details.locator("summary").click();
  assert.equal(await details.evaluate(node => node.open), false);
}

async function upload(page, files) {
  await page.setViewportSize({ width: 320, height: 350 });
  await page.locator('[data-do="write"]').click();
  const form = page.locator(".desk-form");
  await checkCompactDesk(page, form);
  await form.locator('[name="title"]').fill("QA gallery memory");
  await form.locator('[name="date"]').fill("2026-11-22");
  await form.locator('[name="mine"]').fill("Two little moments by the sea.");
  await form.locator('[name="photo"]').setInputFiles(files.slice(0, 2));
  await form.locator('[type="submit"]').click();
  await page.locator('[data-el="list"]').getByText("QA gallery memory", { exact: true }).waitFor();
  await page.locator('[data-el="detail"] .desk-extra-photos img').waitFor();
  const assets = await storedAssets(page);
  assert.equal(assets.length, 2);
  assert.deepEqual(assets.map(a => a.hash), files.slice(0, 2).map(file =>
    createHash("sha256").update(file.buffer).digest("hex")));
  return assets;
}

async function edit(page, previous, file) {
  await page.locator('[data-el="detail"]').getByRole("button", { name: "编辑", exact: true })
    .click();
  const form = page.locator(".desk-form");
  const retained = form.locator("[data-keep-photo]");
  assert.equal(await retained.count(), 2);
  await retained.first().uncheck();
  await form.locator('[name="photo"]').setInputFiles(file);
  await form.locator('[name="mine"]').fill("Added another real moment.");
  await form.locator('[type="submit"]').click();
  await form.waitFor({ state: "hidden" });
  const assets = await storedAssets(page);
  assert.equal(assets.length, 2);
  assert.deepEqual(assets[0], previous[1]);
  assert.equal(assets[1].hash, createHash("sha256").update(file.buffer).digest("hex"));
}

async function checkPhotoDetails(page, card) {
  assert.equal(await card.locator(".album-title").textContent(), "QA gallery memory");
  assert.equal(await card.locator(".album-place").textContent(), "QA coast");
  assert.match(await card.locator(".dateline").textContent(), /2026-11-22/);
  assert.match(await card.getAttribute("aria-label"), /QA gallery memory/);
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    const blobs = new Map();
    window.galleryTestBlobs = blobs;
    URL.createObjectURL = blob => {
      const url = create(blob);
      blobs.set(url, blob);
      return url;
    };
    URL.revokeObjectURL = url => {
      blobs.delete(url);
      revoke(url);
    };
  });
  await card.click();
  const reader = page.locator("#reader[open]");
  await reader.waitFor();
  assert.equal(await reader.locator(".photo-caption h2").textContent(), "QA gallery memory");
  assert.equal(await reader.locator(".photo-caption .album-place").textContent(), "QA coast");
  assert.match(await reader.locator(".photo-caption .dateline").textContent(), /2026-11-22/);
  assert.match(await reader.getAttribute("aria-label"), /QA gallery memory/);
  const bytes = await reader.locator(".photo-caption a").evaluate(async link => {
    const original = window.galleryTestBlobs.get(link.href);
    const digest = await crypto.subtle.digest("SHA-256", await original.arrayBuffer());
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  });
  assert.equal(bytes, (await storedAssets(page))[0].hash);
  for (const width of [320, 1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await reader.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.equal(await reader.locator(".photo-caption .album-place").isVisible(), true);
  }
}

async function checkCompactReader(page) {
  await page.setViewportSize({ width: 320, height: 350 });
  const toolbar = page.locator(".reader-toolbar");
  const next = toolbar.locator('[data-photo-step="1"]');
  await next.waitFor();
  await next.click();
  assert.equal(await toolbar.locator("[data-photo-position]").textContent(), "2 / 2");
  const previous = toolbar.locator('[data-photo-step="-1"]');
  const handle = await previous.elementHandle();
  await page.locator("#reader-content img").evaluate(image => image.decode());
  const metrics = await toolbar.evaluate(bar => {
    const buttons = bar.querySelector(".photo-navigation").getBoundingClientRect();
    const close = bar.querySelector(".reader-close").getBoundingClientRect();
    const image = document.querySelector("#reader-content img").getBoundingClientRect();
    return {
      fits: buttons.top >= 0 && buttons.right <= close.left && image.bottom <= innerHeight,
      keptPhoto: image.top >= bar.getBoundingClientRect().bottom,
      atTop: bar.closest("dialog").scrollTop === 0
    };
  });
  assert.deepEqual(metrics, { fits: true, keptPhoto: true, atTop: true });
  assert.equal(await handle.evaluate(node => node === document.activeElement), true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#reader-content [data-photo-step="-1"]').waitFor();
  assert.equal(await handle.evaluate(node => node === document.activeElement), true);
  await handle.dispose();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("[data-photo-position]").textContent(), "1 / 2");
}

async function checkPhotoSwipe(page) {
  const session = await page.context().newCDPSession(page);
  const image = page.locator('#reader-content > img');
  const position = page.locator("[data-photo-position]");
  const swipe = async (dx, dy = 0) => {
    const rect = await image.boundingBox();
    const x = rect.x + rect.width * (dx < 0 ? .72 : .28);
    const y = rect.y + rect.height * .63;
    const send = (type, i) => session.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x: x + dx * i / 8, y: y + dy * i / 8 }]
    });
    await send("touchStart", 0);
    for (let i = 1; i <= 8; i++) await send("touchMove", i);
    await send("touchEnd", 0);
  };
  try {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await swipe(-105);
    assert.equal(await position.textContent(), "2 / 2");
    await swipe(-105);
    assert.equal(await position.textContent(), "2 / 2", "Swiping at the last photo must not wrap");
    await swipe(105);
    assert.equal(await position.textContent(), "1 / 2");
    await swipe(-20);
    assert.equal(await position.textContent(), "1 / 2");
    await swipe(-15, -85);
    await page.waitForFunction(() => document.querySelector("#reader").scrollTop > 15);
    assert.equal(await position.textContent(), "1 / 2", "Vertical swipes should scroll, not navigate");
  } finally {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await session.detach();
  }
}

async function checkAlbum(page) {
  await route(page, "album", "[data-album-search]");
  await page.locator("[data-album-source]").selectOption("personal");
  await page.locator("[data-album-year]").selectOption("2026");
  await page.locator("[data-album-search]").fill("QA coast");
  const card = page.locator(".album-card");
  await card.waitFor();
  assert.equal(await card.count(), 1);
  assert.equal(await card.locator(".album-photo-count").textContent(), "2 张照片");
  await checkPhotoDetails(page, card);
  const first = await page.locator("#reader-content img").getAttribute("src");
  assert.equal(await page.locator("[data-photo-position]").textContent(), "1 / 2");
  await page.locator('[data-photo-step="1"]').click();
  assert.equal(await page.locator("[data-photo-position]").textContent(), "2 / 2");
  assert.notEqual(await page.locator("#reader-content img").getAttribute("src"), first);
  assert.equal(await page.locator('[data-photo-step="1"]').isDisabled(), true);
  const previous = page.locator('[data-photo-step="-1"]');
  assert.ok(await previous.evaluate(node => node === document.activeElement));
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("[data-photo-position]").textContent(), "1 / 2");
  await checkCompactReader(page);
  await page.setViewportSize({ width: 320, height: 350 });
  await checkPhotoSwipe(page);
  const compactNav = page.locator(".reader-toolbar .photo-navigation");
  await compactNav.waitFor();
  await page.locator(".reader-close").click();
  await compactNav.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("[data-album-search]").fill("not-a-matching-place");
  assert.equal(await card.count(), 0);
}

async function captureScrapbook(page) {
  const dir = process.env.VISUAL_SCREENSHOT_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  const card = page.locator(".album-card");
  await card.locator("img").evaluate(img => img.decode());
  await card.scrollIntoViewIfNeeded();
  await page.locator("[data-album-search]").blur();
  await page.screenshot({ path: join(dir, "scrapbook-album-390.png"),
    animations: "disabled" });
  await card.click();
  await page.locator("#reader[open] img").evaluate(img => img.decode());
  await page.screenshot({ path: join(dir, "scrapbook-reader-390.png"),
    animations: "disabled" });
  await page.locator(".reader-close").click();
}

async function checkBilingualAlbum(page) {
  const search = page.locator("[data-album-search]");
  const source = page.locator("[data-album-source]");
  const year = page.locator("[data-album-year]");
  await source.selectOption("sample");
  await year.selectOption("");
  await search.fill("ＳＵＮＳＥＴ Beach");
  const title = page.locator(".album-card .album-title");
  await page.waitForFunction(() =>
    document.querySelector(".album-card .album-title")?.textContent === "晚霞里，刚好牵住你");
  await captureScrapbook(page);
  assert.equal(await page.locator(".album-card .album-place").textContent(), "日落海岸");
  await page.locator(".display-trigger").click();
  await page.locator('select[name="language"]').selectOption("en");
  await page.waitForFunction(value =>
    document.querySelector(".album-card .album-title")?.textContent === value,
  "Holding your hand at sunset");
  assert.equal(await page.locator(".album-card .album-place").textContent(), "Sunset Beach");
  assert.equal(await source.inputValue(), "sample");
  assert.equal(await search.inputValue(), "ＳＵＮＳＥＴ Beach");
  assert.equal(await page.locator("[data-album-count]").textContent(), "1 memory · 1 photo");
  assert.equal(await page.locator("[data-album-reset]").textContent(), "Clear filters");
  await search.fill("日落海岸");
  await title.waitFor();
  assert.equal(await title.count(), 1);
  await page.locator('select[name="language"]').selectOption("zh-CN");
}

async function checkComposition(page) {
  const search = page.locator("[data-album-search]");
  await search.fill("");
  const result = await search.evaluate(field => {
    const root = document.querySelector("#album-list");
    const count = () => root.querySelectorAll(".album-card").length;
    const observer = new MutationObserver(() => {});
    observer.observe(root, { childList: true });
    const redraws = () => observer.takeRecords().flatMap(record => [...record.addedNodes])
      .filter(node => node.matches?.(".album-grid")).length;
    const composition = type => field.dispatchEvent(new CompositionEvent(type));
    const input = (text, isComposing = false) => {
      field.value = text;
      field.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing }));
    };
    const initial = count();
    const originalCard = root.querySelector(".album-card");
    composition("compositionstart");
    input("ri", true);
    input("riluo", true);
    const during = [count(), redraws(), originalCard.isConnected];
    input("日落海岸");
    composition("compositionend");
    input("日落海岸");
    const committed = [count(), redraws()];
    composition("compositionstart");
    input("tmp", true);
    field.value = "日落海岸";
    composition("compositionend");
    const cancelled = [count(), redraws()];
    const committedCard = root.querySelector(".album-card");
    composition("compositionstart");
    field.value = "Sunset Beach";
    composition("compositionend");
    input("ＳＵＮＳＥＴ BEACH");
    const equivalent = [count(), redraws(), committedCard.isConnected];
    input("");
    const cleared = [count(), redraws()];
    observer.disconnect();
    return { initial, during, committed, cancelled, equivalent, cleared };
  });
  assert.ok(result.initial > 1);
  assert.deepEqual(result.during, [result.initial, 0, true]);
  assert.deepEqual(result.committed, [1, 1]);
  assert.deepEqual(result.cancelled, [1, 0]);
  assert.deepEqual(result.equivalent, [1, 0, true]);
  assert.deepEqual(result.cleared, [result.initial, 1]);
}

async function checkAlbumReset(page) {
  const source = page.locator("[data-album-source]");
  const year = page.locator("[data-album-year]");
  const search = page.locator("[data-album-search]");
  const reset = page.locator("[data-album-reset]");
  const count = page.locator("[data-album-count]");
  await source.selectOption("all");
  const initial = await count.textContent();
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 620 });
    await year.selectOption("2026");
    await source.selectOption("sample");
    await search.fill("No matching fixture");
    await page.locator(".album-grid .empty").waitFor();
    assert.equal(await reset.textContent(), "清空筛选");
    await reset.press("Enter");
    assert.deepEqual(await Promise.all([search.inputValue(), year.inputValue(), source.inputValue()]),
      ["", "", "all"]);
    assert.equal(await count.textContent(), initial);
    assert.ok(await search.evaluate(node => node === document.activeElement));
    assert.equal(await reset.isVisible(), false);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function checkReview(page) {
  await route(page, "day", '[data-date-id="encounter"]');
  await page.locator('[data-date-id="encounter"] [data-date-action="review"]').click();
  const review = page.locator("[data-date-review]");
  await review.getByRole("button", { name: /QA gallery memory/ }).waitFor();
  assert.equal(await review.locator(".date-memory-row").count(), 1);
  await review.getByRole("button", { name: /QA gallery memory/ }).click();
  await page.locator("#reader[open]").waitFor();
  await page.locator("#reader-content .desk-extra-photos img").waitFor();
  await page.locator(".reader-close").click();
  await route(page, "account", "#preview-role");
  await page.locator("#preview-role").selectOption("jingjing");
  await page.waitForFunction(() => document.querySelector("#preview-role")?.disabled === false);
  await route(page, "day", '[data-date-id="encounter"]');
  assert.equal(await review.isVisible(), false);
  assert.equal(await review.locator(".date-memory-row").count(), 0);
}

export async function checkGallery(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => dialog.accept());
    await page.goto(url + "#desk");
    await page.locator('[data-do="write"]').waitFor();
    const names = ["pet-photo.webp", "entrance-cinematic.webp"];
    const files = await Promise.all(names.map(async name => ({
      name, mimeType: "image/webp",
      buffer: await readFile(new URL("../demo/assets/" + name, import.meta.url))
    })));
    const third = { name: "original.png", mimeType: "image/png",
      buffer: await readFile(new URL("../artwork/entrance-cinematic.png", import.meta.url)) };
    const before = await upload(page, files);
    await edit(page, before, third);
    await checkAlbum(page);
    await checkBilingualAlbum(page);
    await checkComposition(page);
    await checkAlbumReset(page);
    await checkReview(page);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true);
    console.log("PASS: scrapbook metadata, original bytes, filters, IME events and date review");
  } finally { await context.close(); }
}
