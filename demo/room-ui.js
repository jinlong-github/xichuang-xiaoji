import { filterWishes, filterLetters, roomPage } from "./room-list-model.js";
import { pagination } from "./pagination.js";

const wishMarkup = `
  <section class="room-card room-wishes" aria-labelledby="room-wish-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">♡</span>
      <div><p class="room-kicker" translate="no">OUR LITTLE WISHES</p>
        <h2 id="room-wish-heading" data-english-text="Our wish list">共同愿望清单</h2></div>
    </header>
    <p class="room-description" data-english-text="Make plans together, one little wish at a time.">
      想一起做的事情，一件件写下，慢慢实现。</p>
    <div class="room-progress"><progress max="1" value="0"></progress>
      <span data-wish-count translate="no">0 / 0</span></div>
    <form class="room-form" data-wish-form>
      <h3 data-wish-mode data-english-text="Add a wish">许一个小愿望</h3>
      <p class="room-readonly" data-english-text="This operation is read-only.">
        当前未开启此项修改权限。</p>
      <label><span data-english-text="Wish">愿望</span>
        <input name="title" maxlength="120" required></label>
      <label><span data-english-text="Little details (optional)">小小计划（选填）</span>
        <textarea name="detail" rows="2" maxlength="600"></textarea></label>
      <div class="room-actions">
        <button class="button" type="submit" data-english-text="Save wish">收藏愿望</button>
        <button class="text-button" type="button" data-wish-cancel hidden
          data-english-text="Cancel edit">取消编辑</button>
      </div>
    </form>
    <p class="room-status" data-wish-status role="status" aria-live="polite"></p>
    <div class="room-filter">
      <label><span data-english-text="Search wishes">搜索愿望</span>
        <input type="search" data-wish-search maxlength="120"></label>
      <label><span data-english-text="Status">状态</span>
        <select data-wish-filter>
          <option value="all" data-english-text="All">全部</option>
          <option value="open" data-english-text="To do">待实现</option>
          <option value="done" data-english-text="Fulfilled">已实现</option>
        </select></label>
    </div>
    <div class="room-list" data-wish-list></div>
    <div data-wish-pages></div>
  </section>`;

const letterMarkup = `
  <section class="room-card room-mail" aria-labelledby="room-mail-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">✉</span>
      <div><p class="room-kicker" translate="no">LOVE LETTERS</p>
        <h2 id="room-mail-heading" data-english-text="Love mailbox">心动信箱</h2></div>
    </header>
    <p class="room-description" data-english-text="A little letter, just for the person you love.">
      把没说出口的喜欢，写成一封只寄给对方的信。</p>
    <div data-mail-member>
      <form class="room-form" data-letter-form>
        <h3 data-english-text="Write a love letter">写一封情书</h3>
        <p class="room-readonly" data-english-text="Sending is not enabled for your account.">
          当前未开启发送权限。</p>
        <p class="room-recipient"><span data-english-text="To:">寄给：</span>
          <strong data-letter-recipient translate="no"></strong></p>
        <label><span data-english-text="Subject">信的标题</span>
          <input name="title" required maxlength="120"></label>
        <label><span data-english-text="Your letter">想对你说</span>
          <textarea name="message" rows="5" required maxlength="2000"></textarea></label>
        <p data-letter-reply class="room-recipient" hidden translate="no"></p>
        <div class="room-actions">
          <button class="button" type="submit" data-english-text="Send love letter">寄出心意</button>
          <button class="text-button" type="button" data-reply-cancel hidden
            data-english-text="Cancel reply">取消回信</button>
        </div>
      </form>
      <p class="room-status" data-letter-status role="status" aria-live="polite"></p>
      <div class="room-filter">
        <label><span data-english-text="Search letters">搜索情书</span>
          <input type="search" data-letter-search maxlength="120"></label>
        <label><span data-english-text="Read status">阅读状态</span>
          <select data-letter-filter>
            <option value="all" data-english-text="All">全部</option>
            <option value="unread" data-english-text="Unconfirmed">未确认已读</option>
            <option value="read" data-english-text="Read">已读</option>
          </select></label>
      </div>
      <h3 class="room-list-heading" data-english-text="Received letters">收到的情书</h3>
      <p class="room-recipient" data-inbox-count translate="no"></p>
      <div class="room-list" data-letter-inbox></div>
      <div data-inbox-pages></div>
      <h3 class="room-list-heading" data-english-text="Sent letters">寄出的情书</h3>
      <div class="room-list" data-letter-outbox></div>
      <div data-outbox-pages></div>
    </div>
    <p class="room-description" data-mail-admin hidden
      data-english-text="Only the two bound partner accounts can use this mailbox.">
      信箱仅向两位已绑定的情侣账号开放，管理员账号不参与收发。</p>
  </section>`;

