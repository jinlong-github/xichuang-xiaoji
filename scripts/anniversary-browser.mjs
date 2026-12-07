import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

async function route(page, name) {
  await page.evaluate(value => { location.hash = value; }, name);
  await page.locator('[data-page="' + name + '"]').waitFor();
}

function dateCard(page, title) {
  return page.locator(".date-card").filter({
    has: page.getByRole("heading", { name: title, exact: true })
  });
}

async function createDate(page, title, kind, day) {
  await page.locator("[data-date-add]:enabled").click();
  const form = page.locator("[data-date-form]");
  await form.locator('[name="name"]').fill(title);
  await form.locator('[name="kind"]').selectOption(kind);
  await form.locator('[name="repeat"]').selectOption("once");
  await form.locator('[name="date"]').fill(day);
  await form.locator("[data-date-save]").click();
  await form.waitFor({ state: "hidden" });
  const card = dateCard(page, title);
  await card.waitFor();
  return card;
}

async function writeMemory(page, panel, day) {
  await panel.getByRole("button", { name: "写下今天的小记" }).click();
  const editor = page.locator(".desk-form");
  await editor.waitFor();
  assert.equal(await editor.locator('[name="date"]').inputValue(), day);
  await editor.locator('[name="title"]').fill("QA anniversary memory");
  await editor.locator('[name="mine"]').fill("An actual saved memory for the anniversary.");
  await editor.locator('[name="photo"]').setInputFiles({
    name: "memory.webp", mimeType: "image/webp",
    buffer: await readFile(new URL("../demo/assets/pet-photo.webp", import.meta.url))
  });
  await editor.locator('[type="submit"]').click();
  await editor.waitFor({ state: "hidden" });
}

async function checkLanguage(page, cover) {
  const language = page.locator('select[name="language"]');
  const setLanguage = value => language.evaluate((select, next) => {
    select.value = next;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
  await setLanguage("en");
  await cover.getByRole("button", { name: "Read this memory" }).waitFor();
  await setLanguage("zh-CN");
}

async function checkSpotlight(page, card, panel) {
  await card.locator('[data-date-action="celebrate"]').click();
  const cover = panel.locator("[data-date-celebration]");
  await cover.getByRole("heading", { name: "QA anniversary memory" }).waitFor();
  assert.equal(await cover.locator(".date-celebration-photo").evaluate(async image => {
    await image.decode();
    return image.naturalWidth;
  }), 155);
  await checkLanguage(page, cover);
  if (process.env.VISUAL_SCREENSHOT_DIR) {
    const path = join(process.env.VISUAL_SCREENSHOT_DIR, "anniversary-card-320.png");
    await panel.screenshot({ path, animations: "disabled" });
  }
  await cover.getByRole("button", { name: "打开这篇小记" }).click();
  await page.locator("#reader[open]").waitFor();
  await page.locator(".reader-close").click();
  await page.locator("#reader").waitFor({ state: "hidden" });
  await panel.locator("[data-review-close]").click();
  await panel.waitFor({ state: "hidden" });
  assert.equal(await card.locator('[data-date-action="celebrate"]').evaluate(node =>
    node === document.activeElement), true);
  await card.locator('[data-date-action="review"]').click();
  await panel.locator(".date-memory-row").getByText("QA anniversary memory").waitFor();
  assert.equal(await cover.isVisible(), false, "Normal review should not celebrate");
}

async function checkToday(page, card, panel, day) {
  const celebrate = card.locator('[data-date-action="celebrate"]');
  assert.equal(await panel.isVisible(), false);
  await celebrate.click();
  await panel.getByRole("heading", { name: /心动回忆卡/ }).waitFor();
  assert.equal(await panel.locator("[data-review-title]").evaluate(node =>
    node === document.activeElement), true);
  const hearts = panel.locator(".date-celebration-hearts");
  assert.equal(await hearts.isVisible(), true);
  assert.equal(await hearts.evaluate(node => getComputedStyle(node).animationName), "none");
  assert.equal(await panel.locator("img").count(), 0, "Never substitute an example photo");
  await writeMemory(page, panel, day);
  await route(page, "day");
  await panel.waitFor({ state: "hidden" });
  await checkSpotlight(page, card, panel);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true);
}

export async function checkAnniversaryCard(browser, url) {
  const context = await browser.newContext({ viewport: { width: 320, height: 800 },
    reducedMotion: "reduce", timezoneId: "America/Los_Angeles" });
  try {
    const page = await context.newPage();
    await page.goto(url + "#day");
    const day = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date()));
    const birthday = await createDate(page, "QA birthday", "birthday", day);
    assert.equal(await birthday.locator('[data-date-action="celebrate"]').count(), 0);
    const card = await createDate(page, "QA anniversary card", "anniversary", day);
    await checkToday(page, card, page.locator("[data-date-review]"), day);
    console.log("PASS: explicit Beijing-day anniversary card, real photo, note fallback and focus");
  } finally { await context.close(); }
}
