import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { handleApi } from "../server/router.js";
import { createMarkdown } from "../demo/markdown.js";

const peopleByRequest = new WeakMap();

class Query {
  constructor(database, sql, values = []) {
    this.database = database;
    this.sql = sql;
    this.values = values;
  }
  bind(...values) { return new Query(this.database, this.sql, values); }
  first() {
    return Promise.resolve(this.database.prepare(this.sql).get(...this.values) || null);
  }
  all() {
    return Promise.resolve({ results: this.database.prepare(this.sql).all(...this.values) });
  }
  run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return Promise.resolve({ success: true, meta: { changes: result.changes } });
  }
}

class TestDatabase {
  constructor({ file = ":memory:", initialize = true } = {}) {
    this.database = new DatabaseSync(file);
    this.pending = Promise.resolve();
    this.database.exec("PRAGMA foreign_keys=ON");
    if (!initialize) return;
    const directory = new URL("../drizzle/", import.meta.url);
    for (const file of readdirSync(directory).filter(name => name.endsWith(".sql")).sort()) {
      this.database.exec(readFileSync(new URL(file, directory), "utf8"));
    }
  }
  prepare(sql) { return new Query(this.database, sql); }
  batch(statements) {
    const next = this.pending.then(() => this.transact(statements));
    this.pending = next.catch(() => {});
    return next;
  }
  async transact(statements) {
    this.beforeBatch?.();
    this.beforeBatch = undefined;
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const results = [];
      for (const query of statements) results.push(await query.run());
      this.database.exec("COMMIT");
      return results;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}

export function fixture(options) {
  const objects = new Map();
  return { resolveIdentity: req => peopleByRequest.get(req),
    DB: new TestDatabase(options), ACCESS_ADMIN_EMAIL: "owner@example.test", objects,
    BUCKET: {
      async put(key, bytes) { objects.set(key, new Uint8Array(bytes)); },
      async get(key) { return objects.has(key) ? { body: objects.get(key) } : null; },
      async delete(key) { objects.delete(key); }
    } };
}

export const people = {
  admin: { id: "site-owner-subject", email: "owner@example.test" },
  longlong: { id: "longlong-subject", email: "longlong@example.test" },
  jingjing: { id: "jingjing-subject", email: "jingjing@example.test" },
  stranger: { id: "other-subject", email: "other@example.test" }
};

export function request(path, { user, method = "GET", body, headers = {}, origin } = {}) {
  const account = typeof user === "string" ? people[user] : user;
  const values = new Headers(headers);
  if (!["GET", "HEAD"].includes(method) && origin !== null) {
    values.set("Origin", origin || "https://couple.example.test");
  }
  if (body !== undefined && !(body instanceof FormData)) {
    values.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }
  const req = new Request("https://couple.example.test" + path, { method, body, headers: values });
  if (account) peopleByRequest.set(req, account);
  return req;
}

export async function call(env, path, options) {
  const response = await handleApi(request(path, options), env);
  return { status: response.status, body: await response.json(), response };
}

export async function claim(env) {
  return call(env, "/api/session/claim-admin", { user: "admin", method: "POST", body: {} });
}

export async function invite(env, slot) {
  const result = await call(env, "/api/users/" + slot + "/invite",
    { user: "admin", method: "POST", body: {} });
  if (result.status !== 200) throw new Error(JSON.stringify(result));
  return result.body.token;
}

export async function member(env, slot) {
  const token = await invite(env, slot);
  const response = await call(env, "/api/invites/accept",
    { user: slot, method: "POST", body: { token } });
  if (response.status !== 200) throw new Error(JSON.stringify(response));
  return response;
}

export function noteForm({ published = false, revision, assets = [], files = {}, ...extra } = {}) {
  const source = createMarkdown({ title: "一起散步", date: "2026-11-30", tags: ["日常"],
    body: "# 一起散步\n\n今天也很开心。\n\n![一起](photos/together.png)" });
  const form = new FormData();
  form.append("note", JSON.stringify({ path: "2026-11-30-memory.md", source,
    published, revision, assets, ...extra }));
  for (const [key, blob] of Object.entries(files)) form.append(key, blob, "together.png");
  return form;
}

export function png() {
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])],
    { type: "image/png" });
}

export async function write(env, options = {}, user = "longlong", id = "draft:one") {
  return call(env, "/api/notes/" + encodeURIComponent(id),
    { user, method: "PUT", body: noteForm(options) });
}
