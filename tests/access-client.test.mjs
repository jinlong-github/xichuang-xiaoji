import test from "node:test";
import assert from "node:assert/strict";
import { permissionsFromMask } from "../demo/permissions.js";

let sequence = 0;
const member = {
  authenticated: true,
  user: { id: "member-subject", email: "member@example.test", slot: "longlong", role: "member" },
  canWrite: true, canAdmin: false, canReadPrivate: true, permissions: permissionsFromMask(63)
};

async function client(t, respond, options = {}) {
  const keys = ["location", "document", "window", "fetch"];
  const originals = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const entry = { textContent: "" };
  const document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    documentElement: {
      dataset: { auth: "guest", ...(options.offline ? { offline: "true" } : {}) }
    },
    querySelector: () => entry
  });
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
  t.after(() => api.stopAccessSync());
  return { ...api, calls, document, entry };
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" }
  });
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function settle() { return new Promise(resolve => setImmediate(resolve)); }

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

test("a rejected action refreshes granular grants without discarding member identity", async t => {
  let current = member;
  const access = await client(t, path => {
    if (path === "/api/session") return json(current);
    current = { ...member, permissions: permissionsFromMask(59) };
    return json({ error: "删除权限已关闭" }, 403);
  });
  await access.initAccess();
  assert.equal(access.can("notesDelete"), true);
  await assert.rejects(access.apiFetch("/api/notes/note-1", {
    method: "DELETE", body: "{}"
  }), /删除权限已关闭/);
  assert.equal(access.can("notesDelete"), false);
  assert.equal(access.can("notesEdit"), true);
  assert.equal(access.canReadPrivate(), true);
  assert.equal(access.document.documentElement.dataset.auth, "member");
  assert.throws(() => access.requirePermission("notesDelete"), /删除小记/);
});

test("unchanged sessions preserve the editor and use same-origin requests", async t => {
  const access = await client(t, () => json(member));
  let updates = 0;
  access.onAccessChange(() => updates++);
  await access.initAccess();
  const first = access.accessState();
  await access.refreshAccess();
  assert.equal(access.accessState(), first);
  assert.equal(updates, 1);
  assert.equal(access.entry.textContent, "longlong · 账户");
  assert.equal(access.calls[0].request.credentials, "same-origin");
  assert.equal(access.calls[0].request.cache, "no-store");
});


test("all write switches off retain a read-only member with private browsing", async t => {
  const access = await client(t, () => json({ ...member, canWrite: false,
    permissions: permissionsFromMask(0) }));
  await access.initAccess();
  assert.equal(access.canWrite(), false);
  assert.equal(access.canReadPrivate(), true);
  assert.equal(access.entry.textContent, "longlong · 只读");
  assert.equal(access.document.documentElement.dataset.auth, "member");
  assert.equal(access.document.documentElement.dataset.canCreate, "false");
  assert.equal(access.can("notesCreate"), false);
  assert.throws(() => access.requirePermission("notesCreate"), /新增小记/);
});

test("missing, non-boolean and unknown permissions never enable operations", async t => {
  let value = { ...member, permissions: undefined };
  const access = await client(t, () => json(value));
  await access.initAccess();
  assert.equal(access.canWrite(), false);
  value = { ...member, permissions: { notesCreate: "true", forged: true } };
  await access.refreshAccess();
  assert.equal(access.can("notesCreate"), false);
  assert.equal(access.can("forged"), false);
  value = { ...member, canReadPrivate: false };
  await access.refreshAccess();
  assert.equal(access.canWrite(), false);
  assert.equal(access.canReadPrivate(), false);
  assert.equal(access.document.documentElement.dataset.auth, "guest");
});

test("visible sessions sync every two seconds without overlap or duplicate changes", async t => {
  let tick, interval, release;
  t.mock.method(globalThis, "setInterval", (callback, ms) => {
    tick = callback;
    interval = ms;
    return { unref() {} };
  });
  t.mock.method(globalThis, "clearInterval", () => {});
  let delayed = false;
  const access = await client(t, () => delayed ? new Promise(resolve => { release = resolve; }) :
    json(member));
  let updates = 0;
  access.onAccessChange(() => updates++);
  await access.initAccess();
  assert.equal(interval, 2000);
  access.document.visibilityState = "hidden";
  tick();
  assert.equal(access.calls.length, 1);
  access.document.visibilityState = "visible";
  delayed = true;
  tick();
  tick();
  assert.equal(access.calls.length, 2);
  release(json(member));
  await access.refreshAccess();
  assert.equal(updates, 1);
  delayed = false;
  access.document.dispatchEvent(new Event("visibilitychange"));
  await access.refreshAccess();
  assert.equal(access.calls.length, 3);
});

