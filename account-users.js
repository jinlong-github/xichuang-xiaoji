import { uiMessage } from "./language.js";
import { accessState, apiFetch } from "./access.js";
import { node, action, status, setCardBusy } from "./account-elements.js";
import { mountPermissionSwitches } from "./permission-switches.js";

const labels = { admin: "管理员", longlong: "longlong", jingjing: "jingjing" };

function inviteOutput(card, invitation) {
  card.querySelector(".account-invite-output")?.remove();
  const output = node("div", undefined, "account-invite-output");
  const label = node("label", "专属邀请链接");
  const field = node("textarea");
  field.readOnly = true;
  field.rows = 3;
  field.value = location.origin + location.pathname + "#account?invite=" +
    encodeURIComponent(invitation.token);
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

async function manageSlot(card, user, operation, report, update) {
  if (card.dataset.busy === "true" || !accessState().canAdmin) return;
  const message = operation === "invite" ? "为 " + labels[user.slot] +
    " 生成新邀请？原有未使用邀请将失效。" :
    "撤销 " + labels[user.slot] + " 的账户授权？重新加入需要新的邀请。";
  if (!window.confirm(uiMessage(message))) return;
  setCardBusy(card, true);
  report.textContent = "正在保存…";
  const base = "/api/users/" + user.slot;
  try {
    if (operation === "invite") {
      const result = await apiFetch(base + "/invite", { method: "POST", body: "{}" });
      update({ ...user, hasInvite: true, inviteExpiresAt: result.expiresAt });
      inviteOutput(card, result);
      report.textContent = "邀请已生成。";
    } else {
      const result = await apiFetch(base, { method: "DELETE", body: "{}" });
      update(result.users.find(item => item.slot === user.slot));
      card.querySelector(".account-invite-output")?.remove();
      report.textContent = "已撤销授权，席位的权限设置仍保留。";
    }
  } catch (error) { report.textContent = error.message; }
  finally { setCardBusy(card, false); }
}

function userCard(user) {
  const card = node("section", undefined, "panel account-user");
  card.dataset.slot = user.slot;
  const badge = node("span", "", "account-badge");
  const email = node("p", "", "account-email");
  card.append(node("h3", labels[user.slot]), badge, email);
  const controls = node("div", undefined, "account-actions");
  const report = status();
  let switches;
  const changed = updated => {
    user = updated;
    const active = Boolean(user.id) && user.enabled;
    badge.textContent = !user.id ? "等待加入" : active ? "已启用" : "已停用";
    email.textContent = user.email || "";
    email.hidden = !user.email;
    if (user.slot === "admin") return;
    controls.replaceChildren(action(user.id ? "撤销授权" : user.hasInvite ?
      "重新生成邀请" : "生成专属邀请", () => manageSlot(card, user,
      user.id ? "revoke" : "invite", report, next => switches.update(next)), Boolean(user.id)));
  };
  switches = mountPermissionSwitches(card, user, changed);
  if (user.slot === "admin") {
    card.append(node("p", "管理员的管理权限固定开启，避免关闭后无法恢复。", "muted"));
  } else {
    card.append(node("p", "未绑定或停用时可提前配置。开启单项不会恢复成员总开关。", "muted"));
    card.append(controls, report);
  }
  return { card, snapshot: () => user, update(value) {
    if (value && JSON.stringify(value) !== JSON.stringify(user)) switches.update(value);
  } };
}

function updateCards(state, users, snapshots) {
  for (const user of users) {
    if (!Object.hasOwn(labels, user.slot)) continue;
    const current = state.cards.get(user.slot);
    if (current) {
      if (current.card.dataset.busy !== "true" && current.snapshot() === snapshots.get(user.slot)) {
        current.update(user);
      }
    } else {
      const created = userCard(user);
      state.cards.set(user.slot, created);
      state.grid.append(created.card);
    }
  }
}

async function refreshManagement(state) {
  if (state.pending || state.stopped || !accessState().canAdmin) return;
  state.pending = true;
  const snapshots = new Map([...state.cards].map(([slot, entry]) => [slot, entry.snapshot()]));
  try {
    const result = await apiFetch("/api/users");
    if (state.stopped || !accessState().canAdmin) return;
    updateCards(state, result.users, snapshots);
    state.report.textContent = "";
  } catch (error) {
    if (!state.stopped) state.report.textContent = "成员状态同步失败。" + error.message;
  } finally { state.pending = false; }
}

export function mountUserManagement(section) {
  const grid = node("div", undefined, "account-users");
  const report = status("正在读取成员…");
  const help = node("p", "切换开关会自动保存，保存成功立即生效。已打开的成员页面会自动同步。",
    "account-admin-help");
  section.append(node("h2", "用户管理"), help, grid, report);
  const state = { grid, report, cards: new Map(), pending: false, stopped: false };
  refreshManagement(state);
  const timer = setInterval(() => {
    if (!section.isConnected || document.visibilityState === "hidden" ||
      section.closest("[hidden]")) return;
    refreshManagement(state);
  }, 2000);
  return () => { state.stopped = true; clearInterval(timer); };
}
