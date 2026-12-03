import { apiFetch, accessState } from "./access.js";
import { permissionCatalog } from "./permissions.js";
import { node, status, setCardBusy } from "./account-elements.js";

function showSwitch(button, enabled) {
  button.setAttribute("aria-checked", String(enabled));
  const value = button.querySelector(".switch-value");
  value.dataset.englishText = enabled ? "On" : "Off";
  value.textContent = enabled ? "开启" : "关闭";
}

function bindSliding(button, change) {
  let start;
  let suppressClick = false;
  button.addEventListener("pointerdown", event => {
    if (button.disabled || event.button !== 0) return;
    start = { id: event.pointerId, x: event.clientX };
    button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener("pointerup", event => {
    if (!start || start.id !== event.pointerId) return;
    const distance = event.clientX - start.x;
    start = undefined;
    if (Math.abs(distance) < 12 || button.disabled) return;
    suppressClick = true;
    change(distance > 0);
    setTimeout(() => { suppressClick = false; }, 0);
  });
  button.addEventListener("pointercancel", () => { start = undefined; });
  button.addEventListener("click", () => {
    if (!suppressClick && !button.disabled) change(button.getAttribute("aria-checked") !== "true");
    suppressClick = false;
  });
  button.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key) || button.disabled) return;
    event.preventDefault();
    change(event.key === "ArrowRight");
  });
}

function switchRow(user, key, label, description, change) {
  const row = node("div", undefined, "permission-row");
  const copy = node("div", undefined, "permission-copy");
  const title = node("strong", label);
  const detail = node("span", description, "muted");
  copy.append(title, detail);
  const button = node("button", undefined, "permission-switch");
  button.type = "button";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-label", (user.slot === "admin" ? "管理员" : user.slot) + " " + label);
  if (key === "enabled") button.dataset.memberEnabled = "true";
  else button.dataset.permissionKey = key;
  const track = node("span", undefined, "switch-track");
  track.setAttribute("aria-hidden", "true");
  track.append(node("span", undefined, "switch-thumb"));
  button.append(track, node("span", "", "switch-value"));
  bindSliding(button, enabled => change(key, enabled, button));
  row.append(copy, button);
  return { row, button, detail };
}

async function readCurrent(slot) {
  const result = await apiFetch("/api/users");
  const user = result.users?.find(item => item.slot === slot);
  if (!user) throw new Error("无法确认最新权限，请重新打开账户页面。");
  return user;
}

async function saveChange(user, key, enabled) {
  const base = "/api/users/" + user.slot;
  if (key === "enabled") {
    const result = await apiFetch(base, { method: "PATCH", body: JSON.stringify({ enabled }) });
    const updated = result.users?.find(item => item.slot === user.slot);
    if (!updated) throw new Error("未收到成员状态确认。");
    return updated;
  }
  const result = await apiFetch(base + "/permissions", { method: "PATCH",
    body: JSON.stringify({ key, enabled, revision: user.permissionRevision ?? null }) });
  if (result.user?.slot !== user.slot) throw new Error("未收到权限保存确认。");
  return result.user;
}

function synchronize(state) {
  state.memberDetail.textContent = state.user.slot === "admin" ? "管理员权限固定开启" :
    state.user.id ? "关闭后只能浏览公开内容，以下设置仍保留" : "等待本人接受邀请后生效";
  for (const [key, button] of state.buttons) {
    const enabled = key === "enabled" ? Boolean(state.user.id) && state.user.enabled :
      state.user.permissions?.[key] === true;
    showSwitch(button, enabled);
    button.dataset.locked = String(state.user.slot === "admin" ||
      (key === "enabled" && !state.user.id));
  }
  state.onUpdate(state.user);
}

async function recoverChange(state, error) {
  let confirmed = false;
  if (accessState().canAdmin) {
    try {
      state.user = await readCurrent(state.user.slot);
      confirmed = true;
    } catch { /* Keep the last confirmed values when the network is unavailable. */ }
  }
  synchronize(state);
  state.report.textContent = error.status === 409 && confirmed ?
    "设置已在其他页面更新，已同步最新权限，请确认后再操作。" : confirmed ?
      "保存失败，已恢复服务器当前状态。" + error.message :
      "保存未确认，显示上次确认状态。请刷新后再操作。";
}

async function changeSwitch(state, key, enabled, button) {
  if (state.card.dataset.busy === "true" || !accessState().canAdmin) return;
  const old = key === "enabled" ? state.user.enabled : state.user.permissions?.[key];
  if (enabled === old) return;
  setCardBusy(state.card, true);
  showSwitch(button, enabled);
  state.report.textContent = "正在保存…";
  try {
    state.user = await saveChange(state.user, key, enabled);
    synchronize(state);
    state.report.textContent = "已生效，已打开的成员页面会自动同步。";
  } catch (error) {
    await recoverChange(state, error);
  } finally {
    setCardBusy(state.card, false);
  }
}

export function mountPermissionSwitches(card, user, onUpdate) {
  const report = status();
  report.dataset.permissionStatus = "true";
  const state = { card, user, report, onUpdate, buttons: new Map() };
  const list = node("div", undefined, "permission-switch-list");
  const change = (key, enabled, button) => changeSwitch(state, key, enabled, button);
  const main = switchRow(user, "enabled", "启用成员", "", change);
  state.memberDetail = main.detail;
  main.row.classList.add("member-switch-row");
  state.buttons.set("enabled", main.button);
  list.append(main.row);
  for (const item of permissionCatalog) {
    const control = switchRow(user, item.key, item.label, item.description, change);
    state.buttons.set(item.key, control.button);
    list.append(control.row);
  }
  card.append(list, report);
  synchronize(state);
  setCardBusy(card, false);
  return { update(value) { state.user = value; synchronize(state); setCardBusy(card, false); } };
}