test("stopping synchronization removes focus and visibility subscriptions", async t => {
  const access = await client(t, () => json(member));
  await access.initAccess();
  access.stopAccessSync();
  window.dispatchEvent(new Event("focus"));
  access.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(access.calls.length, 1);
});

test("403 waits for an old session then fetches current grants without overlap", async t => {
  const stale = deferred();
  let sessions = 0, active = 0, maximum = 0;
  const latest = { ...member, permissions: permissionsFromMask(59) };
  const access = await client(t, async path => {
    if (path !== "/api/session") return json({ error: "删除权限已关闭" }, 403);
    sessions++;
    active++;
    maximum = Math.max(maximum, active);
    try { return sessions === 2 ? await stale.promise : json(sessions === 1 ? member : latest); }
    finally { active--; }
  });
  await access.initAccess();
  const old = access.refreshAccess();
  const rejected = assert.rejects(access.apiFetch("/api/notes/note-1", { method: "DELETE" }),
    /删除权限已关闭/);
  await settle();
  assert.equal(sessions, 2);
  stale.resolve(json(member));
  await Promise.all([old, rejected]);
  assert.equal(sessions, 3);
  assert.equal(maximum, 1);
  assert.equal(access.can("notesDelete"), false);
  assert.equal(access.can("notesEdit"), true);
  assert.equal(access.canReadPrivate(), true);
});

test("401 invalidates an old session so its response cannot restore identity", async t => {
  const stale = deferred();
  let sessions = 0;
  const access = await client(t, path => {
    if (path !== "/api/session") return json({ error: "登录已失效" }, 401);
    return ++sessions === 1 ? json(member) : stale.promise;
  });
  await access.initAccess();
  const old = access.refreshAccess();
  await assert.rejects(access.apiFetch("/api/notes/note-1", { method: "DELETE" }), /登录已失效/);
  assert.equal(access.accessState().authenticated, false);
  stale.resolve(json(member));
  await old;
  assert.equal(sessions, 2);
  assert.equal(access.accessState().authenticated, false);
  assert.equal(access.canReadPrivate(), false);
  assert.equal(access.can("notesDelete"), false);
  assert.equal(access.document.documentElement.dataset.auth, "guest");
  assert.match(access.accessState().error, /登录已失效/);
});

for (const status of [401, 403]) {
  test("a recovery session returning " + status + " finishes without recursive refresh",
    { timeout: 1000 }, async t => {
      let sessions = 0;
      const access = await client(t, path => {
        if (path !== "/api/session") return json({ error: "删除权限已关闭" }, 403);
        return ++sessions === 1 ? json(member) : json({ error: "会话不可用" }, status);
      });
      await access.initAccess();
      await assert.rejects(access.apiFetch("/api/notes/note-1", { method: "DELETE" }),
        /删除权限已关闭/);
      assert.equal(sessions, 2);
      assert.equal(access.canWrite(), false);
      assert.equal(access.canReadPrivate(), false);
      assert.equal(access.document.documentElement.dataset.auth, "guest");
    });
}

test("concurrent 403 responses wait for the final serialized permission refresh", async t => {
  const stale = deferred();
  const firstRecovery = deferred();
  let sessions = 0, active = 0, maximum = 0;
  const latest = { ...member, permissions: permissionsFromMask(59) };
  const access = await client(t, async path => {
    if (path !== "/api/session") return json({ error: "删除权限已关闭" }, 403);
    sessions++;
    active++;
    maximum = Math.max(maximum, active);
    try {
      if (sessions === 2) return await stale.promise;
      if (sessions === 3) return await firstRecovery.promise;
      return json(sessions === 1 ? member : latest);
    } finally { active--; }
  });
  await access.initAccess();
  const old = access.refreshAccess();
  const rejectAction = () => assert.rejects(
    access.apiFetch("/api/notes/note-1", { method: "DELETE" }), /删除权限已关闭/);
  const first = rejectAction();
  await settle();
  stale.resolve(json(member));
  await settle();
  assert.equal(sessions, 3);
  const second = rejectAction();
  await settle();
  assert.equal(sessions, 3);
  firstRecovery.resolve(json(member));
  await Promise.all([old, first, second]);
  assert.equal(sessions, 4);
  assert.equal(maximum, 1);
  assert.equal(access.can("notesDelete"), false);
  assert.equal(access.canReadPrivate(), true);
});
