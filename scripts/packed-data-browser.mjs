import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function seed(page, url) {
  await page.goto(url + "assets/pet-photo.webp");
  await page.evaluate(async () => {
    const blob = await (await fetch(location.href)).blob();
    const notes = Array.from({ length: 65 }, (_, i) => {
      const label = String(i).padStart(2, "0");
      const source = "---\ntitle: QA memory " + label + "\ndate: 2026-12-01\n---\n" +
        "\nMemory " + label + "\n![photo](photo.webp)\n";
      return { id: "draft:qa-" + label, path: "memory-" + label + ".md", source,
        createdAt: i + 1, updatedAt: i + 1, revision: "rev-" + label, published: false,
        assets: [{ id: "photo-" + label, path: "photo.webp", blob }] };
    });
    const state = { notes, wishes: [], letters: [], pet: null, ritual: null,
      decor: { earned: [], equipped: [], revision: null },
      plans: { value: { items: [] }, revision: null }, moods: [null, null],
      signals: [null, null], games: { gomoku: null, junqi: null },
      dates: { value: { items: [{ id: "qa-anniversary", name: "Preserved anniversary",
        kind: "anniversary", month: 11, day: 22, repeat: "annual" }] }, revision: "date" } };
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("xichuang-development-preview-v1", 2);
      request.onupgradeneeded = () => request.result.createObjectStore("sandbox");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("sandbox", "readwrite");
        tx.objectStore("sandbox").put(state, "state");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  });
}

async function verifyStore(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("xichuang-development-preview-v1", 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("sandbox", "readonly");
    const store = tx.objectStore("sandbox");
    const read = key => new Promise((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const [state, notes, count] = await Promise.all([
        read("state"), read("notes"), read("note-count")
      ]);
      const photo = notes.find(note => note.source.includes("QA uploaded photo"))?.assets[0];
      return { separated: !Object.hasOwn(state, "notes"), count,
        anniversary: state.dates.value.items.some(item => item.id === "qa-anniversary"),
        original: photo?.blob.size, thumbnail: photo?.thumbnailBlob?.size };
    } finally { db.close(); }
  });
}

async function verifyDeskSearch(page) {
  const detail = page.locator('[data-el="detail"]');
  const search = page.locator('[data-el="search"]');
  const image = detail.locator("img").first();
  await detail.getByRole("heading", { name: "QA memory 00" }).waitFor();
  const photo = await image.elementHandle();
  try {
    const src = await photo.getAttribute("src");
    await search.fill("QA memory 0");
    assert.equal(await page.locator('[data-el="list"] button').count(), 10);
    await search.fill("QA memory 00");
    assert.equal(await page.locator('[data-el="list"] button').count(), 1);
    assert.ok(await photo.evaluate(node => node.isConnected),
      "Keeping the selected note must not detach and reload its photo");
    assert.equal(await image.getAttribute("src"), src);
    await search.fill("QA memory 64");
    await detail.getByRole("heading", { name: "QA memory 64" }).waitFor();
    assert.ok(!await photo.evaluate(node => node.isConnected));
    assert.notEqual(await image.getAttribute("src"), src);
  } finally { await photo.dispose(); }
  await search.fill("QA memory 00");
  await search.fill("");
}

