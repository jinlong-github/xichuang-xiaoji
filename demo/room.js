import { accessState, canReadPrivate } from "./access.js";

export function newConsent() {
  return { share: [false, false], ai: [false, false] };
}

export function shared(record) {
  return record.share.every(Boolean);
}

export function searchable(record) {
  return shared(record) && record.ai.every(Boolean);
}

export function changeConsent(record, actor, purpose, allowed) {
  if (purpose === "ai" && !shared(record)) return;
  record[purpose][actor] = allowed;
  if (purpose === "share" && !allowed) record.ai.fill(false);
}

function paragraph(text, style = "muted") {
  const node = document.createElement("p");
  node.className = style;
  node.textContent = text;
  return node;
}

export function mountRoom(root) {
  const state = accessState();
  const card = document.createElement("section");
  card.className = "panel stack";
  const heading = document.createElement("h2");
  heading.textContent = "我们的双人空间";
  card.append(heading);
  if (!canReadPrivate()) {
    card.append(paragraph("这里仅对 longlong、jingjing 和管理员开放。"));
  } else {
    const who = state.user?.slot === "admin" ? "管理员" : state.user?.slot;
    card.append(paragraph("当前身份：" + who));
    card.append(paragraph(state.canWrite ? "按管理员授权，可以共同整理小记、照片和纪念日。" :
      "当前为只读成员，可以浏览私密记录、打开书桌和下载备份。"));
    card.append(paragraph("新小记默认私密。勾选公开并保存后，游客才可以浏览文字与照片。"));
    card.append(paragraph("身份由登录账号和管理员授权确定，无法在页面上切换成另一位成员。"));
    const link = document.createElement("a");
    link.href = "#desk";
    link.className = "button";
    link.textContent = "打开我们的书桌";
    card.append(link);
  }
  root.replaceChildren(card);
}
