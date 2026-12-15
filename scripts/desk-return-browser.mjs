import assert from "node:assert/strict";
import { createMarkdown } from "../demo/markdown.js";

function entry(title, date, body) {
  return { name: title + ".md", mimeType: "text/markdown",
    buffer: Buffer.from(createMarkdown({ title, date, body, tags: [] })) };
}

async function visibleInViewport(locator) {
  return locator.evaluate(node => {
    const { top, bottom, left, right } = node.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return top >= 0 && bottom <= innerHeight && node.contains(hit);
  });
}

export async function checkDeskReturn(page, url) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "#desk");
  const picker = page.locator('[data-file="files"]');
  const title = "Desk return fixture B";
  const body = ("A long entry gives the reader more than one screen. ".repeat(6) + "\n\n")
    .repeat(15);
  await picker.setInputFiles([
    entry("Desk return fixture A", "2026-12-02", "Short example."),
    entry(title, "2026-12-01", body)
  ]);
  const row = page.locator("[data-el=list] button").filter({ hasText: title });
  await row.waitFor();
  const search = page.locator("[data-el=search]");
  await search.fill("Desk return fixture");
  await row.click();
  const top = page.locator('[data-desk-return="top"]');
  const bottom = page.locator('[data-desk-return="bottom"]');
  assert.equal(await top.count(), 1, "The return action should also precede the body");
  const detail = page.locator("[data-el=detail]");
  assert.ok(await detail.evaluate(node => node === document.activeElement));
  assert.ok(await visibleInViewport(top), "Return must be visible upon opening the entry");
  await page.keyboard.press("Tab");
  assert.ok(await top.evaluate(node => node === document.activeElement));
  await page.keyboard.press("Enter");
  await checkReturned(row, search);
  await row.press("Enter");
  await bottom.click();
  await checkReturned(row, search);
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await top.isVisible(), false);
  assert.equal(await bottom.isVisible(), false);
}

async function checkReturned(row, search) {
  assert.equal(await row.getAttribute("aria-current"), "true");
  assert.ok(await row.evaluate(node => node === document.activeElement));
  assert.ok(await visibleInViewport(row), "The originating entry must be visible");
  assert.equal(await search.inputValue(), "Desk return fixture");
}
