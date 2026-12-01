import test from "node:test";
import assert from "node:assert/strict";

let sequence = 0;
const member = {
  authenticated: true,
  user: { id: "member-subject", email: "member@example.test", slot: "longlong", role: "member" },
  canWrite: true, canAdmin: false
};

async function client(t, respond, options = {}) {
  const keys = ["location", "document", "window", "fetch"];
  const originals = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const entry = { textContent: "" };
  const document = {
    documentElement: {
      dataset: { auth: "guest", ...(options.offline ? { offline: "true" } : {}) }
    },
    querySelector: () => entry
  };
  const calls = [];
  const replacements = [
    { protocol: options.protocol || "https:" }, document, new EventTarget(),
    async (path, request) => { calls.push({ path, request }); return respond(path, request); }
  ];
  keys.forEach((key, index) => Object.defineProperty(globalThis, key,
    { configurable: true, writable: true, value: replacements[index] }));
  t.after(() => keys.forEach((key, index) => {
    if (originals[index]) Object.defineProperty(globalThis, key, originals[index]);
    else delete globalThis[key];
  }));
  const api = await import("../demo/access.js?test=" + ++sequence);
  return { ...api, calls, document, entry };
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" }
  });
}

test("identity starts read-only and a failed session never enables writes", async t => {
  const access = await client(t, () => { throw new Error("service unavailable"); });
  assert.equal(access.canWrite(), false);
  assert.throws(() => access.requireWrite(), /修改权限/);
  const session = await access.initAccess();
  assert.equal(session.ready, true);
  assert.equal(session.canWrite, false);
  assert.equal(session.canAdmin, false);
  assert.match(session.error, /仅可浏览/);
  assert.equal(access.document.documentElement.dataset.auth, "guest");
});

test("a successful HTML response is not accepted as an authorization response", async t => {
  const access = await client(t, () => new Response("<html>static fallback</html>"));
  await access.initAccess();
  assert.equal(access.canWrite(), false);
  assert.ok(access.accessState().error);
});

test("logged-in unassigned accounts stay guests and DOM edits cannot elevate them", async t => {
  const value = { authenticated: true, user: { id: "other", email: "admin@example.test",
    slot: null, role: "guest" }, canWrite: false, canAdmin: false };
  const access = await client(t, () => json(value));
  await access.initAccess();
  access.document.documentElement.dataset.auth = "admin";
  assert.equal(access.accessState().authenticated, true);
  assert.equal(access.canWrite(), false);
  assert.throws(() => access.requireWrite(), /修改权限/);
});

test("unknown slots and inconsistent roles are rejected even with permission flags", async t => {
  let value = { ...member, user: { ...member.user, slot: "someone-else" }, canAdmin: true };
  const access = await client(t, () => json(value));
  await access.initAccess();
  assert.equal(access.canWrite(), false);
  assert.equal(access.accessState().canAdmin, false);
  value = { ...member, user: { ...member.user, role: "admin" }, canAdmin: true };
  await access.refreshAccess();
  assert.equal(access.canWrite(), false);
  assert.equal(access.accessState().canAdmin, false);
});

test("offline HTML and file URLs never request identity or write services", async t => {
  const access = await client(t, () => { throw new Error("must not fetch"); }, { offline: true });
  const session = await access.initAccess();
  assert.equal(session.offline, true);
  assert.equal(access.canWrite(), false);
  await assert.rejects(access.apiFetch("/api/notes", { method: "PUT", body: "{}" }), /离线版/);
  assert.equal(access.calls.length, 0);
});

test("file URL copies remain read-only without any network request", async t => {
  const access = await client(t, () => json(member), { protocol: "file:" });
  await access.initAccess();
  assert.equal(access.canWrite(), false);
  assert.equal(access.calls.length, 0);
});

test("server rejection immediately removes previously granted write access", async t => {
  const access = await client(t, path => path === "/api/session" ? json(member) :
    json({ error: "权限已撤销" }, 403));
  await access.initAccess();
  assert.equal(access.canWrite(), true);
  assert.doesNotThrow(() => access.requireWrite());
  await assert.rejects(access.apiFetch("/api/notes/note-1", {
    method: "DELETE", body: "{}"
  }), /权限已撤销/);
  assert.equal(access.canWrite(), false);
  assert.equal(access.accessState().canAdmin, false);
  assert.equal(access.document.documentElement.dataset.auth, "guest");
  assert.throws(() => access.requireWrite(), /修改权限/);
});

test("unchanged sessions preserve the editor and use same-origin requests", async t => {
  const access = await client(t, () => json(member));
  let updates = 0;
  access.onAccessChange(() => updates++);
  await access.initAccess();
  await access.refreshAccess();
  assert.equal(updates, 1);
  assert.equal(access.entry.textContent, "longlong · 账户");
  assert.equal(access.calls[0].request.credentials, "same-origin");
  assert.equal(access.calls[0].request.cache, "no-store");
});
