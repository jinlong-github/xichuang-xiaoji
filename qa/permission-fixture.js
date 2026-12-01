import { permissionCatalog, permissionsFromMask } from "../permissions.js";
import { refreshAccess } from "../access.js";
import { createMarkdown, parseNote } from "../markdown.js";

if (!["127.0.0.1", "localhost"].includes(location.hostname)) {
  throw new Error("The isolated permission fixture is local-only.");
}

const state = { role: "admin", mode: "success", writes: 0, sequence: 0 };
const users = ["admin", "longlong", "jingjing"].map(slot => ({
  slot, role: slot === "admin" ? "admin" : "member", id: "qa-" + slot,
  email: slot + "@example.test", enabled: true, hasInvite: false, inviteExpiresAt: null,
  permissions: { ...permissionsFromMask(63) }, permissionRevision: null
}));
const source = createMarkdown({ title: "验收用私密回忆", date: "2026-11-30",
  body: "# 验收用私密回忆\n\n这只是隔离测试内容。" });
const notes = [{ ...parseNote("qa.md", source), id: "draft:qa-private", path: "qa.md",
  revision: "qa-note-1", source, published: false, assets: [],
  fields: { title: "验收用私密回忆", date: "2026-11-30", place: "", mine: "隔离测试", yours: "" } }];
const originalFetch = window.fetch.bind(window);

function session() {
  const user = users.find(item => item.slot === state.role);
  const privateAccess = Boolean(user?.enabled);
  const permissions = privateAccess ? user.permissions : permissionsFromMask(0);
  return { authenticated: Boolean(user), user: user ? {
    id: user.id, email: user.email, slot: user.slot,
    role: privateAccess ? user.role : "guest"
  } : null, permissions, canReadPrivate: privateAccess,
  canWrite: privateAccess && Object.values(permissions).some(Boolean),
  canAdmin: privateAccess && user.slot === "admin", canClaimAdmin: false };
}

function response(body, status = 200) {
  return Response.json(JSON.parse(JSON.stringify(body)), { status });
}

function selected() { return users.find(user => user.slot === "longlong"); }

function countWrite() {
  state.writes++;
  document.querySelector("#qa-writes").textContent = String(state.writes);
}

async function permissionWrite(path, options) {
  countWrite();
  const slot = path.split("/")[3];
  const user = users.find(item => item.slot === slot);
  const value = JSON.parse(options.body);
  await new Promise(resolve => setTimeout(resolve, 120));
  if (!session().canAdmin) return response({ error: "模拟服务：仅管理员可改权限" }, 403);
  if (state.mode === "failure") {
    state.mode = "success";
    return response({ error: "模拟保存失败，请稍后重试" }, 500);
  }
  if (state.mode === "conflict") {
    state.mode = "success";
    user.permissions.photosManage = false;
    user.permissionRevision = "qa-" + ++state.sequence;
    return response({ error: "权限配置已被其他页面更新" }, 409);
  }
  if (value.revision !== user.permissionRevision) {
    return response({ error: "权限配置已被更新" }, 409);
  }
  user.permissions[value.key] = value.enabled;
  user.permissionRevision = "qa-" + ++state.sequence;
  return response({ user });
}

function userWrite(path, options) {
  countWrite();
  if (!session().canAdmin) return response({ error: "仅管理员可管理用户" }, 403);
  const user = users.find(item => item.slot === path.split("/")[3]);
  if (path.endsWith("/invite")) {
    user.hasInvite = true;
    return response({ token: "Q".repeat(43), expiresAt: Date.now() + 86400000 });
  }
  user.enabled = JSON.parse(options.body).enabled;
  return response({ users });
}

function noteWrite(path, options) {
  countWrite();
  const value = JSON.parse(options.body.get("note"));
  const key = value.revision ? "notesEdit" : "notesCreate";
  if (!session().permissions[key]) return response({ error: "模拟服务：该权限已关闭" }, 403);
  return response({ note: { ...value, id: decodeURIComponent(path.split("/").at(-1)),
    revision: "qa-saved-" + ++state.sequence, assets: [] } });
}

async function mockFetch(input, options = {}) {
  const path = new URL(typeof input === "string" ? input : input.url, location.href).pathname;
  if (!path.startsWith("/api/")) return originalFetch(input, options);
  const method = options.method || "GET";
  if (path === "/api/session") return response(session());
  if (path === "/api/users" && method === "GET") return session().canAdmin ?
    response({ users }) : response({ error: "仅管理员可读取用户" }, 403);
  if (path.endsWith("/permissions") && method === "PATCH") return permissionWrite(path, options);
  if (path.startsWith("/api/users/") && method !== "GET") return userWrite(path, options);
  if (path === "/api/notes" && method === "GET") return response({
    notes: session().canReadPrivate ? notes : []
  });
  if (path.startsWith("/api/notes/") && method === "PUT") return noteWrite(path, options);
  if (path === "/api/anniversary" && method === "GET") {
    return response({ value: null, revision: null });
  }
  return response({ error: "隔离界面验收未实现此 API；未发送任何真实服务请求" }, 404);
}

function button(label, id, run) {
  const control = document.createElement("button");
  control.type = "button";
  control.id = id;
  control.textContent = label;
  control.addEventListener("click", run);
  return control;
}

function rolePicker() {
  const label = document.createElement("label");
  label.textContent = "模拟身份 ";
  const select = document.createElement("select");
  select.id = "qa-role";
  for (const role of ["admin", "longlong", "jingjing", "guest"]) {
    select.add(new Option(role, role));
  }
  select.addEventListener("change", async () => {
    state.role = select.value;
    await refreshAccess();
    location.hash = "account";
  });
  label.append(select);
  return label;
}

function remoteControls(bar) {
  const key = document.createElement("select");
  key.id = "qa-permission";
  key.setAttribute("aria-label", "模拟远端变更的权限");
  permissionCatalog.forEach(item => key.add(new Option(item.label, item.key)));
  bar.append(key, button("模拟另一设备撤回所选权限", "qa-revoke", () => {
    selected().permissions[key.value] = false;
  }), button("模拟成员全部只读", "qa-readonly", () => {
    selected().permissions = { ...permissionsFromMask(0) };
  }), button("恢复模拟成员权限", "qa-restore", () => {
    selected().enabled = true;
    selected().permissions = { ...permissionsFromMask(63) };
  }), button("模拟另一设备停用成员", "qa-disable", () => { selected().enabled = false; }));
}

function mountFixture() {
  const bar = document.createElement("aside");
  bar.className = "qa-fixture";
  const message = document.createElement("strong");
  message.textContent = "隔离界面验收：模拟账号与服务响应，不连接正式数据。";
  bar.append(message, rolePicker());
  bar.append(button("下一次保存失败", "qa-failure", () => { state.mode = "failure"; }));
  bar.append(button("下一次保存冲突", "qa-conflict", () => { state.mode = "conflict"; }));
  remoteControls(bar);
  const count = document.createElement("span");
  count.textContent = "模拟修改请求数：";
  const output = document.createElement("output");
  output.id = "qa-writes";
  output.textContent = "0";
  count.append(output);
  bar.append(count);
  document.body.prepend(bar);
}

window.fetch = mockFetch;
mountFixture();
location.hash = "account";
await import("../app.js");
