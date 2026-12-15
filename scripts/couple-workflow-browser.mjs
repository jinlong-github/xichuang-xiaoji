import assert from "node:assert/strict";

async function route(page, hash, selector) {
  await page.bringToFront();
  await page.evaluate(value => { location.hash = value; }, hash);
  await page.locator(selector).waitFor();
}

async function inputEquals(page, selector, value) {
  await page.waitForFunction(({ selector, value }) =>
    document.querySelector(selector)?.value === value, { selector, value });
}

async function start(page, url, partner = false) {
  page.on("dialog", dialog => dialog.accept());
  await page.goto(url + "#account");
  await page.locator('html[data-auth="member"] .preview-settings').waitFor();
  if (partner) {
    await page.locator("#preview-role").selectOption("jingjing");
    await page.waitForFunction(() => document.querySelector("#preview-role")?.disabled === false);
  }
}

async function dateToPlan(page) {
  await route(page, "day", "#countdown");
  const date = await page.evaluate(() =>
    new Date(Date.now() + 28800000).toISOString().slice(0, 10));
  await page.locator("[data-date-add]").click();
  const form = page.locator("[data-date-form]");
  await form.locator('[name="name"]').fill("QA protected anniversary");
  await form.locator('[name="kind"]').selectOption("anniversary");
  await form.locator('[name="repeat"]').selectOption("once");
  await form.locator('[name="date"]').fill(date);
  await form.locator("[data-date-save]").click();
  const card = page.locator(".date-card").filter({ hasText: "QA protected anniversary" });
  await card.waitFor();
  assert.equal(await card.locator('[data-date-action="remove"]').count(), 0);
  await card.locator('[data-date-action="plan"]').click();
  await inputEquals(page, '[data-plan-form] [name="title"]', "QA protected anniversary");
  await inputEquals(page, '[data-plan-form] [name="date"]', date);
  await page.locator('[data-day="' + date + '"][data-special]').waitFor();
  await page.locator("[data-calendar-special]").getByText("QA protected anniversary").waitFor();
  await page.locator('[data-plan-form] [name="detail"]').fill("Keep this unsaved draft");
  return date;
}

async function wishToPlan(page, date) {
  await route(page, "room?tab=mail", "[data-wish-form]");
  const wish = page.locator("[data-wish-form]");
  await wish.locator('[name="title"]').fill("QA wish to plan");
  await wish.locator('[name="detail"]').fill("Bring the camera");
  await wish.locator('[type="submit"]').click();
  const card = page.locator(".room-wish-item").filter({ hasText: "QA wish to plan" });
  await card.getByRole("button", { name: "安排计划" }).click();
  await page.waitForFunction(() =>
    document.querySelector("[data-plan-prefill-hint]")?.textContent.includes("已有未保存"));
  await inputEquals(page, '[data-plan-form] [name="title"]', "QA protected anniversary");
  await inputEquals(page, '[data-plan-form] [name="detail"]', "Keep this unsaved draft");
  await page.locator("[data-plan-cancel]").click();
  await route(page, "room?tab=mail", "[data-wish-form]");
  await card.getByRole("button", { name: "安排计划" }).click();
  const form = page.locator("[data-plan-form]");
  await inputEquals(page, '[data-plan-form] [name="title"]', "QA wish to plan");
  await inputEquals(page, '[data-plan-form] [name="detail"]', "Bring the camera");
  await form.locator('[name="date"]').fill(date);
  await form.locator('[name="place"]').fill("QA cafe");
  await form.locator("[data-plan-save]").click();
  const plan = page.locator(".life-plan-card").filter({ hasText: "QA wish to plan" });
  await plan.locator('[data-plan-action="toggle"]').click();
  await page.locator('.life-plan-card[data-status="done"]').getByText("QA wish to plan").waitFor();
  const overlap = await plan.locator('[data-plan-action="memory"]').evaluate(button => {
    // Sync begins in the same event turn, before the local draft button is activated.
    window.dispatchEvent(new Event("focus"));
    const card = button.closest(".life-plan-card");
    const result = { draftEnabled: !button.disabled, editsLocked:
      [...card.querySelectorAll('[data-plan-action]:not([data-plan-action="memory"])')]
        .every(action => action.disabled) &&
      document.querySelector("[data-plan-save]").disabled };
    button.click();
    return { ...result, hash: location.hash };
  });
  assert.deepEqual(overlap, { draftEnabled: true, editsLocked: true, hash: "#desk" });
  await inputEquals(page, '.desk-form [name="title"]', "QA wish to plan");
  await inputEquals(page, '.desk-form [name="date"]', date);
  await inputEquals(page, '.desk-form [name="place"]', "QA cafe");
  await page.locator('.desk-form [name="mine"]').fill("A real memory, not the original plan.");
  await page.locator('.desk-form [type="submit"]').click();
  await page.locator('[data-el="list"]').getByText("QA wish to plan", { exact: true }).waitFor();
  console.log("PASS: protected dates and wishes prefill plans, draft preserved, completed memory");
}

