import assert from "node:assert/strict";

async function openLife(page) {
  await page.evaluate(() => { location.hash = "room?tab=life"; });
  await page.locator("#life-space").waitFor();
  await page.waitForFunction(() => document.querySelector("[data-plan-save]")?.disabled === false);
}

async function createPlan(page) {
  const form = page.locator("[data-plan-form]");
  const date = await page.evaluate(async () => {
    const { beijingDay } = await import("/story-time.js");
    return beijingDay(new Date(Date.now() + 86400000));
  });
  await form.locator('[name="title"]').fill("Plan QA · dinner");
  await form.locator('[name="date"]').fill(date);
  await form.locator('[name="kind"]').selectOption("date");
  await form.locator('[name="place"]').fill("Cafe");
  await form.locator('[name="detail"]').fill("Bring the camera");
  await form.locator("[data-plan-save]").click();
  await page.locator(".life-plan-card").getByText("Plan QA · dinner", { exact: true }).waitFor();
  assert.equal(await page.locator("[data-plan-open]").textContent(), "1");
  assert.equal(await page.locator('[data-day="' + date + '"]').getAttribute("aria-pressed"),
    "true");
  return date;
}

async function checkDayPlanJump(page, date) {
  const viewport = page.viewportSize();
  const jump = page.locator("[data-plan-jump]");
  const heading = page.locator("[data-plan-list-title]");
  const filter = page.locator("[data-plan-filter]");
  const title = page.locator('[data-plan-form] [name="title"]');
  try {
    await page.setViewportSize({ width: 320, height: 640 });
    await title.fill("Keep this unsaved draft");
    assert.equal(await jump.textContent(), "查看 1 项计划");
    await jump.press("Enter");
    assert.match(await heading.textContent(), new RegExp(date));
    assert.ok(await heading.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight &&
        node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    }), "A selected day's plans should open in view without moving or replacing the draft");
    assert.equal(await title.inputValue(), "Keep this unsaved draft");
    await filter.selectOption("done");
    assert.equal(await jump.isVisible(), false);
    await filter.selectOption("all");
    await jump.waitFor();
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await jump.isVisible(), false, "Desktop does not need the compact shortcut");
    await page.locator("[data-plan-cancel]").click();
  } finally { await page.setViewportSize(viewport); }
}

async function sharePlan(page, partner, date) {
  await openLife(partner);
  const card = partner.locator(".life-plan-card").filter({ hasText: "Plan QA · dinner" });
  await card.waitFor();
  await card.locator('[data-plan-action="edit"]').click();
  await partner.locator('[data-plan-form] [name="title"]').fill("Plan QA · sunset");
  await partner.locator("[data-plan-save]").click();
  const edited = partner.locator(".life-plan-card").filter({ hasText: "Plan QA · sunset" });
  await edited.waitFor();
  await edited.locator('[data-plan-action="toggle"]').click();
  await partner.waitForFunction(() => document.querySelector(".life-plan-card")?.dataset.status
    === "done");
  await edited.locator('[data-plan-action="toggle"]').click();
  await partner.waitForFunction(() => document.querySelector(".life-plan-card")?.dataset.status
    === "open");
  await page.bringToFront();
  await page.evaluate(() => { location.hash = "home"; });
  await page.waitForFunction(() => document.querySelector("[data-life-next]").textContent
    === "Plan QA · sunset");
  assert.match(await page.locator("[data-life-countdown]").textContent(), new RegExp(date));
  await openLife(page);
}

async function shareMood(page, code, note) {
  const form = page.locator("[data-mood-form]");
  await form.locator('[name="mood"][value="' + code + '"] + span').click();
  await form.locator('[name="note"]').fill(note);
  await form.locator('[type="submit"]').click();
  await page.locator('[data-mood-day]').first().locator('[data-feeling="own"]')
    .getByText(note, { exact: true }).waitFor();
}

async function checkMoods(page, partner) {
  await page.waitForFunction(() => document.querySelector("[data-mood-fields]")?.disabled === false);
  await shareMood(page, "happy", "QA happy today");
  await partner.bringToFront();
  await partner.locator('[data-mood-day]').first().locator('[data-feeling="other"]')
    .getByText("QA happy today", { exact: true }).waitFor();
  await shareMood(partner, "calm", "QA calm today");
  await page.bringToFront();
  await page.locator('[data-mood-day]').first().locator('[data-feeling="other"]')
    .getByText("QA calm today", { exact: true }).waitFor();
  await page.reload();
  await openLife(page);
  await page.locator('[data-mood-day]').first().getByText("QA happy today").waitFor();
  await page.locator('[data-mood-day]').first().getByText("QA calm today").waitFor();
  assert.equal(await page.locator('[data-mood-day]').count(), 7);
}

export async function checkLife(page, partner) {
  await page.bringToFront();
  await openLife(page);
  const date = await createPlan(page);
  await checkDayPlanJump(page, date);
  await partner.bringToFront();
  await sharePlan(page, partner, date);
  await checkMoods(page, partner);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true);
  console.log("PASS: shared calendar, planning lifecycle, countdown and independent daily moods");
}
