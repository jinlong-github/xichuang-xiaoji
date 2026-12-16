import assert from "node:assert/strict";

async function start(page, url, partner = false) {
  page.on("dialog", dialog => dialog.accept());
  await page.goto(url + "#account");
  await page.locator('html[data-auth="member"] .preview-settings').waitFor();
  if (partner) {
    await page.locator("#preview-role").selectOption("jingjing");
    await page.waitForFunction(() => document.querySelector("#preview-role")?.disabled === false);
  }
  await page.bringToFront();
  await page.evaluate(() => { location.hash = "room?tab=mail"; });
  await page.locator("[data-letter-form]").waitFor();
}

function letter(page, list, title) {
  return page.locator("[data-letter-" + list + "] .room-letter").filter({ hasText: title });
}

async function write(page, title, message) {
  const form = page.locator("[data-letter-form]");
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="message"]').fill(message);
  await form.locator('[type="submit"]').click();
  await letter(page, "outbox", title).waitFor();
}

async function checkReceipt(page, partner) {
  await page.bringToFront();
  await write(page, "QA letter", "A private note for you.");
  await partner.bringToFront();
  const inbox = letter(partner, "inbox", "QA letter");
  await inbox.waitFor({ timeout: 20000 });
  await inbox.locator("summary").click();
  assert.equal(await inbox.locator('[data-letter-read="false"]').count(), 1);
  await inbox.getByRole("button", { name: "确认已读" }).press("Enter");
  await inbox.locator('[data-letter-read="true"]').waitFor();
  assert.ok(await inbox.locator("summary").evaluate(node => {
    const rect = node.getBoundingClientRect();
    return document.activeElement === node && node.parentElement.open &&
      rect.top < innerHeight && rect.bottom > 0;
  }), "Confirming a letter should keep keyboard focus on its visible, open summary");
  await partner.keyboard.press("Tab");
  assert.ok(await inbox.getByRole("button", { name: "回复" })
    .evaluate(node => document.activeElement === node));
  await page.bringToFront();
  const outbox = letter(page, "outbox", "QA letter");
  await outbox.locator('[data-letter-read="true"]').waitFor({ timeout: 20000 });
  await outbox.locator("summary").click();
  const handle = await outbox.elementHandle();
  await page.locator("[data-room-refresh]").click();
  await page.waitForFunction(() =>
    document.querySelector("[data-room-refresh]")?.disabled === false);
  assert.equal(await handle.evaluate(node => node.isConnected && node.open), true);
  await handle.dispose();
}

async function checkReply(page, partner) {
  await partner.bringToFront();
  const inbox = letter(partner, "inbox", "QA letter");
  const overlap = await inbox.getByRole("button", { name: "回复" }).evaluate(button => {
    // Start the real read-only refresh immediately before activating the local reply.
    window.dispatchEvent(new Event("focus"));
    const form = document.querySelector("[data-letter-form]");
    const sendLocked = form.querySelector('[type="submit"]').disabled;
    button.click();
    return { title: form.elements.title.value, sendLocked };
  });
  assert.deepEqual(overlap, { title: "Re: QA letter", sendLocked: true });
  const form = partner.locator("[data-letter-form]");
  await form.locator('[name="message"]').fill("QA reply body");
  await form.locator('[type="submit"]').click();
  await letter(partner, "outbox", "Re: QA letter").waitFor();
  await page.bringToFront();
  await letter(page, "inbox", "Re: QA letter").waitFor({ timeout: 20000 });
  await page.locator("[data-letter-search]").fill("QA reply body");
  assert.equal(await page.locator("[data-letter-inbox] .room-letter").count(), 1);
  assert.equal(await page.locator("[data-letter-outbox] .room-letter").count(), 0);
  await page.locator("[data-letter-search]").fill("");
  await page.locator("[data-letter-filter]").selectOption("read");
  assert.equal(await page.locator("[data-letter-inbox] .room-letter").count(), 0);
  assert.equal(await page.locator("[data-letter-outbox] .room-letter").count(), 1);
  await page.locator("[data-letter-filter]").selectOption("all");
}

async function checkReadFilter(page, partner) {
  await page.bringToFront();
  await write(page, "QA filtered letter", "A second synthetic delivery.");
  await partner.bringToFront();
  const inbox = letter(partner, "inbox", "QA filtered letter");
  await inbox.waitFor({ timeout: 20000 });
  const filter = partner.locator("[data-letter-filter]");
  await filter.selectOption("unread");
  await inbox.locator("summary").click();
  await inbox.getByRole("button", { name: "确认已读" }).press("Enter");
  await inbox.waitFor({ state: "detached" });
  assert.ok(await filter.evaluate(node => document.activeElement === node),
    "If the confirmed letter leaves the filtered inbox, return focus to the filter");
  await filter.selectOption("all");
}

async function checkWishes(page) {
  const form = page.locator("[data-wish-form]");
  for (const title of ["QA wish ocean", "QA wish mountain"]) {
    await form.locator('[name="title"]').fill(title);
    await form.locator('[type="submit"]').click();
    await page.locator(".room-wish-item").getByText(title, { exact: true }).waitFor();
  }
  const ocean = page.locator(".room-wish-item").filter({ hasText: "QA wish ocean" });
  await ocean.getByRole("button", { name: "一起完成" }).click();
  await ocean.locator(".room-pill").getByText("已实现").waitFor();
  await page.locator("[data-wish-filter]").selectOption("open");
  assert.equal(await page.locator(".room-wish-item").count(), 1);
  await page.locator("[data-wish-search]").fill("ocean");
  assert.equal(await page.locator(".room-wish-item").count(), 0);
  await page.locator("[data-wish-filter]").selectOption("done");
  await ocean.waitFor();
  await page.locator("[data-wish-search]").fill("");
}

export async function checkMailbox(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage(), partner = await context.newPage();
    const errors = [];
    for (const tab of [page, partner]) tab.on("pageerror", error => errors.push(error.message));
    await start(page, url);
    await start(partner, url, true);
    await checkReceipt(page, partner);
    await checkReply(page, partner);
    await checkReadFilter(page, partner);
    await checkWishes(page);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true);
    console.log("PASS: private mailbox receipts, replies, sync, stable DOM and wish filters");
  } finally { await context.close(); }
}
