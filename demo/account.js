import { accessState, apiFetch, refreshAccess } from "./access.js";

const pendingKey = "xichuang-pending-invite";
const slotLabels = { admin: "管理员", longlong: "longlong", jingjing: "jingjing" };
let root;
let renderVersion = 0;
let pendingToken = "";

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function action(text, callback, secondary = false) {
  const item = node("button", text, secondary ? "button secondary" : "button");
  item.type = "button";
  item.addEventListener("click", callback);
  return item;
}

function status(text = "") {
  const item = node("p", text, "account-status");
  item.setAttribute("role", "status");
  return item;
}

function accountLink(text, kind) {
  const link = node("a", text, "button" + (kind === "signout" ? " secondary" : ""));
  const route = kind === "signout" ? "/signout-with-chatgpt" : "/signin-with-chatgpt";
  link.href = route + "?return_to=" + encodeURIComponent("/#account");
  link.target = "_top";
  return link;
}

function readInvitation() {
  const query = location.hash.split("?")[1] || "";
  const token = new URLSearchParams(query).get("invite");
  if (token && /^[A-Za-z0-9_-]{40,128}$/.test(token)) {
    pendingToken = token;
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({ token, until: Date.now() + 1200000 }));
    } catch { /* The invitation can also be pasted after sign-in. */ }
    history.replaceState(null, "", location.pathname + location.search + "#account");
  }
  if (!pendingToken) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(pendingKey));
      if (saved?.until > Date.now()) pendingToken = saved.token;
      else sessionStorage.removeItem(pendingKey);
    } catch { /* Private browsing may prevent temporary storage. */ }
  }
  return pendingToken;
}

function forgetInvitation() {
  pendingToken = "";
  try { sessionStorage.removeItem(pendingKey); } catch { /* No persistent invite is required. */ }
}

function identityCard(session) {
  const card = node("section", undefined, "panel account-identity");
  const label = session.canAdmin ? "管理员" : session.canWrite ? session.user.slot : "游客";
  card.append(node("p", "当前身份", "muted"), node("h2", label));
  if (session.user?.email) card.append(node("p", session.user.email, "account-email"));
  const detail = session.canWrite ? "可以管理记录、配图和纪念日。" : session.user?.slot ?
    "此账户授权已暂停，当前只能浏览公开内容。请联系管理员恢复。" :
    "可以浏览公开的故事、相册和纪念日。登录后仍需获得授权才能修改。";
  card.append(node("p", detail));
  if (session.offline) {
    card.append(status("离线版仅供浏览。账户及修改功能请使用在线网站。"));
  } else if (session.error) {
    card.append(status(session.error));
    card.append(action("重新检查账户", () => refreshAccess()));
  } else if (session.authenticated) {
    card.append(accountLink("退出登录", "signout"));
  } else {
    card.append(accountLink("使用 ChatGPT 登录", "signin"));
    card.append(node("p", "网站使用 ChatGPT 登录验证身份，本站不收集登录密码。", "muted"));
  }
  return card;
}

function permissionCard() {
  const card = node("section", undefined, "panel account-permissions");
  card.append(node("h2", "谁可以做什么"));
  const list = node("dl", undefined, "permission-list");
  const rows = [
    ["游客", "浏览公开内容；不能新增、编辑、删除或上传。"],
    ["longlong / jingjing", "管理恋爱记录、照片与纪念日；查看双人内容。"],
    ["管理员", "管理内容，并邀请、停用或撤销两人的账户授权。"]
  ];
  rows.forEach(([role, text]) => list.append(node("dt", role), node("dd", text)));
  card.append(list, node("p", "修改权限固定为两位成员和一位管理员。", "muted"));
  return card;
}

function tokenFromInput(value) {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{40,128}$/.test(trimmed)) return trimmed;
  try {
    const fragment = new URL(trimmed).hash.split("?")[1] || "";
    return new URLSearchParams(fragment).get("invite") || "";
  } catch { return ""; }
}

async function acceptInvitation(form, field, report) {
  const token = tokenFromInput(field.value);
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) {
    report.textContent = "请粘贴管理员提供的完整邀请链接或邀请码。";
    return;
  }
  const submit = form.querySelector("button");
  submit.disabled = true;
  report.textContent = "正在验证邀请…";
  try {
    await apiFetch("/api/invites/accept", { method: "POST", body: JSON.stringify({ token }) });
    forgetInvitation();
    await refreshAccess();
  } catch (error) {
    report.textContent = error.message;
    submit.disabled = false;
  }
}

