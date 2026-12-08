import { previewMode, previewSlot, selectPreviewSlot } from "./preview-mode.js";
import { refreshAccess } from "./access.js";

function phrase(cn, en) {
  return document.documentElement.lang === "en" ? en : cn;
}

async function changeRole(select) {
  if (select.value === previewSlot()) return;
  const prompt = phrase("切换体验角色？未保存的表单内容会清除。",
    "Switch preview roles? Unsaved forms will be cleared.");
  if (!window.confirm(prompt)) {
    select.value = previewSlot();
    return;
  }
  select.disabled = true;
  try {
    await refreshAccess();
    selectPreviewSlot(select.value);
    await refreshAccess();
  } finally {
    select.value = previewSlot();
    select.disabled = false;
  }
}

export function mountPreviewBanner() {
  const banner = document.querySelector("#preview-banner");
  if (!banner) return;
  banner.hidden = !previewMode();
  if (!previewMode()) return;
  document.documentElement.dataset.previewActive = "true";
  const select = banner.querySelector("select");
  select.value = previewSlot();
  select.addEventListener("change", () => changeRole(select));
  const footer = document.querySelector("#site-footer-note");
  footer.dataset.englishText = "Development preview · data stays in your browser";
  footer.textContent = "开发体验 · 数据仅保存在本浏览器";
}

async function clearPreview(button, status) {
  if (!window.confirm(phrase("清空本浏览器的其他测试数据？纪念日保留，正式网站不受影响。",
    "Clear other preview data? Anniversaries and account data will remain."))) return;
  button.disabled = true;
  try {
    const { resetPreview } = await import("./preview-store.js");
    await resetPreview();
    location.reload();
  } catch {
    status.textContent = phrase("清空失败，请重试。", "Could not clear test data.");
    button.disabled = false;
  }
}

export function renderPreviewSettings(root) {
  const heading = document.querySelector("#account-title");
  heading.dataset.englishText = "Local preview settings";
  heading.textContent = "本机试玩设置";
  const description = heading.nextElementSibling;
  description.dataset.englishText = "No login. Notes and photos stay in this browser only.";
  description.textContent = "无需登录。你新增的小记和照片仅保存在当前浏览器，不会跨设备。";
  const accountLink = document.documentElement.dataset.staticPreview === "true" ?
    `<span class="muted"
      data-english-text="Static preview. Account APIs remain in the server build.">
      当前是静态开发预览，正式账号接口保留在服务端版本。</span>` :
    `<a class="text-button" href="?mode=account#account"
      data-english-text="Account mode">进入正式账号模式</a>`;
  root.innerHTML = `<section class="panel account-identity preview-settings">
    <h2 data-english-text="A safe space to test">独立测试空间</h2>
    <p data-english-text="Use the role switch above to test both sides of the story.">
      使用页面顶部的角色切换，体验两个人的收发、照顾宠物、换题和棋局。</p>
    <p data-english-text="Tabs in the same browser share the sandbox; other devices do not.">
      同一浏览器的多个标签页共用测试库，不同设备不共享。请勿填写真实隐私信息。</p>
    <p data-english-text="Preview data is never sent to the account APIs.">
      测试数据不会发送至正式接口；正式登录、账号和权限接口仍保留。</p>
    <div class="room-actions">
      <button type="button" class="button secondary" data-reset-preview
        data-english-text="Clear other test data">清空其他测试数据</button>
      ${accountLink}
    </div>
    <p role="status" data-preview-status></p>
  </section>`;
  const button = root.querySelector("[data-reset-preview]");
  button.addEventListener("click", () => clearPreview(button,
    root.querySelector("[data-preview-status]")));
}
