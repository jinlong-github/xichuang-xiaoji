import { checkJournalReading } from "./journal-reading.js";
import { inspectAlbumReading } from "./album-reading.js";
import { storyMoment } from "../demo/story-time.js";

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
const rain = { title: "一把伞的两边", ...storyMoment("rain"), place: "纸灯巷口" };
const together = { title: "晚霞里，刚好牵住你", ...storyMoment("together"), place: "日落海岸" };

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
  const raw = ["---", "title: " + longWord, "date: " + rain.date, "---", longWord].join("\n");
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

function inputSearch(doc, value) {
  const search = doc.querySelector("#search");
  search.value = value;
  search.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
}

function checkMotion(doc) {
  const button = doc.querySelector("#motion-toggle");
  touchTargets([button], "动效开关");
  const before = button.getAttribute("aria-pressed");
  const reduce = doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
  button.click();
  const after = button.getAttribute("aria-pressed");
  expect(reduce ? after === "false" : after !== before, "动效开关未切换或违反系统减弱设置");
  expect(doc.documentElement.dataset.motion === (after === "true" ? "on" : "off"),
    "动效开关状态与页面效果不一致");
  if (!reduce) button.click();
}

function checkChapters(doc) {
  const expected = [
    ["encounter", "故事开始于一句你好"], ["know", "晚安之前，再聊五分钟"],
    ["meet", "把屏幕里的你，带到身边"], ["love", "晚霞里，刚好牵住你"],
    ["daily", "草莓留给你，今天也留给你"]
  ];
  expect(doc.querySelectorAll("#journey-tabs button").length === 5, "恋爱阶段数量不符");
  for (const [id, title] of expected) {
    const tab = doc.querySelector("#stage-" + id);
    touchTargets([tab], "恋爱阶段");
    tab.click();
    expect(doc.querySelector("#chapter h3")?.textContent === title, "阶段故事对应错误：" + id);
    expect(doc.querySelector("#stage-" + id).getAttribute("aria-selected") === "true",
      "阶段未标记为选中：" + id);
    touchTargets(doc.querySelectorAll("#chapter button"), "阅读阶段故事");
    checkWidth(doc, doc.querySelector("#chapter"), "恋爱阶段");
  }
}

function checkSorting(doc) {
  const order = doc.querySelector("#story-order");
  touchTargets([order], "时间排序");
  inputSearch(doc, "");
  for (const value of ["oldest", "newest"]) {
    order.value = value;
    order.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
    const dates = [...doc.querySelectorAll("#timeline time")].map(time => time.dateTime);
    expect(dates.length > 1, "缺少可排序的示例回忆");
    expect(dates.every((date, index) => !index || (value === "oldest"
      ? date >= dates[index - 1] : date <= dates[index - 1])), "回忆时间顺序错误");
  }
  inputSearch(doc, rain.date);
  expect(doc.querySelectorAll("#timeline li").length === 2, "同日检索未显示两条记录");
  const sameDay = [...doc.querySelectorAll("#timeline time")].map(time => time.dateTime);
  expect(sameDay[0] === storyMoment("tea").occurredAt && sameDay[1] === rain.occurredAt,
    "同日两段回忆未按实际时分倒序排列");
  inputSearch(doc, "");
}

async function openHomeWriter(doc) {
  const page = doc.querySelector('[data-page="home"]');
  const desk = doc.querySelector('[data-page="desk"]');
  const write = page.querySelector("[data-write]");
  touchTargets(page.querySelectorAll("[data-write]"), "记录此刻入口");
  write.click();
  await until(() => !desk.hidden && desk.querySelector(".desk-form")?.getClientRects().length,
    "首页记录入口未打开书桌表单");
  const form = desk.querySelector(".desk-form");
  const values = { title: "时光集入口验收", date: storyMoment("strawberry").date,
    mine: "一起吃了草莓蛋糕。",
    yours: "最后一口留给了你。", stage: "daily" };
  for (const [name, value] of Object.entries(values)) form.elements[name].value = value;
  form.requestSubmit();
  await until(() => desk.querySelector(".desk-detail h2")?.textContent === values.title,
    "通过首页入口填写的小记未保存");
  doc.querySelector('.primary-nav [data-view="home"]').click();
  await until(() => !page.hidden
    && doc.querySelector("#timeline strong")?.textContent === values.title,
    "保存后首页未显示自己的回忆");
  expect(doc.querySelector('[data-source="personal"]').getAttribute("aria-pressed") === "true",
    "保存后没有切换为我的记录");
  doc.querySelector("#timeline button").click();
  const dialog = doc.querySelector("#reader");
  expect(dialog.dataset.view === "personal" && dialog.textContent.includes(values.mine)
    && dialog.textContent.includes(values.yours), "首页回读丢失两人的内容");
  inspectReader(doc);
}

async function checkPersonalCollection(doc) {
  const view = doc.defaultView, storage = view.indexedDB;
  const originalOpen = storage.open;
  const name = "collection-qa-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  storage.open = (_, ...args) => originalOpen.call(storage, name, ...args);
  try {
    doc.querySelector('[data-source="personal"]').click();
    view.dispatchEvent(new view.Event("focus"));
    await until(() => doc.querySelector("#chapter .chapter-empty")
      && doc.querySelector("#timeline .timeline-empty"), "空的个人时光集未显示记录入口");
    touchTargets(doc.querySelectorAll("#chapter button"), "空时光集写作入口");
    expect(!doc.querySelector("#timeline li"), "我的记录混入示例故事");
    await openHomeWriter(doc);
  } finally {
    delete storage.open;
    await new Promise((resolve, reject) => {
      const request = storage.deleteDatabase(name);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("验收数据库未能清理"));
    });
    doc.querySelector('[data-source="sample"]').click();
    view.dispatchEvent(new view.Event("focus"));
  }
}

async function checkHome(doc, page) {
  const start = doc.querySelector("#encounter-start");
  const encounter = storyMoment("hello");
  expect(start?.dateTime === encounter.occurredAt && start.textContent.includes(encounter.time),
    "首页相遇起点与故事时间不一致");
  doc.querySelector('[data-source="sample"]').click();
  touchTargets(doc.querySelectorAll("[data-source]"), "选择回忆来源");
  expect(doc.querySelector('[data-source="sample"]').getAttribute("aria-pressed") === "true",
    "未选中示例时光");
  checkMotion(doc);
  checkChapters(doc);
  checkSorting(doc);
  const featured = page.querySelector("[data-action=featured]");
  featured.click();
  inspectAlbumReading(doc, expect, together);
  inspectReader(doc);
  await checkPersonalCollection(doc);
}

async function exercise(doc, key, page) {
  if (key === "home") await checkHome(doc, page);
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
    inspectAlbumReading(doc, expect, rain);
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
  await until(() => frame.contentDocument?.querySelector("#journey-tabs button"), "Demo 加载超时");
  const doc = frame.contentDocument;
  doc.querySelector('[data-source="sample"]').click();
  await doc.fonts.ready;
  expect(frame.contentWindow.innerWidth === size[0], "测试视口宽度异常");
  expect(frame.contentWindow.innerHeight === size[1], "测试视口高度异常");
  const nav = doc.querySelector(".primary-nav");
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
