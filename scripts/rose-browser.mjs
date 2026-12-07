import assert from "node:assert/strict";

async function visualState(page) {
  return page.evaluate(() => {
    const hero = document.querySelector(".hero");
    const tile = element => getComputedStyle(element).backgroundImage.includes("image/svg+xml");
    const cards = [...document.querySelectorAll(".feature-card")];
    return { paper: tile(document.body), cover: tile(hero),
      photoBackdrops: cards.filter(card => getComputedStyle(card).backgroundImage.includes("url("))
        .length,
      motion: getComputedStyle(hero.querySelector(".home-atmosphere"), "::before").animationName,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
}

export async function checkRoseStyle(page, width) {
  const state = await visualState(page);
  assert.equal(state.paper && state.cover, true, "Hearts fill the page and cover at " + width);
  assert.equal(state.photoBackdrops, 0, "Rose shortcut cards use CSS instead of backdrop photos");
  assert.equal(state.overflow, false);
}

async function verifyHeartArtwork(page) {
  const sample = await page.evaluate(async () => {
    const layer = getComputedStyle(document.body).backgroundImage.match(/^url\("([^"]+)"\)/);
    const image = new Image();
    image.src = layer[1];
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 162;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const painted = pixels.filter((number, index) => index % 4 === 3 && number > 0).length;
    return { bytes: image.src.length, painted };
  });
  assert.ok(sample.bytes < 1600, "Heart tile stays under 1.6 KB");
  assert.ok(sample.painted > 100 && sample.painted < 2000, "Tile decodes as light heart artwork");
}

export async function checkHeartPreference(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    await checkRoseStyle(page, 390);
    assert.equal((await visualState(page)).motion, "none");
    await verifyHeartArtwork(page);
    await page.locator(".display-trigger").click();
    const hearts = page.getByRole("checkbox", { name: "满屏爱心背景" });
    await hearts.uncheck();
    const off = await visualState(page);
    assert.equal(off.paper || off.cover, false);
    await page.reload();
    await page.locator("#love-entrance[open] .entrance-enter").click();
    await page.locator("#love-entrance").waitFor({ state: "hidden" });
    await page.locator(".display-trigger").click();
    assert.equal(await hearts.isChecked(), false);
    assert.equal((await visualState(page)).paper, false);
    await hearts.check();
    await checkRoseStyle(page, 390);
    const theme = page.locator('select[name="theme"]');
    await theme.selectOption("ocean");
    await hearts.waitFor({ state: "hidden" });
    assert.equal((await visualState(page)).paper, false);
    assert.ok((await visualState(page)).photoBackdrops > 0);
    await theme.selectOption("rose");
    await checkRoseStyle(page, 390);
    await page.locator('select[name="language"]').selectOption("en");
    await page.getByRole("checkbox", { name: "Full-page hearts" }).waitFor();
    await page.locator('select[name="language"]').selectOption("zh-CN");
    await page.locator(".display-trigger").click();
    console.log("PASS: full-page static hearts, persistent opt-out and theme isolation");
  } finally { await page.emulateMedia({ reducedMotion: null }); }
}
