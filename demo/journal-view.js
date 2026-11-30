import { memoryHeadings } from "./participants.js";
import { pictureParts, resolveImagePath } from "./markdown.js";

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
    <header class="page-heading">
      <h1>本地书桌</h1>
      <p>小记保存在当前浏览器。共用这台设备的人可以打开，换机前请导出备份。</p>
    </header>
    <div class="desk-actions">
      <button type="button" data-do="write" class="desk-primary">写一篇小记</button>
      <button type="button" data-do="folder">打开资料目录</button>
      <input type="file" data-file="folder" webkitdirectory multiple hidden>
      <button type="button" data-do="files" aria-describedby="loose-hint">选择小记或配图</button>
      <input type="file" data-file="files"
        accept=".md,.markdown,.jpg,.jpeg,.png,.gif,.webp,.avif,text/markdown" multiple hidden>
      <button type="button" data-do="export">导出全部小记与配图</button>
    </div>
    <p class="desk-help" id="loose-hint">无法选择目录时，可先选 Markdown，再补选配图。</p>
    <p class="desk-status" data-el="status" role="status"></p>
    <div data-el="editor" hidden></div>
    <div class="desk-split">
      <section class="desk-list" aria-label="本地小记目录">
        <label class="desk-search">查找小记
          <input type="search" placeholder="日期、地点、标签或原文" data-el="search">
        </label>
        <p class="desk-count" data-el="count" role="status"></p>
        <div data-el="list"></div>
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
    <div class="desk-fields">
      <label>标题<input name="title" required maxlength="180"></label>
      <label>日期<input name="date" type="date" required></label>
      <label>地点（选填）<input name="place" maxlength="180"></label>
      <label>标签（用逗号分隔）<input name="tags" maxlength="400"></label>
    </div>
    <label>${memoryHeadings[0]}<textarea name="mine" rows="3"></textarea></label>
    <label>${memoryHeadings[1]}<textarea name="yours" rows="3"></textarea></label>
    <label>配图（选填，可在编辑时替换）<input type="file" name="photo"
      accept=".jpg,.jpeg,.png,.gif,.webp,.avif"></label>
    <p class="desk-help">支持 JPEG、PNG、GIF、WebP、AVIF。HEIC 照片请先导出为 JPEG。</p>
    <p class="desk-help" data-photo></p>
    <div class="desk-actions">
      <button type="submit" class="desk-primary">保存到本机</button>
      <button type="button" data-backup>下载当前 Markdown</button>
      <button type="button" data-cancel>收起</button>
    </div>`;
  return form;
}

function placePicture(parent, part, note, urls) {
  const path = resolveImagePath(note.path, part.ref);
  const asset = note.assets.find(item => item.path === path);
  const missing = () => element("span", "未加载配图 · " + (part.alt || part.ref), "desk-missing");
  if (!asset) {
    parent.append(missing());
    return;
  }
  const image = element("img");
  const url = URL.createObjectURL(asset.blob);
  urls.push(url);
  image.alt = part.alt || "小记配图";
  image.loading = "lazy";
  image.addEventListener("error", () => image.replaceWith(missing()), { once: true });
  image.src = url;
  parent.append(image);
}

function renderLine(body, line, note, urls) {
  if (!line.trim()) return;
  const heading = /^(#{1,6})\s+(.*)$/.exec(line);
  if (heading && heading[2] === note.title) return;
  let tag = heading ? "h3" : "p";
  if (line.startsWith("> ")) tag = "blockquote";
  const text = heading ? heading[2] : line.replace(/^> /, "");
  const p = element(tag);
  let start = 0;
  for (const part of pictureParts(text)) {
    p.append(text.slice(start, part.start));
    placePicture(p, part, note, urls);
    start = part.end;
  }
  p.append(text.slice(start));
  body.append(p);
}

export function drawBody(container, note, urls) {
  const body = element("div", undefined, "desk-prose");
  for (const line of note.body.split("\n")) renderLine(body, line, note, urls);
  container.append(body);
}
