const sizes = [
  [320, 568], [360, 640], [390, 844], [844, 390],
  [600, 960], [768, 1024], [1024, 768], [1440, 900]
];
const stage = document.querySelector("#stage");
const select = document.querySelector("#size");
const runButton = document.querySelector("#run");
const results = document.querySelector("#results");
const status = document.querySelector("#status");
let running = false;

function expect(ok, reason) {
  if (!ok) throw new Error(reason);
}

async function until(check, reason) {
  const end = performance.now() + 10000;
  while (!check()) {
    expect(performance.now() < end, reason);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}

function visible(item) {
  if (!item) return false;
  const rect = item.getBoundingClientRect();
  const style = item.ownerDocument.defaultView.getComputedStyle(item);
  return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden";
}

function openFrame([width, height]) {
  const frame = document.createElement("iframe");
  frame.title = width + " × " + height + " 游客时光集预览";
  frame.width = String(width);
  frame.height = String(height);
  frame.src = "../";
  stage.replaceChildren(frame);
  return frame;
}

async function ready(frame) {
  await until(() => frame.contentDocument?.querySelectorAll("#journey-tabs button").length === 5,
    "页面初始化未完成，无法验收");
  const doc = frame.contentDocument;
  expect(doc.documentElement.dataset.auth === "guest", "页面当前不是游客权限");
  return doc;
}

function checkWidth(doc, scope, name) {
  const root = doc.documentElement;
  expect(root.scrollWidth <= root.clientWidth + 1, name + "：页面横向溢出");
  const controls = scope.querySelectorAll("a, button, input, select, textarea, img");
  for (const item of controls) {
    if (!visible(item) || item.classList.contains("skip-link")) continue;
    const rect = item.getBoundingClientRect();
    const label = item.name || item.id || item.tagName;
    expect(rect.left >= -1 && rect.right <= root.clientWidth + 1, name + "：控件越界 " + label);
  }
}

function touchTargets(items, name) {
  const controls = Array.from(items).filter(visible);
  expect(controls.length, name + "：缺少可见操作");
  for (const control of controls) {
    const box = control.getBoundingClientRect();
    const label = control.dataset.view || control.textContent.trim().slice(0, 12);
    expect(box.width >= 43.99 && box.height >= 43.99,
      name + "：" + label + " 可点范围不足 44 × 44");
  }
}

function checkGuestControls(doc) {
  const mutations = doc.querySelectorAll("[data-write], [data-requires-write]");
  expect(!Array.from(mutations).some(visible), "游客看到了写作或私密空间入口");
  expect(!visible(doc.querySelector('.primary-nav [data-view="desk"]')), "书桌导航未隐藏");
  expect(!visible(doc.querySelector('.primary-nav [data-view="room"]')), "双人空间导航未隐藏");
  expect(!visible(doc.querySelector(".desk-form")), "游客看到了编辑表单");
  expect(!visible(doc.querySelector("#room-role")), "游客看到了模拟身份切换");
}

async function routeTo(view, route) {
  if (view.location.hash === "#" + route) return;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("栏目地址未更新：" + route)), 10000);
    view.addEventListener("hashchange", () => {
      clearTimeout(timeout);
      resolve();
    }, { once: true });
    view.location.hash = route;
  });
}

async function visit(doc, route, visiblePage = route) {
  await routeTo(doc.defaultView, route);
  await until(() => visible(doc.querySelector('[data-page="' + visiblePage + '"]')),
    "栏目未打开：" + route);
  return doc.querySelector('[data-page="' + visiblePage + '"]');
}

function inspectReader(doc) {
  const dialog = doc.querySelector("#reader");
  expect(dialog.open, "阅读弹窗未打开");
  const box = dialog.getBoundingClientRect();
  const close = dialog.querySelector(".reader-close");
  const button = close.getBoundingClientRect();
  expect(box.top >= -1 && box.bottom <= doc.documentElement.clientHeight + 1, "弹窗纵向越界");
  expect(button.top >= box.top && button.bottom <= box.bottom, "关闭按钮超出弹窗");
  expect(dialog.scrollWidth <= dialog.clientWidth + 1, "阅读内容横向溢出");
  touchTargets([close], "阅读关闭");
  checkWidth(doc, dialog, "阅读弹窗");
}