function invitationCard(session) {
  const card = node("section", undefined, "panel account-invitation");
  card.append(node("h2", "接受专属邀请"));
  if (!session.authenticated) {
    const message = pendingToken ? "邀请已暂存。请先登录，再确认加入。" :
      "先使用自己的 ChatGPT 账户登录，再输入管理员发送的邀请。";
    card.append(node("p", message), accountLink("登录并继续", "signin"));
    return card;
  }
  const form = node("form", undefined, "account-form");
  const label = node("label", "邀请链接或邀请码");
  const field = node("input");
  field.name = "invitation";
  field.type = "password";
  field.autocomplete = "off";
  field.required = true;
  field.maxLength = 2048;
  field.value = pendingToken;
  label.append(field);
  const submit = node("button", "接受邀请", "button");
  submit.type = "submit";
  const report = status();
  form.append(label, submit, report);
  form.addEventListener("submit", event => {
    event.preventDefault();
    acceptInvitation(form, field, report);
  });
  card.append(node("p", "邀请由管理员分配给 longlong 或 jingjing，仅可使用一次。"), form);
  return card;
}

function invitationURL(token) {
  return location.origin + location.pathname + "#account?invite=" + encodeURIComponent(token);
}

function inviteOutput(card, invitation) {
  card.querySelector(".account-invite-output")?.remove();
  const output = node("div", undefined, "account-invite-output");
  const label = node("label", "专属邀请链接");
  const field = node("textarea");
  field.readOnly = true;
  field.rows = 3;
  field.value = invitationURL(invitation.token);
  label.append(field);
  const report = status("仅发送给该成员；邀请 24 小时内有效，使用后失效。");
  const copy = action("复制邀请链接", async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      report.textContent = "已复制，请通过你信任的方式发送给本人。";
    } catch {
      field.focus();
      field.select();
      report.textContent = "请复制上方已选中的邀请链接。";
    }
  }, true);
  output.append(label, copy, report);
  card.append(output);
}

async function manageSlot(card, user, operation, report) {
  const target = slotLabels[user.slot];
  const messages = {
    invite: "为 " + target + " 生成新邀请？原有未使用邀请将失效。",
    disable: "暂停 " + target + " 的修改权限？对方将立即变为只读。",
    revoke: "撤销 " + target + " 的账户授权？重新加入需要新的邀请。"
  };
  if (messages[operation] && !window.confirm(messages[operation])) return;
  const buttons = [...card.querySelectorAll("button")];
  buttons.forEach(button => { button.disabled = true; });
  report.textContent = "正在保存…";
  const base = "/api/users/" + user.slot;
  try {
    if (operation === "invite") {
      const result = await apiFetch(base + "/invite", { method: "POST", body: "{}" });
      inviteOutput(card, result);
      report.textContent = "邀请已生成。";
    } else {
      const options = operation === "revoke" ? { method: "DELETE", body: "{}" } :
        { method: "PATCH", body: JSON.stringify({ enabled: operation === "enable" }) };
      await apiFetch(base, options);
      renderAccount(root);
    }
  } catch (error) { report.textContent = error.message; }
  finally { buttons.forEach(button => { button.disabled = false; }); }
}

function userCard(user) {
  const card = node("section", undefined, "panel account-user");
  const active = Boolean(user.id) && user.enabled;
  card.append(node("h3", slotLabels[user.slot]));
  const label = !user.id ? "等待加入" : active ? "已启用" : "已停用";
  card.append(node("span", label, "account-badge"));
  if (user.email) card.append(node("p", user.email, "account-email"));
  if (user.slot === "admin") {
    card.append(node("p", "管理员负责账户授权，当前页面不提供停用或删除管理员的操作。", "muted"));
    return card;
  }
  if (user.hasInvite) card.append(node("p", "已有待使用邀请。重新生成后，旧邀请失效。", "muted"));
  const report = status();
  const controls = node("div", undefined, "account-actions");
  const run = operation => manageSlot(card, user, operation, report);
  if (user.id) {
    controls.append(action(user.enabled ? "暂停权限" : "恢复权限",
      () => run(user.enabled ? "disable" : "enable"), true));
    controls.append(action("撤销授权", () => run("revoke"), true));
  } else {
    controls.append(action(user.hasInvite ? "重新生成邀请" : "生成专属邀请", () => run("invite")));
  }
  card.append(controls, report);
  return card;
}

async function administration(version, section) {
  section.append(node("h2", "用户管理"), status("正在读取成员…"));
  try {
    const result = await apiFetch("/api/users");
    if (version !== renderVersion || !accessState().canAdmin) return;
    const grid = node("div", undefined, "account-users");
    const users = result.users.filter(user => Object.hasOwn(slotLabels, user.slot));
    grid.append(...users.map(userCard));
    section.replaceChildren(node("h2", "用户管理"), grid);
  } catch (error) {
    if (version === renderVersion) {
      section.replaceChildren(node("h2", "用户管理"), status(error.message));
    }
  }
}

export function renderAccount(container) {
  root = container;
  const version = ++renderVersion;
  const session = accessState();
  readInvitation();
  const layout = node("div", undefined, "account-overview");
  layout.append(identityCard(session), permissionCard());
  root.replaceChildren(layout);
  if (!session.ready) return;
  if (!session.offline && !session.error && !session.canWrite && !session.user?.slot) {
    root.append(invitationCard(session));
  }
  if (session.canAdmin) {
    const section = node("section", undefined, "account-administration");
    root.append(section);
    administration(version, section);
  }
}
