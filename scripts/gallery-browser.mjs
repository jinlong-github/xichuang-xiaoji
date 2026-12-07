import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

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

async function upload(page, files) {
  await page.locator('[data-do="write"]').click();
  const form = page.locator(".desk-form");
  await form.locator('[name="title"]').fill("QA gallery memory");
  await form.locator('[name="date"]').fill("2026-11-22");
  await form.locator('[name="place"]').fill("QA coast");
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

async function checkAlbum(page) {
  await route(page, "album", "[data-album-search]");
  await page.locator("[data-album-source]").selectOption("personal");
  await page.locator("[data-album-year]").selectOption("2026");
  await page.locator("[data-album-search]").fill("QA coast");
  const card = page.locator(".album-card");
  await card.waitFor();
  assert.equal(await card.count(), 1);
  assert.equal(await card.locator(".album-photo-count").textContent(), "2 张照片");
  await card.click();
  await page.locator("#reader[open]").waitFor();
  const first = await page.locator("#reader-content img").getAttribute("src");
  assert.equal(await page.locator("[data-photo-position]").textContent(), "1 / 2");
  await page.locator('[data-photo-step="1"]').click();
  assert.equal(await page.locator("[data-photo-position]").textContent(), "2 / 2");
  assert.notEqual(await page.locator("#reader-content img").getAttribute("src"), first);
  assert.equal(await page.locator('[data-photo-step="1"]').isDisabled(), true);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("[data-photo-position]").textContent(), "1 / 2");
  await page.locator(".reader-close").click();
  await page.locator("[data-album-search]").fill("not-a-matching-place");
  assert.equal(await card.count(), 0);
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
    document.querySelector(".album-card .album-title")?.textContent === "日落海岸");
  await page.locator(".display-trigger").click();
  await page.locator('select[name="language"]').selectOption("en");
  await page.waitForFunction(() =>
    document.querySelector(".album-card .album-title")?.textContent === "Sunset Beach");
  assert.equal(await source.inputValue(), "sample");
  assert.equal(await search.inputValue(), "ＳＵＮＳＥＴ Beach");
  assert.equal(await page.locator("[data-album-count]").textContent(), "1 memory · 1 photo");
  await search.fill("日落海岸");
  await title.waitFor();
  assert.equal(await title.count(), 1);
  await page.locator('select[name="language"]').selectOption("zh-CN");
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
    await checkReview(page);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true);
    console.log("PASS: multi-photo original bytes, selective edit, album filters and date review");
  } finally { await context.close(); }
}
