import test from "node:test";
import assert from "node:assert/strict";

class Element extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.className = "";
    this.textContent = "";
  }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(key, value) { this[key] = value; }
  elements() { return this.children.flatMap(item => [item, ...item.elements()]); }
  querySelector(selector) {
    return this.elements().find(item => selector.startsWith(".") ?
      item.className.split(" ").includes(selector.slice(1)) :
      item.tagName === selector.toUpperCase());
  }
}

function replaceGlobals(t, replacements) {
  const original = Object.fromEntries(Object.keys(replacements).map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(replacements)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  t.after(() => {
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
}

async function account(t, provider, authenticated = false) {
  const calls = [];
  const navigations = [];
  const user = authenticated ? { id: "visitor", email: "visitor@example.test", role: "guest" } :
    null;
  replaceGlobals(t, {
    document: { documentElement: { dataset: { authProvider: provider } },
      createElement: tag => new Element(tag), querySelector: () => null },
    location: { protocol: "https:", hash: "#account", pathname: "/", search: "",
      replace: path => navigations.push(path), reload: () => navigations.push("reload") },
    sessionStorage: { getItem: () => null, removeItem() {} },
    fetch: async (path, options) => {
      calls.push({ path, options });
      const result = path === "/api/session" ? { authenticated, user, canWrite: false,
        canAdmin: false, canReadPrivate: false } : { ok: true };
      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" }
      });
    }
  });
  const { refreshAccess } = await import("../demo/access.js");
  const { renderAccount } = await import("../demo/account.js");
  await refreshAccess();
  const root = new Element("main");
  renderAccount(root);
  return { root, calls, navigations };
}

test("Sites sign-in links navigate at top level with a fixed account return path", async t => {
  const { root, calls } = await account(t, "sites");
  const links = root.elements().filter(item => item.tagName === "A");
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.equal(link.href, "/signin-with-chatgpt?return_to=%2F%23account");
    assert.equal(link.target, "_top");
  }
  assert.equal(links[0].textContent, "使用 ChatGPT 登录");
  assert.deepEqual(calls.map(call => call.path), ["/api/session"]);
});

test("Sites sign-out uses platform navigation without invoking the password API", async t => {
  const { root, calls } = await account(t, "sites", true);
  const link = root.elements().find(item => item.textContent === "退出登录");
  assert.equal(link.tagName, "A");
  assert.equal(link.href, "/signout-with-chatgpt?return_to=%2F%23account");
  assert.equal(link.target, "_top");
  link.dispatchEvent(new Event("click"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.map(call => call.path), ["/api/session"]);
});

test("Tencent sign-in retains its original password login page", async t => {
  const { root } = await account(t, undefined);
  const links = root.elements().filter(item => item.tagName === "A");
  assert.equal(links[0].textContent, "使用本站账户登录");
  for (const link of links) {
    assert.equal(link.href, "/login.html");
    assert.equal(link.target, "_top");
  }
});

test("Tencent sign-out still revokes the local session before reloading", async t => {
  const { root, calls, navigations } = await account(t, undefined, true);
  const button = root.elements().find(item => item.textContent === "退出登录");
  assert.equal(button.tagName, "BUTTON");
  button.dispatchEvent(new Event("click"));
  await new Promise(resolve => setImmediate(resolve));
  const logout = calls.find(call => call.path === "/api/logout");
  assert.equal(logout.options.method, "POST");
  assert.equal(logout.options.body, "{}");
  assert.deepEqual(navigations, ["/#account", "reload"]);
});