function closeReader(doc) {
  doc.querySelector(".reader-close").click();
  expect(!doc.querySelector("#reader").open, "阅读弹窗未关闭");
}

function checkChapters(doc) {
  const expected = [
    ["encounter", "故事开始于一句你好"], ["know", "晚安之前，再聊五分钟"],
    ["meet", "把屏幕里的你，带到身边"], ["love", "晚霞里，刚好牵住你"],
    ["daily", "草莓留给你，今天也留给你"]
  ];
  doc.querySelector('[data-source="sample"]').click();
  for (const [id, title] of expected) {
    const tab = doc.querySelector("#stage-" + id);
    touchTargets([tab], "恋爱阶段");
    tab.click();
    expect(doc.querySelector("#chapter h3")?.textContent === title, "阶段故事不符：" + id);
    expect(doc.querySelector("#stage-" + id).getAttribute("aria-selected") === "true",
      "阶段未选中：" + id);
    checkWidth(doc, doc.querySelector("#chapter"), "阶段内容");
  }
  doc.querySelector("#chapter button").click();
  inspectReader(doc);
  expect(doc.querySelector("#reader-content").textContent.includes("longlong"), "缺少回忆署名");
  closeReader(doc);
}

function search(doc, text) {
  const input = doc.querySelector("#search");
  input.value = text;
  input.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
}

function checkSearchAndSort(doc) {
  const order = doc.querySelector("#story-order");
  touchTargets([order], "排序");
  search(doc, "");
  for (const value of ["oldest", "newest"]) {
    order.value = value;
    order.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
    const dates = [...doc.querySelectorAll("#timeline time")].map(item => item.dateTime);
    expect(dates.length === 8, "示例回忆数量不符");
    expect(dates.every((date, index) => !index || (value === "oldest"
      ? date >= dates[index - 1] : date <= dates[index - 1])), "时间顺序错误");
  }
  search(doc, "2026-11-28");
  expect(doc.querySelectorAll("#timeline li").length === 2, "同日搜索没有显示两条记录");
  search(doc, "纸灯");
  expect(doc.querySelectorAll("#timeline li").length > 0, "地点搜索不可用");
  search(doc, "");
}

async function checkAlbum(doc) {
  const page = await visit(doc, "album");
  await until(() => page.querySelector(".album-card"), "相册没有载入照片");
  const card = page.querySelector(".album-card");
  touchTargets([card], "相册照片");
  checkWidth(doc, page, "相册");
  card.click();
  inspectReader(doc);
  expect(visible(doc.querySelector('#reader a[target="_blank"]')), "缺少查看原图入口");
  const read = [...doc.querySelectorAll("#reader button")]
    .find(button => button.textContent === "读当天的小记");
  expect(read, "缺少照片对应的小记入口");
  read.click();
  inspectReader(doc);
  expect(doc.querySelector("#reader-content h2"), "照片对应的原文未打开");
  closeReader(doc);
}

async function checkDay(doc) {
  const page = await visit(doc, "day");
  await until(() => page.querySelector(".activity-calendar"), "纪念日未成功载入");
  expect(!page.querySelector("form, input, button[type=submit]"), "游客看到了纪念日编辑控件");
  expect(page.textContent.includes("只有两位成员和管理员可以修改"), "缺少纪念日只读说明");
  checkWidth(doc, page, "纪念日");
}

