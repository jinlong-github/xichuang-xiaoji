import { accessState } from "./access.js";
import { sharedText } from "./shared-channel.js";
import { previewMode } from "./preview-mode.js";
import { gameAccountHash, gameSignInLink, onlineGameLink } from "./game-link.js";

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
  const url = () => new URL(onlineGameLink(select.value) || "/#account", location.origin);
  const update = () => {
    const session = accessState();
    const user = session.user;
    const partner = ["longlong", "jingjing"].includes(user?.slot) && session.canReadPrivate;
    const signIn = session.ready && !session.authenticated && !session.error;
    help.hidden = offline || !session.ready || (!preview && partner);
    login.hidden = offline || document.documentElement.dataset.staticPreview === "true";
    if (!login.hidden) {
      login.href = preview ? url().href : signIn ?
        gameSignInLink(select.value, document.documentElement.dataset.authProvider) :
        session.authenticated && !user?.slot && !session.error ? gameAccountHash(select.value) : "#account";
      login.target = !preview && signIn ? "_top" : "_self";
      if (preview) sharedText(login, "前往账号站联机", "Open the account site");
      else if (signIn) sharedText(login, "登录并返回这局游戏", "Sign in and return to this game");
      else if (session.authenticated && !user?.slot && !session.error) {
        sharedText(login, "接受邀请后返回棋局", "Accept an invitation, then return to the game");
      } else sharedText(login, "检查账户或绑定邀请", "Check your account or accept an invitation");
    }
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
  window.addEventListener("journal:language", update);
  setupShare(root, url);
  update();
}
