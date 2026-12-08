import { accessState } from "./access.js";
import { sharedText } from "./shared-channel.js";
import { previewMode } from "./preview-mode.js";

function destination(kind) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("mode", "account");
  url.hash = "game?tab=online&kind=" + kind;
  return url;
}

function chooseFromLink(select) {
  const [page, query] = location.hash.slice(1).split("?");
  const kind = new URLSearchParams(query).get("kind");
  if (page === "game" && ["gomoku", "junqi"].includes(kind) && kind !== select.value) {
    select.value = kind;
    select.dispatchEvent(new Event("change"));
  }
}

function setupShare(root, url) {
  const button = root.querySelector("[data-online-share]");
  const field = root.querySelector("[data-online-link]");
  const status = root.querySelector("[data-share-status]");
  button.addEventListener("click", async () => {
    const value = url().href;
    try {
      await navigator.clipboard.writeText(value);
      field.hidden = true;
      sharedText(status, "对局链接已复制。", "Game link copied.");
    } catch {
      field.value = value;
      field.hidden = false;
      field.select();
      sharedText(status, "复制下方链接发给对方。", "Copy the link below to share it.");
    }
  });
}

export function setupOnlineLobby(root, select) {
  const preview = previewMode();
  const offline = accessState().offline;
  const help = root.querySelector("[data-online-entry]");
  const buttons = root.querySelector("[data-online-actions]");
  const login = root.querySelector("[data-online-login]");
  const url = () => destination(select.value);
  const update = () => {
    const user = accessState().user;
    const partner = ["longlong", "jingjing"].includes(user?.slot) && accessState().canReadPrivate;
    help.hidden = offline || (!preview && partner);
    login.hidden = offline || document.documentElement.dataset.staticPreview === "true";
    if (!login.hidden) login.href = preview ? url().href : "#account";
    buttons.hidden = offline || preview || !partner;
  };
  if (preview) {
    const line = root.querySelector("[data-match-description]");
    line.textContent = "当前是本地试玩。同一浏览器可切换角色；跨设备联机需要账号站。";
    line.dataset.englishText = "Switch roles in this browser. Real online play requires the account site.";
  }
  chooseFromLink(select);
  window.addEventListener("hashchange", () => chooseFromLink(select));
  select.addEventListener("change", update);
  window.addEventListener("access:changed", update);
  setupShare(root, url);
  update();
}
