import { mountAppearance } from "/appearance.js";

mountAppearance();
const form = document.querySelector("form");
form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  const report = form.querySelector("[role=status]");
  button.disabled = true;
  report.textContent = "正在登录…";
  try {
    const response = await fetch("/api/login", { method: "POST", credentials: "same-origin",
      redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!response.ok) throw new Error((await response.json()).error);
    location.replace("/#account");
  } catch (error) {
    report.textContent = error.message || "登录未完成，请重试。";
    button.disabled = false;
  }
});
