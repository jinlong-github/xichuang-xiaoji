import assert from "node:assert/strict";
import { join } from "node:path";

export async function decodeMedia(page, selector) {
  await page.locator(selector).evaluateAll(images => Promise.all(images.map(async image => {
    image.loading = "eager";
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw Error("Photo did not decode");
  })));
}

export async function checkDashboardCards(page) {
  const result = await page.locator(".dashboard-story").evaluate(root => {
    const rect = node => node?.getBoundingClientRect();
    const cards = [...root.querySelectorAll(".dashboard-event-card")].map(card => {
      const box = rect(card);
      const frame = rect(card.querySelector(".dashboard-event-photo"));
      const image = rect(card.querySelector(".dashboard-event-photo > img, .memory-placeholder"));
      const copy = rect(card.querySelector(".dashboard-event-copy"));
      const marker = rect(card.parentElement.querySelector(".dashboard-node"));
      return { id: card.dataset.noteId, media: card.dataset.media, width: box.width,
        height: box.height, top: box.top, bottom: box.bottom,
        left: box.left, nodeX: marker.left + marker.width / 2,
        joined: Math.abs(marker.top + marker.height / 2 - (box.top + box.height / 2)) < 1,
        frame: frame && { width: frame.width, height: frame.height },
        image: image && { width: image.width, height: image.height },
        fits: !frame || (image && Math.abs(frame.left - image.left) < 1 &&
          Math.abs(frame.top - image.top) < 1 && frame.right <= copy.left + 1 &&
          copy.right <= box.right + 1 && frame.bottom <= box.bottom + 1) };
    });
    return { cards, height: root.getBoundingClientRect().height };
  });
  assert.equal(result.cards.length, 3);
  assert.ok(result.height <= 440, "Homepage recap exceeds 440px: " + result.height);
  for (const [i, card] of result.cards.entries()) {
    const label = card.id + ": " + JSON.stringify(card);
    assert.ok(card.width <= 417 && card.height <= 120, "Oversized recap card: " + label);
    assert.ok(card.joined && card.nodeX < card.left && card.fits, label);
    if (i) assert.ok(card.top >= result.cards[i - 1].bottom, "Cards overlap: " + label);
    if (card.media === "text") assert.ok(!card.frame && !card.image, label);
    else {
      assert.ok(card.frame && card.image, "Missing media: " + label);
      for (const box of [card.frame, card.image]) {
        assert.ok(Math.abs(box.width - 64) < 1 && Math.abs(box.height - 64) < 1,
          "Actual media box must be 64 x 64px: " + label);
      }
    }
  }
}

async function renderTestMemories(page) {
  await page.evaluate(async () => {
    const { renderDashboardMemories } = await import("/dashboard.js");
    async function photo(width, height) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#b57183";
      context.fillRect(0, 0, width, height);
      return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    }
    const common = { date: "2026-12-01", tags: ["日常"], place: "",
      title: "A long title for checking narrow memory cards ".repeat(8),
      body: "A long excerpt for layout regression. ".repeat(8) };
    const portrait = { ...common, id: "qa-portrait",
      assets: [{ blob: await photo(80, 640), path: "portrait.png" }] };
    const landscape = { ...common, id: "qa-landscape",
      assets: [{ blob: await photo(640, 80), path: "landscape.png" }] };
    const text = { ...common, id: "qa-text", assets: [] };
    renderDashboardMemories([portrait, landscape, text]);
  });
}

async function restoreMemories(page) {
  await page.evaluate(async () => {
    const { renderDashboardMemories } = await import("/dashboard.js");
    const { loadCloudNotes } = await import("/cloud-notes.js");
    const { findNotes } = await import("/markdown.js");
    const { notes } = await import("/sample-data.js");
    renderDashboardMemories(findNotes([...notes, ...await loadCloudNotes()]));
  });
}

export async function checkRecapBreakpoints(page, folder) {
  await renderTestMemories(page);
  await checkDashboardCards(page);
  await decodeMedia(page, ".dashboard-event-photo img");
  const sizes = await page.locator(".dashboard-event-photo img").evaluateAll(images =>
    images.map(image => [image.naturalWidth, image.naturalHeight]));
  assert.deepEqual(sizes, [[640, 80], [80, 640]]);
  for (const width of [320, 390, 577, 768, 769, 1024, 1120, 1328, 1329, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await checkDashboardCards(page);
  }
  const broken = page.locator('[data-note-id="qa-portrait"] .dashboard-event-photo img');
  await broken.evaluate(image => { image.src = "data:image/png;base64,invalid"; });
  await page.locator('[data-note-id="qa-portrait"] .memory-placeholder').waitFor();
  await checkDashboardCards(page);
  await restoreMemories(page);
  await decodeMedia(page, ".dashboard-event-photo img");
  await checkDashboardCards(page);
  if (folder) await page.locator(".dashboard-story").screenshot({
    path: join(folder, "home-timeline-real-1440.png"), animations: "disabled"
  });
  console.log("PASS: 10 recap widths, real 64px portrait/landscape, text, failed photo, height");
}
