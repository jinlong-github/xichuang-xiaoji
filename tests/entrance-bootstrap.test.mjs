import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../demo/entrance-boot.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../demo/index.html", import.meta.url), "utf8");

function bootstrap(hash = "", parsed = true) {
  const root = { dataset: { entranceBoot: "waiting" } };
  const loading = {
    open: true,
    removeAttribute(name) { if (name === "open") this.open = false; }
  };
  const main = { focuses: [], focus(options) { this.focuses.push(options); } };
  const dialog = { open: false };
  const document = Object.assign(new EventTarget(), {
    documentElement: root, parsed,
    querySelector(selector) {
      if (selector === "#entrance-loading") return this.parsed ? loading : null;
      if (selector === "#main") return this.parsed ? main : null;
      if (selector === "#love-entrance[open]") return dialog.open ? dialog : null;
      return null;
    }
  });
  const window = new EventTarget();
  const location = { hash };
  runInNewContext(source, { document, window, location });
  return { root, loading, main, dialog, document, window, location };
}

function click(context, insideEntry) {
  const event = new Event("click", { cancelable: true, bubbles: true });
  const target = { closest: selector => insideEntry && selector === "#entrance-loading-enter" };
  Object.defineProperty(event, "target", { value: target });
  context.document.dispatchEvent(event);
  return event;
}

function route(context, hash) {
  context.location.hash = hash;
  context.window.dispatchEvent(new Event("hashchange"));
}

function handoff(context) {
  context.window.dispatchEvent(new Event("journal:entrance"));
}

test("the first-paint cover has a native entry before home content and blocking head boot", () => {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
  const body = html.match(/<body[^>]*>([\s\S]*)/)?.[1].trimStart();
  assert.ok(head && body);
  assert.match(html, /<html\b[^>]*data-entrance-boot="waiting"/);
  assert.match(body, /^<details\b[^>]*id="entrance-loading"[^>]*\bopen(?:\s|>)/);
  assert.match(body, /^<details[^>]*>\s*<summary\b[^>]*id="entrance-loading-enter"/);
  const boot = head.match(/<script\b[^>]*src="entrance-boot\.js"[^>]*>/)?.[0];
  assert.ok(boot);
  assert.doesNotMatch(boot, /\b(?:async|defer|type)\b/);
  assert.ok(head.indexOf("<style>") < head.indexOf(boot));
  assert.ok(head.indexOf(boot) < head.indexOf("<link"));
});

test("home boot waits for an explicit entry and ignores clicks elsewhere", () => {
  const context = bootstrap();
  assert.equal(context.root.dataset.entranceBoot, "waiting");
  assert.equal(context.loading.open, true);
  assert.equal(click(context, false).defaultPrevented, false);
  assert.equal(context.root.dataset.entranceBoot, "waiting");
  assert.equal(context.loading.open, true);
  assert.equal(context.main.focuses.length, 0);
});

test("a deep link releases synchronously before body parsing and keeps the URL", () => {
  const hash = "#account?invite=preserve-this-token";
  const context = bootstrap(hash, false);
  assert.equal(context.root.dataset.entranceBoot, "bypassed");
  assert.equal(context.location.hash, hash);
  context.document.parsed = true;
  route(context, "#home");
  assert.equal(context.root.dataset.entranceBoot, "bypassed");
  assert.equal(context.main.focuses.length, 0);
});

test("leaving the home route releases an unclaimed cover without stealing focus", () => {
  const context = bootstrap("#home");
  route(context, "");
  assert.equal(context.root.dataset.entranceBoot, "waiting");
  assert.equal(context.loading.open, true);
  route(context, "#album");
  assert.equal(context.root.dataset.entranceBoot, "bypassed");
  assert.equal(context.loading.open, false);
  assert.equal(context.main.focuses.length, 0);
});

test("fallback entry works without modules and late events cannot reclaim it", () => {
  const context = bootstrap();
  assert.equal(click(context, true).defaultPrevented, true);
  assert.equal(context.root.dataset.entranceBoot, "entered");
  assert.equal(context.loading.open, false);
  assert.equal(context.main.focuses.length, 1);
  assert.equal(context.main.focuses[0].preventScroll, true);
  context.root.dataset.introActive = "true";
  context.dialog.open = true;
  handoff(context);
  route(context, "#account");
  click(context, true);
  assert.equal(context.root.dataset.entranceBoot, "entered");
  assert.equal(context.main.focuses.length, 1);
});

test("handoff requires both a successful modal and its active page lock", () => {
  const context = bootstrap();
  for (const [locked, opened] of [[false, false], [true, false], [false, true]]) {
    context.root.dataset.introActive = String(locked);
    context.dialog.open = opened;
    handoff(context);
    assert.equal(context.root.dataset.entranceBoot, "waiting");
    assert.equal(context.loading.open, true);
  }
  context.root.dataset.introActive = "true";
  context.dialog.open = true;
  handoff(context);
  assert.equal(context.root.dataset.entranceBoot, "handed");
  assert.equal(context.loading.open, false);
  assert.equal(context.main.focuses.length, 0);
});
