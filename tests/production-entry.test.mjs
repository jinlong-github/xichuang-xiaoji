import test from "node:test";
import assert from "node:assert/strict";
import { productionEntry } from "../scripts/production-entry.mjs";
import { gameSignInLink, onlineGameLink } from "../demo/game-link.js";

test("account release disables local simulation without mutating other entry settings", () => {
  const html = '<html lang="zh-CN"\n  data-dev-preview="true"><main>Story</main></html>';
  const ready = productionEntry(html);
  assert.equal(ready, html.replace("data-dev-preview", "data-account-release"));
  assert.throws(() => productionEntry(ready), /unmodified/);
  assert.throws(() => productionEntry(html.replace('data-dev-preview="true"',
    'data-dev-preview="true" data-static-preview="true"')), /unmodified/);
});

test("only defined game destinations survive sign-in and no arbitrary URL is accepted", () => {
  assert.equal(onlineGameLink("gomoku"), "/?mode=account#game?tab=online&kind=gomoku");
  assert.equal(gameSignInLink("junqi", "sites"),
    "/signin-with-chatgpt?return_to=%2F%3Fmode%3Daccount%23game%3Ftab%3Donline%26kind%3Djunqi");
  assert.equal(gameSignInLink("junqi"), "/login.html?game=junqi");
  for (const input of [null, "", "https://example.com/", "//example.com/", "gomoku&x=1"]) {
    assert.equal(onlineGameLink(input), null);
    assert.equal(gameSignInLink(input, "sites"), "#account");
  }
});
