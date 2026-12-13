import { accessState, apiFetch, refreshAccess, onAccessChange } from "./access.js";
import { permissionCatalog } from "./permissions.js";
import { node, action, status } from "./account-elements.js";
import { mountUserManagement } from "./account-users.js";
import { clearDraft } from "./draft-cache.js";
import { accountSignInLink, gameAccountHash } from "./game-link.js";
import { gameFromAccountHash, onlineGameHash } from "./game-link.js";
import { previewMode } from "./preview-mode.js";
import { renderPreviewSettings } from "./preview-ui.js";

const pendingKey = "xichuang-pending-invite";
let root;
let stopManagement;
let pendingToken = "";

function sitesAuthentication() {
  return document.documentElement.dataset.authProvider === "sites";
}

function accountLink(text, kind) {
  const link = node("a", text, "button" + (kind === "signout" ? " secondary" : ""));
  if (kind === "signin") {
    link.href = accountSignInLink(document.documentElement.dataset.authProvider,
      gameFromAccountHash(location.hash));
    link.target = "_top";
    return link;
  }
  if (sitesAuthentication()) {
    link.addEventListener("click", clearDraft);
    link.href = "/signout-with-chatgpt?return_to=" + encodeURIComponent("/#account");
    link.target = "_top";
    return link;
  }
  return action(text, async () => {
    try {
      await apiFetch("/api/logout", { method: "POST", body: "{}" });
      clearDraft();
      location.replace("/#account");
      location.reload();
    } catch (error) { root?.prepend(status(error.message)); }
  }, true);
}

function readInvitation() {
  const query = location.hash.split("?")[1] || "";
  const token = new URLSearchParams(query).get("invite");
  if (token && /^[A-Za-z0-9_-]{40,128}$/.test(token)) {
    pendingToken = token;
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({ token, until: Date.now() + 1200000 }));
    } catch { /* The invitation can also be pasted after sign-in. */ }
    history.replaceState(null, "", location.pathname + location.search +
      gameAccountHash(gameFromAccountHash(location.hash)));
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
  const label = session.canAdmin ? "管理员" : session.canReadPrivate ?
    session.user.slot + (session.canWrite ? "" : " · 只读") :
    session.user?.slot ? session.user.slot + " · 已停用" : "游客";
  card.append(node("p", "当前身份", "muted"), node("h2", label));
  if (session.user?.email) card.append(node("p", session.user.email, "account-email"));
  const detail = session.canReadPrivate ?
    "可以查看双人内容。修改操作以管理员为你开启的权限为准。" : session.user?.slot ?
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
    const label = sitesAuthentication() ? "使用 ChatGPT 登录" : "使用本站账户登录";
    const detail = sitesAuthentication() ? "请使用自己的 ChatGPT 账户登录，修改仍需管理员授权。" :
      "请使用站点所有者为你开通的邮箱和密码。";
    card.append(accountLink(label, "signin"), node("p", detail, "muted"));
  }
  return card;
}

function permissionCard(session) {
  const card = node("section", undefined, "panel account-permissions");
  card.append(node("h2", "谁可以做什么"));
  const list = node("dl", undefined, "permission-list");
  const rows = [
    ["游客", "浏览公开内容；不能新增、编辑、删除或上传。"],
    ["longlong / jingjing", "启用后可查看双人内容；具体修改权限由管理员逐项开启。"],
    ["管理员", "管理内容，并邀请、停用或撤销两人的账户授权。"]
  ];
  rows.forEach(([role, text]) => list.append(node("dt", role), node("dd", text)));
  card.append(list, node("p", "修改权限固定为两位成员和一位管理员。", "muted"));
  if (session.canReadPrivate) card.append(ownPermissions(session));
  return card;
}

function ownPermissions(session) {
  const section = node("section", undefined, "account-own-permissions");
  section.append(node("h3", "我的修改权限"));
  const list = node("ul");
  for (const permission of permissionCatalog) {
    const enabled = session.permissions[permission.key] === true;
    const row = node("li", permission.label);
    row.dataset.enabled = String(enabled);
    row.append(node("span", enabled ? "已开启" : "未开启"));
    list.append(row);
  }
  section.append(list);
  return section;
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
  const originalHash = location.hash;
  const game = gameFromAccountHash(originalHash);
  const submit = form.querySelector("button");
  submit.disabled = true;
  report.textContent = "正在验证邀请…";
  try {
    const result = await apiFetch("/api/invites/accept",
      { method: "POST", body: JSON.stringify({ token }) });
    forgetInvitation();
    await refreshAccess();
    if (game && location.hash === originalHash && result.canReadPrivate === true &&
        ["longlong", "jingjing"].includes(result.user?.slot)) {
      location.replace(onlineGameHash(game));
    }
  } catch (error) {
    report.textContent = error.message;
    submit.disabled = false;
  }
}

function invitationCard(session) {
  const card = node("section", undefined, "panel account-invitation");
  card.append(node("h2", "接受专属邀请"));
  const game = gameFromAccountHash(location.hash);
  if (game) card.append(node("p", game === "gomoku" ?
    "接受邀请后会返回五子棋。" : "接受邀请后会返回军棋。", "muted"));
  if (!session.authenticated) {
    const instruction = sitesAuthentication() ?
      "先使用自己的 ChatGPT 账户登录，再输入管理员发送的邀请。" :
      "先使用自己的本站账户登录，再输入管理员发送的邀请。";
    const message = pendingToken ? "邀请已暂存。请先登录，再确认加入。" :
      instruction;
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

function cleanupControl(section) {
  const report = status();
  const button = action("重试照片清理", async () => {
    button.disabled = true;
    try {
      const result = await apiFetch("/api/maintenance/photos", { method: "POST", body: "{}" });
      report.dataset.englishText = "Jobs remaining: " + result.pending;
      report.textContent = "待处理清理任务 " + result.pending + " 条";
    } catch (error) {
      delete report.dataset.englishText;
      report.textContent = error.message;
    } finally { button.disabled = false; }
  }, true);
  button.dataset.englishText = "Retry photo cleanup";
  section.append(button, report);
}

export function renderAccount(container) {
  root = container;
  stopManagement?.();
  stopManagement = undefined;
  if (previewMode()) return renderPreviewSettings(container);
  const session = accessState();
  readInvitation();
  const layout = node("div", undefined, "account-overview");
  layout.append(identityCard(session), permissionCard(session));
  root.replaceChildren(layout);
  if (document.documentElement.dataset.devPreview === "true" && !session.offline) {
    const link = node("a", "返回免登录开发体验", "text-button");
    link.dataset.englishText = "Return to development preview";
    link.href = "?mode=demo#home";
    root.append(link);
  }
  if (!session.ready) return;
  if (!session.offline && !session.error && !session.canWrite && !session.user?.slot) {
    root.append(invitationCard(session));
  }
  if (session.canAdmin) {
    const section = node("section", undefined, "account-administration");
    root.append(section);
    stopManagement = mountUserManagement(section);
    cleanupControl(section);
  }
}

function updateOverview(session) {
  if (previewMode()) return;
  const layout = root?.querySelector(".account-overview");
  if (!layout) return;
  layout.replaceChildren(identityCard(session), permissionCard(session));
  if (!session.canAdmin) {
    stopManagement?.();
    stopManagement = undefined;
    root.querySelector(".account-administration")?.remove();
  }
}

onAccessChange(updateOverview);