function el(tag, cn, en, style) {
  const item = document.createElement(tag);
  if (cn !== undefined) item.textContent = cn;
  if (en !== undefined) item.dataset.englishText = en;
  if (style) item.className = style;
  return item;
}

function userText(tag, value, style) {
  const item = el(tag, value, undefined, style);
  item.setAttribute("translate", "no");
  return item;
}

function action(cn, en, permission, run) {
  const button = el("button", cn, en, "text-button");
  button.type = "button";
  button.dataset.roomPermission = permission;
  button.addEventListener("click", run);
  return button;
}

function stamp(value) {
  if (!Number.isFinite(value)) return "";
  return new Date(value + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");
}

export function roomNotice(root) {
  const message = el("p", "请登录已授权账号，打开双人空间。",
    "Sign in to an authorized account to open our private space.", "room-card");
  root.replaceChildren(message);
}

export function makeRoomView(root, slot) {
  const shell = el("div", undefined, undefined, "room-shell");
  shell.innerHTML = `
    <div class="room-topbar">
      <p data-english-text="A private place for the little things that matter.">
        这里的小愿望和悄悄话，都不会出现在公开时光轴上。</p>
      <div class="room-actions">
        <button class="text-button" type="button" data-room-refresh
          data-english-text="Refresh together">同步最新记录</button>
        <a class="button secondary" href="#desk" data-english-text="Our diary">我们的书桌</a>
      </div>
    </div><div class="room-grid">${wishMarkup}${letterMarkup}</div>`;
  const find = key => shell.querySelector("[data-" + key + "]");
  const partner = slot === "longlong" ? "jingjing" : slot === "jingjing" ? "longlong" : null;
  find("mail-member").hidden = !partner;
  find("mail-admin").hidden = Boolean(partner);
  find("letter-recipient").textContent = partner || "";
  root.replaceChildren(shell);
  return { shell, partner, refresh: find("room-refresh"), wishForm: find("wish-form"),
    wishMode: find("wish-mode"), cancel: find("wish-cancel"), wishes: find("wish-list"),
    count: find("wish-count"), progress: shell.querySelector("progress"),
    wishStatus: find("wish-status"), letterForm: find("letter-form"),
    letterStatus: find("letter-status"), inbox: find("letter-inbox"),
    outbox: find("letter-outbox"), wishSearch: find("wish-search"), wishFilter: find("wish-filter"),
    wishPages: find("wish-pages"), letterSearch: find("letter-search"),
    letterFilter: find("letter-filter"), inboxPages: find("inbox-pages"),
    outboxPages: find("outbox-pages"), inboxCount: find("inbox-count"),
    reply: find("letter-reply"), replyCancel: find("reply-cancel") };
}

function wishCard(wish, actions) {
  const card = el("article", undefined, undefined, "room-wish-item");
  card.dataset.done = String(wish.done);
  const heading = userText("h3", wish.title, "room-item-title");
  const status = wish.done ? el("span", "已实现", "Fulfilled", "room-pill") :
    el("span", "待实现", "To do", "room-pill");
  const head = el("div", undefined, undefined, "room-item-header");
  head.append(heading, status);
  card.append(head);
  if (wish.detail) card.append(userText("p", wish.detail, "room-item-text"));
  card.append(userText("p", wish.createdBy + " · " + stamp(wish.createdAt), "room-item-meta"));
  const controls = el("div", undefined, undefined, "room-actions");
  controls.append(action(wish.done ? "重新打开" : "一起完成", wish.done ? "Reopen" : "Complete",
    "notesEdit", () => actions.toggle(wish)));
  if (!wish.done) {
    controls.append(action("安排计划", "Make a plan", "notesCreate", () => actions.plan(wish)));
  }
  controls.append(action("编辑", "Edit", "notesEdit", () => actions.edit(wish)));
  controls.append(action("删除", "Delete", "notesDelete", () => actions.remove(wish)));
  card.append(controls);
  return card;
}

export function drawWishes(view, items, actions, state) {
  const done = items.filter(wish => wish.done).length;
  view.progress.max = Math.max(1, items.length);
  view.progress.value = done;
  view.progress.setAttribute("aria-label", done + " / " + items.length);
  view.count.textContent = done + " / " + items.length;
  const page = roomPage(filterWishes(items, view.wishSearch.value, view.wishFilter.value),
    state.wishPage);
  state.wishPage = page.page;
  const nodes = page.items.map(wish => wishCard(wish, actions));
  if (!nodes.length) nodes.push(el("p", "没有符合条件的愿望。",
    "No matching wishes.", "room-empty"));
  view.wishes.replaceChildren(...nodes);
  view.wishPages.replaceChildren(pagination(page, next => actions.page("wishPage", next)));
}

function letterCard(letter, actions, opened) {
  const card = el("details", undefined, undefined, "room-letter");
  card.dataset.letterId = letter.id;
  card.open = opened.has(letter.id);
  const summary = el("summary");
  summary.append(userText("strong", letter.title), userText("span",
    letter.from + " → " + letter.to + " · " + stamp(letter.createdAt), "room-item-meta"));
  const status = el("span", letter.readAt ? "已读" : "未确认已读",
    letter.readAt ? "Read" : "Unconfirmed", "room-pill");
  status.dataset.letterRead = String(Boolean(letter.readAt));
  summary.append(status);
  card.append(summary, userText("p", letter.message, "room-letter-body"));
  const controls = el("div", undefined, undefined, "room-actions");
  if (letter.direction === "sent") {
    controls.append(action("撤回情书", "Withdraw letter", "notesDelete",
      () => actions.withdraw(letter)));
  } else {
    if (!letter.readAt) {
      const markRead = action("确认已读", "Mark as read", "notesEdit", () =>
        actions.read(letter, () => {
          // Move focus before this control is disabled and then removed.
          if (document.activeElement === markRead) summary.focus();
        }));
      controls.append(markRead);
    }
    const reply = action("回复", "Reply", "notesCreate", () => actions.reply(letter));
    reply.dataset.roomCompose = "";
    controls.append(reply);
  }
  card.append(controls);
  return card;
}

function drawMailbox(host, pages, items, actions, state, key, filter) {
  const focused = document.activeElement;
  const letterId = focused?.matches("summary") && host.contains(focused)
    ? focused.parentElement.dataset.letterId : null;
  const opened = new Set([...host.querySelectorAll("details[open]")].map(n => n.dataset.letterId));
  const page = roomPage(items, state[key]);
  state[key] = page.page;
  const cards = page.items.map(letter => letterCard(letter, actions, opened));
  if (!cards.length) cards.push(el("p", "没有符合条件的情书。", "No matching letters.", "room-empty"));
  host.replaceChildren(...cards);
  pages.replaceChildren(pagination(page, next => actions.page(key, next)));
  if (letterId) {
    const target = cards.find(card => card.dataset.letterId === letterId)?.querySelector("summary") ||
      host.querySelector("summary") || filter;
    target.focus();
  }
}

export function drawLetters(view, items, actions, state) {
  const received = items.filter(letter => letter.direction === "received");
  const unread = received.filter(letter => !letter.readAt).length;
  const english = document.documentElement.lang === "en";
  view.inboxCount.textContent = english ? unread + " unconfirmed / " + received.length :
    unread + " 封未确认已读 / 共 " + received.length + " 封";
  const visible = filterLetters(items, view.letterSearch.value, view.letterFilter.value);
  drawMailbox(view.inbox, view.inboxPages, visible.filter(l => l.direction === "received"),
    actions, state, "inboxPage", view.letterFilter);
  drawMailbox(view.outbox, view.outboxPages, visible.filter(l => l.direction === "sent"),
    actions, state, "outboxPage", view.letterFilter);
}

export function roomStatus(target, cn, en = cn) {
  target.dataset.englishText = en;
  target.textContent = cn;
}

export function setWishMode(view, editing) {
  roomStatus(view.wishMode, editing ? "编辑小愿望" : "许一个小愿望",
    editing ? "Edit wish" : "Add a wish");
  view.cancel.hidden = !editing;
}
