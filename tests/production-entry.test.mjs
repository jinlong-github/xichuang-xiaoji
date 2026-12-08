import test from "node:test";
import assert from "node:assert/strict";
import { productionEntry } from "../scripts/production-entry.mjs";
import { accountSignInLink, gameAccountHash, gameFromAccountHash, gameSignInLink,
  loginDestination, onlineGameLink } from "../demo/game-link.js";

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

test("binding continuation keeps only the requested game on the account route", () => {
  assert.equal(gameFromAccountHash("#account?invite=secret&game=junqi"), "junqi");
  assert.equal(gameFromAccountHash("#game?game=junqi"), null);
  assert.equal(gameFromAccountHash("#account?game=%2F%2Fevil.test"), null);
  assert.equal(gameAccountHash("gomoku"), "#account?game=gomoku");
  assert.equal(gameAccountHash("//evil.test"), "#account");
  assert.equal(accountSignInLink("sites", "junqi"),
    "/signin-with-chatgpt?return_to=%2F%23account%3Fgame%3Djunqi");
  assert.equal(accountSignInLink("tencent", "junqi"), "/login.html?bindGame=junqi");
  assert.equal(loginDestination("?bindGame=junqi&invite=secret"), "/#account?game=junqi");
  assert.equal(loginDestination("?game=gomoku"), onlineGameLink("gomoku"));
  assert.equal(loginDestination("?bindGame=https://evil.test&game=//evil.test"), "/#account");
});
