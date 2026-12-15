import { original } from "./language.js";
import { pageArt } from "./page-art.js";
import { previewMode } from "./preview-mode.js";
import { memoryHeadings, participants } from "./participants.js";
import { pictureParts, resolveImagePath } from "./markdown.js";
import { plateDate } from "./album-date.js";
import { orderedAssets } from "./gallery-model.js";
import { journeyStages, stageOf, withoutStageTags } from "./journey-data.js";

function stageOptions() {
  return journeyStages.map(stage =>
    '<option value="' + stage.id + '">' + stage.label + '</option>').join("");
}

export function element(tag, text, style) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (style) node.className = style;
  return node;
}

export function action(text, handler) {
  const button = element("button", text);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

export function makeDesk(root) {
  root.innerHTML = `
    <header class="page-heading" data-page-art="desk">
      <p class="section-kicker" translate="no">DEAR DIARY</p>
      <h1>我们的书桌</h1>
      <p>新小记默认私密；操作权限由管理员逐项设置，已开启的权限自动生效。</p>
      ${pageArt("desk")}
    </header>
    <div class="desk-actions">
      <button type="button" data-do="write" class="desk-primary">写一篇小记</button>
      <button type="button" data-do="folder">打开资料目录</button>
      <input type="file" data-file="folder" webkitdirectory multiple hidden>
      <button type="button" data-do="files" aria-describedby="loose-hint">选择小记或配图</button>
      <input type="file" data-file="files"
        accept=".md,.markdown,.jpg,.jpeg,.png,.gif,.webp,.avif,text/markdown" multiple hidden>
      <button type="button" data-do="export">导出全部小记与配图</button>
      <button type="button" data-do="legacy">迁移旧版本机记录</button>
    </div>
    <p class="desk-help" id="loose-hint">文件先在本页预览，点击「存入时光集」才会上传为私密记录。</p>
    <p class="desk-status" data-el="status" role="status"></p>
    <p class="desk-help" data-el="permissions" role="status"></p>
    <div data-el="editor" hidden></div>
    <div class="desk-split">
      <section class="desk-list" aria-label="小记目录">
        <label class="desk-search">查找小记
          <input type="search" placeholder="日期、地点、标签或原文" data-el="search">
        </label>
        <label class="desk-stage">按恋爱阶段筛选
          <select data-el="stage"><option value="all">全部时光</option>${stageOptions()}</select>
        </label>
        <p class="desk-count" data-el="count" role="status"></p>
        <div data-el="list"></div>
        <div data-el="pages"></div>
      </section>
      <article class="desk-detail" data-el="detail" tabindex="-1" aria-label="小记正文"></article>
    </div>`;
  return Object.fromEntries(Array.from(root.querySelectorAll("[data-el]"), (node) =>
    [node.dataset.el, node]));
}

export function makeForm() {
  const form = element("form", undefined, "desk-form");
  form.innerHTML = `
    <h2 tabindex="-1">写一篇小记</h2>
    <div data-structured>
    <div class="desk-fields">
      <label>标题<input name="title" required maxlength="180"></label>
      <label>日期<input name="date" type="date" required></label>
      <details class="desk-extra-fields" open>
        <summary data-english-text="Time, stage, place and tags">时刻、阶段、地点与标签</summary>
        <div class="desk-extra-grid">
          <label>时刻（选填，北京时间）<input name="time" type="time"></label>
          <label>恋爱阶段<select name="stage">${stageOptions()}</select></label>
          <label>地点（选填）<input name="place" maxlength="180"></label>
          <label>标签（用逗号分隔）<input name="tags" maxlength="400"></label>
        </div>
      </details>
    </div>
    <label>${memoryHeadings[0]}<textarea name="mine" rows="3"></textarea></label>
    <label data-desk-last-text>${memoryHeadings[1]}<textarea name="yours" rows="3"></textarea></label>
    <label>追加照片（选填，最多 8 张）<input type="file" name="photo" multiple
      accept=".jpg,.jpeg,.png,.gif,.webp,.avif"></label>
    <p class="desk-help">单张最多 8 MiB，本次新照片合计最多 18 MiB。</p>
    <p class="desk-help">支持 JPEG、PNG、GIF、WebP、AVIF。HEIC 照片请先导出为 JPEG。</p>
    <p class="desk-help" data-photo></p>
    <div class="desk-photo-retain" data-photo-retain hidden></div>
    </div>
    <label data-raw-editor hidden>原始 Markdown
      <textarea name="source" rows="14" spellcheck="false"></textarea>
      <span class="desk-help">保留原文中的照片路径，可以修改标题、日期与正文。</span>
    </label>
    <label class="desk-publish"><input type="checkbox" name="published">
      ${previewMode() ? "模拟公开（仅当前浏览器，不会发布）" :
        "公开这篇小记（公开后游客可浏览文字和照片）"}</label>
    <section class="desk-conflict" data-edit-conflict hidden>
      <p>这篇小记可能已在另一台设备更新。你的修改没有丢失。</p>
      <button type="button" data-review-latest>查看最新版本</button>
      <p data-conflict-status role="status"></p>
      <pre class="desk-latest" data-latest-source hidden translate="no" tabindex="0"></pre>
    </section>
    <p class="desk-permission-notice" data-permission-notice role="status"></p>
    <div class="desk-actions">
      <button type="submit" class="desk-primary">保存小记</button>
      <button type="button" data-draft-zip>下载我的草稿和新照片</button>
      <button type="button" data-backup>下载当前 Markdown</button>
      <button type="button" data-cancel>收起</button>
    </div>`;
  return form;
}

function placePicture(parent, part, note, urls, loading = "lazy") {
  const path = resolveImagePath(note.path, part.ref);
  const asset = note.assets.find(item => item.path === path);
  const missing = () => element("span", "未加载配图 · " + (part.alt || part.ref), "desk-missing");
  if (!asset) {
    parent.append(missing());
    return;
  }
  const image = element("img");
  const url = asset.blob ? URL.createObjectURL(asset.blob) : asset.url;
  if (asset.blob) urls.push(url);
  image.alt = part.alt || "小记配图";
  image.loading = loading;
  image.addEventListener("error", () => image.replaceWith(missing()), { once: true });
  image.src = url;
  parent.append(image);
}

function renderLine(body, line, note, urls, headingTag = "h3") {
  if (!line.trim()) return;
  const heading = /^(#{1,6})\s+(.*)$/.exec(line);
  let tag = heading ? headingTag : "p";
  if (line.startsWith("> ")) tag = "blockquote";
  const text = heading ? heading[2] : line.replace(/^> /, "");
  const p = original(element(tag));
  const author = heading ? memoryHeadings.indexOf(text) : -1;
  if (author >= 0) p.dataset.author = participants[author];
  let start = 0;
  for (const part of pictureParts(text)) {
    p.append(text.slice(start, part.start));
    placePicture(p, part, note, urls);
    start = part.end;
  }
  p.append(text.slice(start));
  body.append(p);
}

function journalDateline(note, tag) {
  const meta = element(tag, undefined, "desk-meta");
  meta.append(plateDate(note.date, note.time));
  if (note.place) {
    const place = element("span");
    place.append(element("span", "地点：", "sr-only"), original(element("span", note.place)));
    meta.append(place);
  }
  return meta;
}

function journalHeading(note, showDate) {
  const header = element("header");
  header.append(element("p", stageOf(note).label, "desk-stage-label"));
  if (showDate) header.append(journalDateline(note, "div"));
  header.append(original(element("h2", note.title)));
  const otherTags = withoutStageTags(note.tags);
  if (otherTags.length) {
    const tags = element("p", undefined, "desk-tags");
    tags.append(element("span", "标签：", "sr-only"));
    tags.append(original(element("span", otherTags.join(" · "))));
    header.append(tags);
  }
  return header;
}

function draftVoice(writing, value, index, note, urls) {
  if (!value?.trim()) return;
  const section = element("section", undefined, "desk-prose desk-voice");
  const heading = element("h3", memoryHeadings[index]);
  heading.dataset.author = participants[index];
  section.append(heading);
  for (const line of value.split("\n")) renderLine(section, line, note, urls, "h4");
  writing.append(section);
}

function importedBody(writing, note, urls) {
  const prose = element("div", undefined, "desk-prose");
  const lines = note.body.split("\n");
  const first = lines.findIndex(line => line.trim());
  lines.forEach((line, index) => {
    if (index === first && line.trimEnd() === "# " + note.title) return;
    renderLine(prose, line, note, urls);
  });
  writing.append(prose);
}

export function drawNote(container, note, urls) {
  const sheet = element("div", undefined, "desk-sheet");
  const writing = element("div", undefined, "desk-writing");
  const draft = note.id.startsWith("draft:") && Boolean(note.fields?.mine || note.fields?.yours);
  const assets = orderedAssets(note);
  const original = draft && assets[0];
  writing.append(journalHeading(note, !original));
  if (original) {
    const figure = element("figure", undefined, "desk-photo");
    const alt = "《" + note.title + "》的配图";
    placePicture(figure, { ref: original.path, alt }, note, urls, "eager");
    figure.append(journalDateline(note, "figcaption"));
    sheet.classList.add("desk-illustrated");
    sheet.append(figure);
  }
  if (draft) {
    draftVoice(writing, note.fields.mine, 0, note, urls);
    draftVoice(writing, note.fields.yours, 1, note, urls);
    if (assets.length > 1) {
      const gallery = element("div", undefined, "desk-extra-photos");
      for (const asset of assets.slice(1)) {
        const figure = element("figure");
        placePicture(figure, { ref: asset.path, alt: note.title }, note, urls);
        gallery.append(figure);
      }
      writing.append(gallery);
    }
  } else {
    importedBody(writing, note, urls);
  }
  sheet.append(writing);
  container.append(sheet);
}
