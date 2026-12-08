function match(kind) {
  const cn = kind === "gomoku" ? "在线五子棋" : "在线军棋翻棋";
  const en = kind === "gomoku" ? "Online Gomoku" : "Online Junqi";
  return `<section class="online-match" data-online-kind="${kind}"
    ${kind === "junqi" ? "hidden" : ""}>
    <h3 data-english-text="${en}">${cn}</h3>
    <p class="muted" data-online-denied data-english-text="Use a bound partner account to play.">
      请使用已绑定的情侣账号。</p>
    <div data-online-member hidden>
      <div class="online-match-tools">
        <div class="online-match-status"><strong data-online-seat></strong>
          <span data-online-status role="status"></span></div>
        <div class="room-actions">
          <button class="button" type="button" data-online-start
            data-english-text="Start a game">开始新局</button>
          <button class="text-button" type="button" data-online-resign
            data-english-text="Resign">认输</button>
          <button class="text-button" type="button" data-online-refresh
            data-english-text="Sync game">同步棋局</button>
        </div>
        <p class="online-feedback" role="status" data-online-feedback></p>
      </div>
      <div class="online-board" data-kind="${kind}" role="group" aria-label="${cn}"
        data-english-label="${en}"></div>
    </div>
  </section>`;
}

export const onlineMarkup = `<div class="room-card online-lobby">
  <div class="online-toolbar">
    <div><p class="room-kicker" translate="no">PLAY TOGETHER, ANYWHERE</p>
      <h2 data-english-text="Play from anywhere">异地一起玩</h2></div>
    <label><span data-english-text="Choose a game">选择在线游戏</span>
      <select><option value="gomoku" data-english-text="Gomoku">五子棋</option>
        <option value="junqi" data-english-text="Junqi">军棋翻棋</option></select></label>
  </div>
  <p class="room-description" data-match-description
    data-english-text="Separate devices, one shared board. Autosync.">
    两台设备共用一局棋。longlong 先手，jingjing 后手，离开后仍可继续。</p>
  <p class="muted" data-online-entry hidden>
    <a href="#account" data-online-login data-english-text="Open account site for online play">
      前往账号站联机</a>
  </p>
  <div data-online-actions hidden>
    <button class="button" type="button" data-online-share
      data-english-text="Copy game link">复制对局链接</button>
    <span data-share-status role="status"></span>
    <input data-online-link type="url" readonly hidden aria-label="对局链接"
      data-english-label="Game link">
  </div>
  ${match("gomoku")}${match("junqi")}
</div>`;
