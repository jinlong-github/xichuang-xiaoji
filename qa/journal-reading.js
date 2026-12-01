function pictureFile(view) {
  const gif = atob("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==");
  const pixels = Uint8Array.from(gif, char => char.charCodeAt(0));
  return new view.File([pixels], "original.gif", { type: "image/gif" });
}

function upload(input, ...files) {
  const view = input.ownerDocument.defaultView;
  const selection = new view.DataTransfer();
  files.forEach(file => selection.items.add(file));
  input.files = selection.files;
  input.dispatchEvent(new view.Event("change", { bubbles: true }));
}

async function checkDraft(detail, expect) {
  const photo = detail.querySelector(".desk-photo");
  const img = photo.querySelector("img");
  await img.decode();
  const writing = detail.querySelector(".desk-writing");
  const left = photo.getBoundingClientRect(), right = writing.getBoundingClientRect();
  const sheet = detail.querySelector(".desk-sheet");
  const view = detail.ownerDocument.defaultView;
  const em = parseFloat(view.getComputedStyle(detail.ownerDocument.documentElement).fontSize);
  if (sheet.getBoundingClientRect().width >= 35 * em) {
    expect(left.right <= right.left + 1, "宽屏书桌未将原图置于左页");
  } else {
    expect(left.bottom <= right.top + 1, "窄屏书桌未将原图置于文字之前");
  }
  expect(photo === sheet.firstElementChild, "原图阅读顺序不符");
  expect(sheet.querySelector("time").dateTime === "2026-04-18", "小记日期缺少机器可读值");
  expect(sheet.textContent.includes("桥头"), "小记遗漏地点");
  const author = writing.querySelector("[data-author]");
  expect(author?.textContent === "jingjing 的回忆", "只有 jingjing 撰写时署名不符");
  expect(writing.querySelectorAll("section").length === 1, "单人小记出现空白署名段落");
}

async function writeAndRead(page, expect, until) {
  const form = page.querySelector("form"), detail = page.querySelector(".desk-detail");
  const doc = page.ownerDocument;
  page.querySelector("[data-do=write]").click();
  const values = { title: "桥边", date: "2026-04-18", place: "桥头", mine: "", yours: "我记得石阶。" };
  for (const [key, value] of Object.entries(values)) form.elements[key].value = value;
  upload(form.elements.photo, pictureFile(doc.defaultView));
  form.requestSubmit();
  await until(() => detail.querySelector("h2")?.textContent === values.title, "单人小记未保存");
  await checkDraft(detail, expect);
  const edit = Array.from(detail.querySelectorAll("button")).find(b => b.textContent === "编辑");
  edit.click();
  form.elements.mine.value = "我记得风声。";
  form.requestSubmit();
  await until(() => detail.querySelectorAll("[data-author]").length === 2, "编辑双人小记失败");
  const before = detail.querySelector(".desk-sheet");
  doc.querySelector('nav [data-view="home"]').click();
  await until(() => page.hidden, "未切离书桌");
  doc.querySelector('nav [data-view="desk"]').click();
  await until(() => !page.hidden && detail.querySelector(".desk-sheet") !== before, "回读失败");
  const voices = [...detail.querySelectorAll(".desk-voice")];
  expect(voices[0]?.textContent.includes("longlong 的回忆我记得风声。")
    && voices[1]?.textContent.includes("jingjing 的回忆我记得石阶。"), "回读的署名或正文不符");
  await detail.querySelector(".desk-photo img").decode();
}

async function checkImported(page, expect, until) {
  const view = page.ownerDocument.defaultView;
  const lines = ["---", "title: 导入小记", "date: 2026-04-18", "---", "# 导入小记", "第一段",
    "图前![石阶](original.gif)图后", "## jingjing 的回忆", "第二段", "# 导入小记"];
  const md = new view.File([lines.join("\n")], "桥边.md", { type: "text/markdown" });
  upload(page.querySelector("[data-file=files]"), md, pictureFile(view));
  const detail = page.querySelector(".desk-detail");
  await until(() => detail.querySelector("h2")?.textContent === "导入小记", "导入图文失败");
  const prose = detail.querySelector(".desk-prose");
  const rendered = Array.from(prose.children, line => line.textContent);
  expect(rendered.join("|") === "第一段|图前图后|jingjing 的回忆|第二段|导入小记", "导入段落顺序有误");
  const image = prose.querySelector("img");
  expect(image?.alt === "石阶" && image.previousSibling.data === "图前"
    && image.nextSibling.data === "图后", "导入配图未保留原文位置与图说");
  await image.decode();
}

export async function checkJournalReading(page, expect, until) {
  const storage = page.ownerDocument.defaultView.indexedDB;
  const originalOpen = storage.open;
  const name = "journal-qa-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  storage.open = (_, ...args) => originalOpen.call(storage, name, ...args);
  try {
    await writeAndRead(page, expect, until);
    await checkImported(page, expect, until);
  } finally {
    delete storage.open;
    await new Promise((resolve, reject) => {
      const request = storage.deleteDatabase(name);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
  }
}
