import { checkJournalReading } from "./journal-reading.js";
import { inspectAlbumReading } from "./album-reading.js";

const sizes = [
  [320, 568], [360, 640], [390, 844], [844, 390],
  [600, 960], [768, 1024], [1024, 768], [1440, 900]
];
const stage = document.querySelector("#stage");
const select = document.querySelector("#size");
const runButton = document.querySelector("#run");
const results = document.querySelector("#results");
const status = document.querySelector("#status");
const longWord = "ResponsiveFixture".repeat(8);

function expect(ok, reason) {
  if (!ok) throw new Error(reason);
}

async function until(test, reason) {
  const end = performance.now() + 6000;
  while (!test()) {
    expect(performance.now() < end, reason);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}

function openFrame([width, height]) {
  const frame = document.createElement("iframe");
  frame.title = width + " × " + height + " 纪念册预览";
  frame.width = String(width);
  frame.height = String(height);
  frame.src = "../demo/index.html";
  stage.replaceChildren(frame);
  return frame;
}

function checkWidth(doc, scope, name) {
  const root = doc.documentElement;
  expect(root.scrollWidth <= root.clientWidth + 1, name + "：页面横向溢出");
  const controls = scope.querySelectorAll("a, button, input, select, textarea, img");
  for (const item of controls) {
    const rect = item.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const label = item.name || item.id || item.tagName;
    expect(rect.left >= -1 && rect.right <= root.clientWidth + 1, name + "：控件越界 " + label);
  }
}

function touchTargets(items, name) {
  const targets = Array.from(items).filter(el => el.getClientRects().length);
  expect(targets.length, name + "：缺少可见操作");
  for (const item of targets) {
    const box = item.getBoundingClientRect();
    const label = item.dataset.view || item.name || item.textContent.trim().slice(0, 12);
    expect(box.width >= 43.99 && box.height >= 43.99,
      name + "：" + label + " 可点范围不足 44 × 44");
  }
}

function checkTextFields(form) {
  const view = form.ownerDocument.defaultView;
  for (const field of form.querySelectorAll("input:not([type=file]), textarea")) {
    const fontSize = parseFloat(view.getComputedStyle(field).fontSize);
    expect(fontSize >= 16, "小记输入框字号小于 16 CSS 像素：" + field.name);
  }
}

async function resizeEditor(doc, form) {
  const frame = doc.defaultView.frameElement;
  const width = Number(frame.width), height = Number(frame.height);
  const resized = width < height ? [height, width] : [Math.max(320, Math.floor(width / 2)), height];
  async function resizeTo(w, h) {
    frame.width = String(w);
    frame.height = String(h);
    await until(() => doc.defaultView.innerWidth === w && doc.defaultView.innerHeight === h,
      "浏览器未更新内嵌视口尺寸");
  }
  try {
    await resizeTo(...resized);
    checkWidth(doc, form, "旋转或分屏后的表单");
    expect(!form.closest("[hidden]") && form.elements.title.value === longWord
      && form.elements.mine.value === "虚构的窗边散步。", "调整宽度后表单或未保存文字丢失");
  } finally {
    await resizeTo(width, height);
  }
}

function inspectReader(doc) {
  const dialog = doc.querySelector("#reader");
  expect(dialog.open, "阅读弹窗未打开");
  const box = dialog.getBoundingClientRect();
  const close = dialog.querySelector("[data-action=close]");
  const button = close.getBoundingClientRect();
  expect(box.top >= -1 && box.bottom <= doc.documentElement.clientHeight + 1, "阅读弹窗纵向越界");
  expect(button.top >= box.top && button.bottom <= box.bottom, "关闭按钮超出弹窗");
  expect(dialog.scrollWidth <= dialog.clientWidth + 1, "阅读弹窗内容横向溢出");
  touchTargets([close], "阅读弹窗");
  checkWidth(doc, dialog, "阅读弹窗");
  close.click();
  expect(!dialog.open, "阅读弹窗未关闭");
}

function checkGame(doc, page) {
  const enter = page.querySelector("button");
  touchTargets([enter], "游戏入口");
  enter.click();
  const card = page.querySelector(".activity-thumb");
  expect(card, "游戏未显示可选照片");
  touchTargets([card], "选择照片");
  card.click();
  const form = page.querySelector("form");
  form.querySelector("input").value = longWord.slice(0, 80);
  touchTargets(form.querySelectorAll("button"), "答题表单");
  checkWidth(doc, form, "答题表单");
  form.requestSubmit();
  expect(page.querySelector(".activity-game-controls").textContent.includes("差了一点"),
    "未显示猜地点的反馈");
  checkWidth(doc, page, "长答案");
}

async function checkNotebook(doc, page) {
  touchTargets(page.querySelectorAll("button[data-do]"), "书桌操作");
  page.querySelector("[data-do=write]").click();
  const form = page.querySelector(".desk-form");
  form.elements.title.value = longWord;
  form.elements.mine.value = "虚构的窗边散步。";
  expect(form.checkValidity(), "小记表单不可用");
  touchTargets(form.querySelectorAll("button"), "小记表单");
  checkTextFields(form);
  checkWidth(doc, form, "写小记");
  await resizeEditor(doc, form);
  doc.querySelector('nav a[data-view="home"]').click();
  await until(() => page.hidden, "切离书桌失败");
  doc.querySelector('nav a[data-view="desk"]').click();
  await until(() => !page.hidden, "返回书桌失败");
  expect(form === page.querySelector(".desk-form") && form.elements.title.value === longWord,
    "切换栏目后未保留正在填写的小记");
  form.querySelector("[data-cancel]").click();
  const w = doc.defaultView;
  const dt = new w.DataTransfer();
  const raw = ["---", "title: " + longWord, "date: 2026-04-18", "---", longWord].join("\n");
  dt.items.add(new w.File([raw], "phone-fixture.md", { type: "text/markdown" }));
  const picker = page.querySelector("[data-file=files]");
  picker.files = dt.files;
  picker.dispatchEvent(new w.Event("change", { bubbles: true }));
  const detail = page.querySelector(".desk-detail");
  await until(() => detail.querySelector("h2")?.textContent === longWord, "导入长标题小记失败");
  checkWidth(doc, page, "长标题与长正文");
  expect(detail.scrollWidth <= detail.clientWidth + 1, "小记正文横向溢出");
  let fileName = "";
  doc.addEventListener("click", function capture(event) {
    const link = event.target.closest("a[download]");
    if (!link) return;
    event.preventDefault();
    fileName = link.download;
    doc.removeEventListener("click", capture, true);
  }, true);
  detail.querySelector("button").click();
  expect(fileName === "phone-fixture.md", "单篇 Markdown 下载链接未生成");
  await checkJournalReading(page, expect, until);
}

async function exercise(doc, key, page) {
  if (key === "home") {
    const search = doc.querySelector("#search");
    search.value = "2026-04-18";
    search.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
    expect(doc.querySelectorAll("#timeline li").length === 2, "同日检索未显示两条记录");
    const featured = page.querySelector("[data-action=featured]");
    touchTargets([featured], "卷首小记");
    featured.click();
    inspectAlbumReading(doc, expect);
    inspectReader(doc);
  }
  if (key === "album") {
    const album = page.querySelector('.album-card[aria-label="查看纸灯巷口的照片"]');
    touchTargets([album], "相册入口");
    album.click();
    const original = doc.querySelector("#reader a[target=_blank]");
    const photo = album.querySelector("img");
    expect(original?.href === photo.src && !/-(480|900)\.jpg$/.test(original.href),
      "相册原图链接未指向原始 JPG");
    touchTargets([original], "原图链接");
    const sameDay = doc.querySelector("#reader button.button");
    touchTargets([sameDay], "从相册读当天的小记");
    sameDay.click();
    inspectAlbumReading(doc, expect);
    inspectReader(doc);
  }
  if (key === "day") touchTargets(page.querySelectorAll("form input, form button"), "纪念日表单");
  if (key === "game") checkGame(doc, page);
  if (key === "room") {
    touchTargets(page.querySelectorAll("#room-share label, #room-role"), "双人授权");
    const share = page.querySelector("#room-share input");
    share.click();
    expect(share.checked && page.querySelector("#room-body").hidden, "单方同意状态异常");
  }
  if (key === "desk") await checkNotebook(doc, page);
}

async function verifySize(size) {
  const frame = openFrame(size);
  await until(() => frame.contentDocument?.querySelector("#timeline li"), "Demo 加载超时");
  const doc = frame.contentDocument;
  expect(!doc.querySelector("#journal form"), "浏览首页时提前初始化了本地书桌");
  await doc.fonts.ready;
  expect(frame.contentWindow.innerWidth === size[0], "测试视口宽度异常");
  expect(frame.contentWindow.innerHeight === size[1], "测试视口高度异常");
  const nav = doc.querySelector("nav");
  const links = nav.querySelectorAll("[data-view]");
  expect(links.length === 6, "预期六个栏目入口");
  touchTargets(links, "导航");
  checkWidth(doc, nav, "导航");
  for (const link of links) {
    const key = link.dataset.view;
    const page = doc.querySelector('[data-page="' + key + '"]');
    link.click();
    await until(() => !page.hidden && link.getAttribute("aria-current") === "page",
      "栏目切换失败：" + key);
    checkWidth(doc, page, key);
    await exercise(doc, key, page);
  }
}

async function run() {
  select.disabled = runButton.disabled = true;
  results.replaceChildren();
  let passes = 0;
  for (const size of sizes) {
    const label = size.join(" × ");
    status.textContent = "正在检查 " + label;
    const row = document.createElement("li");
    try {
      await verifySize(size);
      row.textContent = label + "　通过";
      row.dataset.result = "pass";
      passes++;
    } catch (error) {
      row.textContent = label + "　失败 · " + error.message;
      row.dataset.result = "fail";
    }
    results.append(row);
  }
  status.textContent = "完成 · " + passes + " / " + sizes.length + " 个尺寸通过";
  select.value = "2";
  openFrame(sizes[Number(select.value)]);
  select.disabled = runButton.disabled = false;
}

sizes.forEach((size, i) => select.add(new Option(size.join(" × "), String(i))));
select.addEventListener("change", () => openFrame(sizes[Number(select.value)]));
runButton.addEventListener("click", run);
run();