async function openAnswer(page) {
  await route(page, "home", "[data-answer-open]");
  if (!await page.locator("[data-answer-panel]").isVisible()) {
    await page.locator("[data-answer-open]").click();
  }
  await page.waitForFunction(() =>
    document.querySelector("[data-answer-save]")?.disabled === false);
}

async function sendAnswer(page, text) {
  await page.locator('[data-answer-form] [name="answer"]').fill(text);
  await page.locator("[data-answer-save]").click();
  await page.locator("[data-answer-visible]").getByText(text, { exact: true }).waitFor();
}

async function checkAnswers(page, partner) {
  await openAnswer(page);
  await sendAnswer(page, "QA private first answer");
  await openAnswer(partner);
  const partnerBox = partner.locator("[data-answer-visible]");
  await partnerBox.getByText("对方已作答", { exact: false }).waitFor();
  assert.equal(await partnerBox.getByText("QA private first answer").count(), 0);
  await partner.locator("[data-answer-history]").click();
  const history = partner.locator("[data-answer-history-list]");
  await history.locator("details").first().waitFor();
  await history.locator("summary").first().click();
  assert.equal(await history.getByText("QA private first answer").count(), 0);
  await sendAnswer(partner, "QA private second answer");
  await partnerBox.getByText("QA private first answer", { exact: true }).waitFor();
  await page.bringToFront();
  await page.locator("[data-answer-visible]").getByText("QA private second answer").waitFor();
  const prompt = page.locator('[data-ritual="question"] [data-ritual-text]');
  const old = await prompt.textContent();
  await page.locator('[data-ritual="question"] [data-ritual-next]').click();
  await page.waitForFunction(old => document.querySelector(
    '[data-ritual="question"] [data-ritual-text]')?.textContent !== old, old);
  await inputEquals(page, '[data-answer-form] [name="answer"]', "");
  await page.locator("[data-answer-history]").click();
  const oldAnswers = page.locator("[data-answer-history-list]");
  await oldAnswers.locator("summary").first().click();
  await oldAnswers.getByText("QA private first answer", { exact: true }).waitFor();
  await oldAnswers.getByText("QA private second answer", { exact: true }).waitFor();
  await oldAnswers.getByRole("button", { name: "把我的回答写成小记" }).click();
  await inputEquals(page, '.desk-form [name="mine"]', "QA private first answer");
  await inputEquals(page, '.desk-form [name="yours"]', "");
  console.log("PASS: independent answers, mutual reveal, topic history, own-answer memory");
}

export async function checkCoupleWorkflows(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const partner = await context.newPage();
    const errors = [];
    for (const tab of [page, partner]) tab.on("pageerror", error => errors.push(error.message));
    await start(page, url);
    await start(partner, url, true);
    const date = await dateToPlan(page);
    await wishToPlan(page, date);
    await checkAnswers(page, partner);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true);
  } finally { await context.close(); }
}
