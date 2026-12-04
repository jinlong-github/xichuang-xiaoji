export const companionMarkup = `<div class="room-grid companion-grid">
  <section class="room-card pet-card" aria-labelledby="pet-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">♡</span>
      <div><p class="room-kicker" translate="no">LITTLE TANGTANG</p>
        <h2 id="pet-heading" data-english-text="Our little cat">共同宠物 · 糖糖</h2></div>
    </header>
    <p class="room-description" data-english-text="Care at your own pace. No missed-day penalty.">
      不用每天打卡，也不会因为忙碌而掉级。一起慢慢陪它长大。</p>
    <div class="pet-art" data-level="1"></div>
    <div class="pet-metrics">
      <span data-english-text="Growth level">成长阶段</span><strong data-pet-level>—</strong>
      <span data-english-text="Shared care">共同陪伴</span><strong data-pet-count>—</strong>
    </div>
    <progress max="3" value="0" aria-label="成长进度" data-english-label="Growth progress"></progress>
    <p class="pet-last" data-pet-last></p>
    <div class="room-actions">
      <button class="button" type="button" data-care="feed" data-english-text="Feed">喂食</button>
      <button class="button secondary" type="button" data-care="pet"
        data-english-text="Pet">摸摸</button>
      <button class="button secondary" type="button" data-care="play"
        data-english-text="Play">陪它玩</button>
      <button class="text-button" type="button" data-shared-refresh
        data-english-text="Sync">同步</button>
    </div>
    <p class="room-status" role="status" data-shared-status></p>
  </section>
  <section class="room-card signal-card" aria-labelledby="signal-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">✦</span>
      <div><p class="room-kicker" translate="no">ACROSS THE DISTANCE</p>
        <h2 id="signal-heading" data-english-text="Thinking of you">此刻想你</h2></div>
    </header>
    <p class="room-description" data-english-text="Send a little feeling across the distance.">
      不在身边时，也可以让对方知道：今天有想到你。</p>
    <p data-signal-denied data-english-text="Only the two partner accounts may send signals.">
      心动信号仅限两个已绑定的情侣账户。</p>
    <div data-signal-member hidden>
      <div class="signal-receive">
        <span data-english-text="Latest from your partner">对方最新的心意</span>
        <strong data-signal-received></strong>
      </div>
      <div class="signal-actions">
        <button class="button secondary" type="button" data-signal="miss"
          data-english-text="Miss you ♡">想你 ♡</button>
        <button class="button secondary" type="button" data-signal="hug"
          data-english-text="Hug">给你抱抱</button>
        <button class="button secondary" type="button" data-signal="kiss"
          data-english-text="Kiss">亲亲你</button>
        <button class="button secondary" type="button" data-signal="goodnight"
          data-english-text="Good night">晚安好梦</button>
      </div>
      <p class="signal-sent" data-signal-sent></p>
      <button class="text-button" type="button" data-shared-refresh
        data-english-text="Sync signals">同步心意</button>
      <p class="room-status" role="status" data-shared-status></p>
    </div>
  </section>
</div>`;
