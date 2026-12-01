const sizes = [
  [320, 568], [360, 640], [390, 844], [844, 390],
  [600, 960], [768, 1024], [1024, 768], [1440, 900]
];
const keys = ["notesCreate", "notesEdit", "notesDelete", "photosManage",
  "anniversaryManage", "notesPublish"];
const stage = document.querySelector("#stage");
const output = document.querySelector("#results");
const status = document.querySelector("#status");
const runButton = document.querySelector("#run");
const picker = document.querySelector("#size");

function expect(value, message) {
  if (!value) throw new Error(message);
}

async function until(check, message) {
  const deadline = performance.now() + 10000;
  while (!check()) {
    expect(performance.now() < deadline, message);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}

function visible(element) {
  const rect = element?.getBoundingClientRect();
  return Boolean(rect?.width && rect?.height);
}

function openFrame([width, height]) {
  const frame = document.createElement("iframe");
  frame.width = String(width);
  frame.height = String(height);
  frame.title = "模拟权限开关 " + width + " × " + height;
  frame.src = "permission-app.html";
  stage.replaceChildren(frame);
  return frame;
}

function permission(doc, key, slot = "longlong") {
  return doc?.querySelector('[data-slot="' + slot + '"] [data-permission-key="' + key + '"]');
}

async function ready(frame) {
  await until(() => permission(frame.contentDocument, "notesCreate"), "管理员卡片未加载");
  return frame.contentDocument;
}

function checkWidth(doc) {
  const root = doc.documentElement;
  expect(root.scrollWidth <= root.clientWidth + 1, "页面横向溢出");
  const panel = doc.querySelector("#account-panel");
  for (const control of panel.querySelectorAll("button, input, textarea")) {
    if (!visible(control)) continue;
    const box = control.getBoundingClientRect();
    expect(box.left >= -1 && box.right <= root.clientWidth + 1, "账户控件横向越界");
    if (control.getAttribute("role") === "switch") {
      expect(box.width >= 44 && box.height >= 44, "开关触控范围不足 44 × 44");
    }
  }
}

async function inspectLayout(size) {
  const doc = await ready(openFrame(size));
  for (const slot of ["longlong", "jingjing"]) {
    for (const key of keys) {
      const toggle = permission(doc, key, slot);
      expect(toggle?.getAttribute("role") === "switch", "缺少可访问开关：" + key);
      expect(toggle.getAttribute("aria-checked") === "true", "默认权限状态不符");
    }
  }
  const admin = doc.querySelector('[data-slot="admin"]');
  expect(admin && ![...admin.querySelectorAll('[role="switch"]')]
    .some(item => !item.disabled), "管理员存在可关闭的权限");
  checkWidth(doc);
}

function result(name, error) {
  const item = document.createElement("li");
  item.dataset.result = error ? "fail" : "pass";
  item.textContent = name + (error ? "：未通过 · " + error.message : "：通过");
  output.append(item);
}

async function check(name, run) {
  status.textContent = "正在检查：" + name;
  try { await run(); result(name); }
  catch (error) { result(name, error); }
}

async function toggleAndWait(doc, key, enabled) {
  const toggle = permission(doc, key);
  toggle.click();
  expect(toggle.disabled, "保存期间开关未禁用");
  await until(() => permission(doc, key) && !permission(doc, key).disabled, "开关保存没有结束");
  expect(permission(doc, key).getAttribute("aria-checked") === String(enabled), "开关状态未同步");
}

async function inspectSwitches(doc) {
  for (const key of keys) {
    await toggleAndWait(doc, key, false);
    await toggleAndWait(doc, key, true);
  }
  const control = permission(doc, "notesDelete");
  control.dispatchEvent(new doc.defaultView.KeyboardEvent("keydown", {
    key: "ArrowLeft", bubbles: true, cancelable: true
  }));
  await until(() => !permission(doc, "notesDelete").disabled
    && permission(doc, "notesDelete").getAttribute("aria-checked") === "false",
    "键盘左键未关闭权限");
  await toggleAndWait(doc, "notesDelete", true);
}

async function inspectFailures(doc) {
  doc.querySelector("#qa-failure").click();
  await toggleAndWait(doc, "notesEdit", true);
  expect(doc.querySelector('[data-slot="longlong"]').textContent.includes("失败"),
    "保存失败没有说明");
  doc.querySelector("#qa-conflict").click();
  await toggleAndWait(doc, "notesEdit", true);
  expect(permission(doc, "photosManage").getAttribute("aria-checked") === "false",
    "冲突后没有回读另一页面已经保存的状态");
}

async function chooseRole(doc, value) {
  const select = doc.querySelector("#qa-role");
  select.value = value;
  select.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
  await until(() => doc.querySelector(".account-identity h2")?.textContent.includes(
    value === "guest" ? "游客" : value), "身份界面未更新");
}

async function inspectReadonly(doc) {
  await chooseRole(doc, "guest");
  expect(!doc.querySelector(".account-users"), "游客仍显示用户管理");
  doc.querySelector("#qa-readonly").click();
  await chooseRole(doc, "longlong");
  expect(!doc.querySelector(".account-users"), "成员仍显示用户管理");
  expect(doc.documentElement.dataset.auth === "member", "只读成员被误判为游客");
  expect(doc.documentElement.dataset.canCreate === "false", "只读成员仍有新增权限");
  doc.defaultView.location.hash = "desk";
  await until(() => visible(doc.querySelector('[data-page="desk"]')), "只读成员无法进入书桌");
  expect(!visible(doc.querySelector('[data-do="write"]')), "只读成员仍有新增入口");
  expect(!visible(doc.querySelector(".desk-form")), "只读成员仍挂载可见编辑器");
  await until(() => doc.querySelector("#journal").textContent.includes("验收用私密回忆"),
    "只读成员未读到已有私密记录");
}

function remotePermission(doc, key) {
  doc.querySelector("#qa-permission").value = key;
  doc.querySelector("#qa-revoke").click();
}

async function inspectLiveSync(doc) {
  doc.querySelector("#qa-restore").click();
  await until(() => doc.documentElement.dataset.canCreate === "true", "前台轮询未恢复权限");
  const write = doc.querySelector('[data-do="write"]');
  write.click();
  const form = doc.querySelector(".desk-form");
  const field = form.elements.mine;
  field.value = "权限热更新时保留这段草稿";
  field.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
  remotePermission(doc, "anniversaryManage");
  await new Promise(resolve => setTimeout(resolve, 2400));
  expect(doc.querySelector(".desk-form") === form && field.value.includes("保留这段草稿"),
    "无关权限变更丢失草稿");
  expect(!form.querySelector('[type="submit"]').disabled, "无关权限关闭阻断了新增");
  remotePermission(doc, "notesCreate");
  await until(() => form.querySelector('[type="submit"]').disabled, "新增权限撤销后仍可保存");
  expect(field.value.includes("保留这段草稿"), "操作权限撤销后未保留可读草稿");
  doc.querySelector("#qa-disable").click();
  await until(() => doc.documentElement.dataset.auth === "guest", "停用未同步到页面");
  expect(!doc.querySelector("#journal").textContent.includes("保留这段草稿"), "停用后私密草稿未清理");
}

async function run() {
  runButton.disabled = true;
  picker.disabled = true;
  output.replaceChildren();
  for (const size of sizes) {
    await check("布局 " + size.join(" × "), () => inspectLayout(size));
  }
  try {
    const doc = await ready(openFrame(sizes[2]));
    await check("六项独立开关自动保存与键盘操作", () => inspectSwitches(doc));
    await check("保存失败回滚与冲突回读", () => inspectFailures(doc));
    await check("游客无管理入口及只读成员", () => inspectReadonly(doc));
    await check("远端变化同步、草稿保留与停用清理", () => inspectLiveSync(doc));
  } catch (error) { result("交互准备", error); }
  const passed = output.querySelectorAll('[data-result="pass"]').length;
  status.textContent = "完成 · " + passed + " / " + output.children.length + " 项通过";
  runButton.disabled = false;
  picker.disabled = false;
  picker.value = "2";
  openFrame(sizes[2]);
}

sizes.forEach((size, index) => picker.add(new Option(size.join(" × "), String(index))));
picker.addEventListener("change", () => openFrame(sizes[Number(picker.value)]));
runButton.addEventListener("click", run);
run();