function checkAccount(doc, session) {
  const page = doc.querySelector('[data-page="account"]');
  expect(page.textContent.includes("谁可以做什么"), "账户页缺少权限说明");
  expect(page.textContent.includes("两位成员和一位管理员"), "权限范围不清楚");
  expect(!page.querySelector(".account-users"), "游客可以访问用户管理");
  const link = session.authenticated ? [...page.querySelectorAll("button")]
    .find(button => button.textContent === "退出登录") : page.querySelector('a[href="/login.html"]');
  expect(link && (session.authenticated || link.target === "_top"), "登录或退出入口不可用");
  touchTargets([link], "账户登录入口");
  checkWidth(doc, page, "账户与权限");
}

async function checkProtectedRoutes(doc, session) {
  for (const route of ["desk", "room"]) {
    await visit(doc, route, "account");
    expect(!visible(doc.querySelector('[data-page="' + route + '"]')), "受限栏目可见：" + route);
    expect(!doc.querySelector("#journal .desk-form"), "手输地址后挂载了编辑表单");
    expect(!doc.querySelector("#room-role"), "手输地址后可以切换成员身份");
    checkAccount(doc, session);
  }
}

async function checkPreferences(doc) {
  const set = (name, value) => {
    const select = doc.querySelector('[name="' + name + '"]');
    select.value = value;
    select.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
  };
  for (const value of ["ocean", "sage", "lavender", "rose"]) {
    set("theme", value);
    expect(doc.documentElement.dataset.theme === value, "主题未切换");
  }
  set("language", "en");
  await until(() => doc.querySelector("#timeline-title").textContent === "Our timeline",
    "时光轴未切换为英文");
  checkWidth(doc, doc.querySelector("main"), "英文首页");
  search(doc, "Two sides of an umbrella");
  expect(doc.querySelectorAll(".axis-entry").length === 1, "英文标题搜索错误");
  doc.querySelector('[data-layout="cards"]').click();
  expect(doc.querySelectorAll(".moment-card").length === 1, "切换卡片后筛选丢失");
  doc.querySelector('[data-layout="axis"]').click();
  search(doc, "");
  set("language", "zh-CN");
}

async function inspectSize(size, session) {
  const doc = await ready(openFrame(size));
  checkGuestControls(doc);
  touchTargets(doc.querySelectorAll(".masthead a"), "导航");
  checkWidth(doc, doc.querySelector("main"), "首页");
  expect(doc.querySelector("#encounter-start").textContent === "2026/11/22 22:20", "相遇起点错误");
  checkChapters(doc);
  checkSearchAndSort(doc);
  await checkPreferences(doc);
  await checkAlbum(doc);
  await checkDay(doc);
  await checkProtectedRoutes(doc, session);
  await visit(doc, "home");
  checkGuestControls(doc);
}

async function readSession() {
  const response = await fetch("../api/session", { credentials: "same-origin", cache: "no-store" });
  expect(response.ok && response.headers.get("Content-Type")?.includes("application/json"),
    "身份服务不可用，不能确认游客状态");
  const session = await response.json();
  expect(session.canWrite === false && session.canAdmin === false,
    "当前账号具有修改权限：未执行游客验收，请在游客会话中打开本页");
  return session;
}

function result(size, error) {
  const row = document.createElement("li");
  row.dataset.result = error ? "fail" : "pass";
  row.textContent = size.join(" × ") + (error ? "　未通过：" + error : "　通过");
  results.append(row);
}

async function run() {
  if (running) return;
  running = true;
  runButton.disabled = true;
  select.disabled = true;
  results.replaceChildren();
  let passed = 0;
  try {
    const session = await readSession();
    for (const size of sizes) {
      status.textContent = "正在检查 " + size.join(" × ");
      try {
        await inspectSize(size, session);
        result(size);
        passed++;
      } catch (error) { result(size, error.message); }
    }
    status.textContent = "完成 · " + passed + " / " + sizes.length + " 个尺寸通过";
    select.value = "2";
    openFrame(sizes[2]);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    running = false;
    runButton.disabled = false;
    select.disabled = false;
  }
}

sizes.forEach((size, index) => select.add(new Option(size.join(" × "), String(index))));
select.addEventListener("change", () => openFrame(sizes[Number(select.value)]));
runButton.addEventListener("click", run);
run();
