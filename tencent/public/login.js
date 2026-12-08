import { loginDestination } from "/game-link.js";

const form = document.querySelector("form");
const returnTo = loginDestination(location.search);
const report = form.querySelector("[role=status]");
document.querySelector(".signin-back").href = returnTo;
const gameTag = document.querySelector("[data-signin-game]");
gameTag.hidden = returnTo === "/#account";
if (returnTo.startsWith("/#account?game=")) {
  gameTag.textContent = "登录后接受邀请，即可返回原棋局。";
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  report.textContent = "正在登录…";
  try {
    const response = await fetch("/api/login", { method: "POST", credentials: "same-origin",
      cache: "no-store", redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const value = await response.json().catch(() => null);
    if (!response.ok || value?.ok !== true) {
      report.textContent = response.status === 401 ? "邮箱或密码错误。" :
        response.status === 429 ? "尝试次数过多，请稍后再试。" : "暂时无法登录，请稍后重试。";
      return;
    }
    location.replace(returnTo);
  } catch {
    report.textContent = "连接中断，请检查网络后重试。";
  } finally {
    button.disabled = false;
  }
});