async function verifyPagination(page) {
  await page.locator('[data-el="list"]').getByText("QA memory 00", { exact: true }).waitFor();
  const first = page.locator('[data-el="pages"] [data-page-step="1"]');
  await first.click();
  await page.locator('[data-el="list"]').getByText("QA memory 24", { exact: true }).waitFor();
  await page.locator('[data-el="search"]').fill("QA memory 64");
  await page.locator('[data-el="list"]').getByText("QA memory 64", { exact: true }).waitFor();
  await page.locator('[data-el="search"]').fill("");
  await page.locator('[data-view="album"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".album-card").length === 24);
  const next = page.locator('#album-list [data-page-step="1"]');
  await next.focus();
  await page.keyboard.press("Enter");
  const cards = page.locator(".album-card");
  assert.equal(await cards.count(), 24);
  assert.ok(await cards.first().evaluate(card => {
    const rect = card.getBoundingClientRect();
    return document.activeElement === card && rect.top < innerHeight && rect.bottom > 0;
  }), "Page change should focus the first visible photo, not the offscreen pager");
  await page.keyboard.press("Tab");
  assert.ok(await cards.nth(1).evaluate(card => card === document.activeElement));
  await page.locator('#album-list [data-page-step="1"]').click();
  await page.waitForFunction(() => {
    const count = document.querySelectorAll(".album-card").length;
    return count > 0 && count <= 24;
  });
}

async function verifyAlbumFilterReuse(page) {
  const search = page.locator("[data-album-search]");
  const source = page.locator("[data-album-source]");
  const count = page.locator("[data-album-count]");
  const cards = page.locator(".album-card");
  const pager = page.locator("#album-list nav span");
  const cover = cards.first().locator("img");
  await source.selectOption("personal");
  assert.equal(await pager.textContent(), "1 / 3");
  const first = await cover.elementHandle();
  try {
    const src = await first.getAttribute("src");
    await search.fill("QA m");
    await search.fill("QA memory");
    assert.equal(await cards.count(), 24);
    assert.match(await count.textContent(), /^65 段回忆/);
    assert.ok(await first.evaluate(image => image.isConnected),
      "Filtering without changing a page must keep its existing photos");
    assert.equal(await cover.getAttribute("src"), src);
    await search.fill("QA memory 0");
    assert.equal(await cards.count(), 10);
    assert.equal(await pager.count(), 0);
    assert.ok(!await first.evaluate(image => image.isConnected));
  } finally { await first.dispose(); }
  await search.fill("");
  await source.selectOption("all");
}

async function verifyPlanetPagination(page) {
  await page.locator('[data-view="planet"]').click();
  const list = page.locator(".planet-list");
  const entries = list.locator("button");
  const first = entries.first();
  const count = page.locator("[data-planet-count]");
  const next = page.locator('[data-planet-page="1"]');
  const previous = page.locator('[data-planet-page="-1"]');
  await page.waitForFunction(() => document.querySelector("[data-planet-count]")?.textContent === "1 / 4");
  const original = await first.innerText();
  const turn = async (button, destination, keyboard) => {
    await list.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await button.scrollIntoViewIfNeeded();
    if (keyboard) await button.press("Enter");
    else await button.click();
    assert.equal(await count.innerText(), destination + " / 4");
    assert.ok(await first.evaluate(entry => {
      const rect = entry.getBoundingClientRect();
      return entry === document.activeElement && entry.parentElement.scrollTop === 0 &&
        rect.top >= 0 && rect.bottom <= innerHeight &&
        entry.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    }), "Explicit planet pagination should reset the inner scroller and focus the new first entry");
    if (keyboard) {
      await page.keyboard.press("Tab");
      const target = destination === 4 ? previous : entries.nth(1);
      assert.ok(await target.evaluate(node => node === document.activeElement));
    }
  };
  for (const number of [2, 3, 4]) await turn(next, number, true);
  assert.equal(await next.isDisabled(), true);
  for (const number of [3, 2, 1]) await turn(previous, number, false);
  assert.equal(await previous.isDisabled(), true);
  assert.equal(await first.innerText(), original);
  await first.press("Enter");
  const reader = page.locator("#reader");
  await reader.waitFor();
  await page.keyboard.press("Escape");
  await reader.waitFor({ state: "hidden" });
  assert.ok(await first.evaluate(node => node === document.activeElement));
}

async function upload(page) {
  await page.locator('[data-view="desk"]').click();
  await page.locator('[data-do="write"]').click();
  const form = page.locator(".desk-form");
  await form.locator('[name="title"]').fill("QA uploaded photo");
  await form.locator('[name="mine"]').fill("Large original and independent thumbnail.");
  const buffer = await readFile(new URL("../artwork/entrance-cinematic.png", import.meta.url));
  await form.locator('[name="photo"]').setInputFiles({ name: "original.png",
    mimeType: "image/png", buffer });
  await form.locator('[type="submit"]').click();
  await page.locator('[data-el="list"]').getByText("QA uploaded photo", { exact: true }).waitFor();
  const state = await verifyStore(page);
  assert.equal(state.count, 66);
  assert.equal(state.original, buffer.length);
  assert.ok(state.thumbnail > 0 && state.thumbnail <= 200000);
  assert.ok(state.separated && state.anniversary);
  console.log("THUMBNAIL_UPLOAD", JSON.stringify(state));
}

export async function checkPackedData(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await seed(page, url);
    await page.goto(url + "#desk");
    await verifyDeskSearch(page);
    await verifyPagination(page);
    await verifyAlbumFilterReuse(page);
    await verifyPlanetPagination(page);
    const state = await verifyStore(page);
    assert.equal(state.count, 65);
    assert.ok(state.separated && state.anniversary);
    await upload(page);
    await page.locator('[data-view="day"]').click();
    await page.getByRole("heading", { name: "Preserved anniversary" }).waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS: 65 migrated records, pagination, thumbnail upload, preserved anniversary");
  } finally { await context.close(); }
}
