import assert from "node:assert/strict";

export async function seedLegacyDate(page, url) {
  await page.goto(url + "assets/pet-photo.webp");
  await page.evaluate(async () => {
    const { emptyPreview } = await import("/preview-store.js");
    const data = emptyPreview();
    delete data.dates;
    data.anniversary = { value: { name: "Legacy anniversary", month: 11, day: 22 },
      revision: "old-rev" };
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("xichuang-development-preview-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("sandbox");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("sandbox", "readwrite");
        tx.objectStore("sandbox").put(data, "state");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  });
}

async function openDates(page) {
  await page.bringToFront();
  await page.evaluate(() => { location.hash = "day"; });
  await page.locator("#countdown").waitFor();
  await page.waitForFunction(() => !document.querySelector("[data-date-add]").disabled);
}

function card(page, title) {
  return page.locator(".date-card").filter({ has: page.getByRole("heading", { name: title,
    exact: true }) });
}

async function addDate(page, title, kind, date) {
  await page.locator("[data-date-add]").click();
  const form = page.locator("[data-date-form]");
  await form.locator('[name="name"]').fill(title);
  await form.locator('[name="kind"]').selectOption(kind);
  await form.locator('[name="repeat"]').selectOption("once");
  await form.locator('[name="date"]').fill(date);
  await form.locator("[data-date-save]").click();
  await form.waitFor({ state: "hidden" });
  await card(page, title).waitFor();
}

async function checkHomeMirror(page) {
  const next = page.locator("[data-date-upcoming] .date-card").first();
  const title = await next.locator("h3").textContent();
  const countdown = await next.locator(".date-count").textContent();
  assert.equal(await page.locator("[data-date-home]").textContent(), title + " · " + countdown);
}

async function checkProtected(page, partner, today) {
  await addDate(page, "QA anniversary", "anniversary", today);
  await checkHomeMirror(page);
  assert.equal(await card(page, "QA anniversary").locator(".date-count").textContent(),
    "就是今天");
  assert.equal(await card(page, "QA anniversary").getByRole("button", { name: "删除" }).count(),
    0);
  await openDates(partner);
  await card(partner, "QA anniversary").getByRole("button", { name: "编辑" }).click();
  const form = partner.locator("[data-date-form]");
  assert.equal(await form.locator('[name="kind"]').isDisabled(), true);
  await form.locator('[name="name"]').fill("QA anniversary edited");
  await form.locator("[data-date-save]").click();
  await form.waitFor({ state: "hidden" });
  await card(partner, "QA anniversary edited").waitFor();
  await checkHomeMirror(partner);
  await openDates(page);
  await card(page, "QA anniversary edited").waitFor();
  await checkHomeMirror(page);
}

export async function checkDates(page, partner) {
  await openDates(page);
  await page.locator('[data-date-id="legacy-anniversary"]').waitFor();
  assert.equal(await page.locator('[data-date-id="encounter"] [data-date-action="edit"]').count(),
    0);
  assert.equal(await page.locator('[data-date-id="encounter"] [data-date-action="remove"]').count(),
    0);
  assert.equal(await page.locator('[data-date-id="legacy-anniversary"] [data-date-action="edit"]')
    .count(), 1);
  const today = await page.evaluate(async () =>
    (await import("/story-time.js")).beijingDay());
  await checkProtected(page, partner, today);
  await addDate(page, "QA reunion", "reunion", today);
  await openDates(partner);
  const reunion = card(partner, "QA reunion");
  await reunion.getByRole("button", { name: "删除" }).click();
  await reunion.waitFor({ state: "detached" });
  await checkHomeMirror(partner);
  await openDates(page);
  await page.reload();
  await openDates(page);
  await card(page, "QA anniversary edited").waitFor();
  await card(page, "QA reunion").waitFor({ state: "detached" });
  await page.evaluate(() => { location.hash = "home"; });
  await page.waitForFunction(() =>
    document.querySelector("[data-date-home]")?.textContent.includes("就是今天"));
  console.log("PASS: migrated anniversary, protected edit, shared countdown, ordinary deletion");
}
