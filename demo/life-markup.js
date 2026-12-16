export const lifeHomeMarkup = `<div class="life-home-title">
  <div><p class="section-kicker" translate="no">LITTLE THINGS TO LOOK FORWARD TO</p>
    <h2 data-english-text="Our little daily life">我们的小日常</h2></div>
  <a class="date-home-link" href="#day" data-date-home-link>
    <span aria-hidden="true">♡</span><strong data-date-home translate="no">—</strong>
    <span aria-hidden="true">›</span></a>
</div>
<div class="life-home-grid">
  <a class="life-home-card" href="#room?tab=life">
    <span class="life-home-icon" aria-hidden="true">♡</span>
    <span class="life-home-copy">
      <span data-english-text="Our next plan">下一次期待</span>
      <strong data-life-next translate="no">—</strong>
      <small data-life-countdown translate="no"></small>
    </span><span aria-hidden="true">›</span>
  </a>
  <a class="life-home-card life-home-mood" href="#room?tab=life">
    <span class="life-home-icon" aria-hidden="true">☀</span>
    <span class="life-home-copy">
      <span data-english-text="Daily feelings">今日心情</span>
      <strong data-english-text="How are you today?">今天，你过得怎么样？</strong>
      <small data-english-text="Share a little feeling with your partner.">
        把今天的心情，轻轻告诉对方。</small>
    </span><span aria-hidden="true">›</span>
  </a>
</div>`;

export const lifeMarkup = `<div class="life-intro">
  <p class="section-kicker" translate="no">OUR LITTLE DAILY LIFE</p>
  <h2 data-english-text="Make memories, one day at a time">把喜欢，过成日常</h2>
  <p data-english-text="Plan something lovely, and share how today feels.">
    一起期待下一次见面，也一起照顾今天的心情。</p>
</div>
<section class="life-planner room-card" aria-labelledby="life-plan-title">
  <header class="life-section-head">
    <div><p class="room-kicker" translate="no">01 · OUR PLANS</p>
      <h2 id="life-plan-title" data-english-text="Our calendar">共同计划日历</h2></div>
    <button type="button" class="text-button" data-plan-sync
      data-english-text="Sync">同步</button>
  </header>
  <div class="life-stats">
    <div><strong data-plan-open translate="no">—</strong>
      <span data-english-text="Open plans">待完成</span></div>
    <div><strong data-plan-done translate="no">—</strong>
      <span data-english-text="Completed">已完成</span></div>
    <div><strong data-plan-overdue translate="no">—</strong>
      <span data-english-text="Past due">待回顾</span></div>
  </div>
  <div class="life-planner-grid">
    <div class="life-calendar">
      <header class="life-calendar-head">
        <button type="button" class="life-icon-button" data-month-step="-1"
          aria-label="上个月" data-english-label="Previous month">‹</button>
        <strong data-plan-month translate="no"></strong>
        <button type="button" class="life-icon-button" data-month-step="1"
          aria-label="下个月" data-english-label="Next month">›</button>
      </header>
      <div class="life-calendar-week" aria-hidden="true">
        <span data-english-text="M">一</span><span data-english-text="T">二</span>
        <span data-english-text="W">三</span><span data-english-text="T">四</span>
        <span data-english-text="F">五</span><span data-english-text="S">六</span>
        <span data-english-text="S">日</span>
      </div>
      <div class="life-calendar-days" data-plan-calendar></div>
      <p class="life-hint" data-english-text="Dot: plan · heart: special date · Beijing dates">
        圆点：计划 · 爱心：特别日子 · 北京日期</p>
      <div class="life-special-days" data-calendar-special></div>
      <div class="room-actions">
        <button type="button" class="text-button" data-plan-today
          data-english-text="Today">今天</button>
        <button type="button" class="text-button" data-plan-scope="month"
          data-english-text="This month">本月计划</button>
        <button type="button" class="text-button" data-plan-scope="all"
          data-english-text="All dates">全部日期</button>
        <button type="button" class="text-button life-plan-jump" data-plan-jump
          aria-controls="life-plan-list" translate="no" hidden></button>
      </div>
    </div>
    <form class="room-form life-plan-form" data-plan-form>
      <h3 data-plan-form-title translate="no"></h3>
      <label><span data-english-text="Title">计划名称</span>
        <input name="title" maxlength="120" required></label>
      <div class="life-form-row">
        <label><span data-english-text="Date">日期</span>
          <input name="date" type="date" min="1000-01-01" max="9999-12-31" required></label>
        <label><span data-english-text="Category">类型</span><select name="kind">
          <option value="date" data-english-text="Date">约会</option>
          <option value="trip" data-english-text="Trip">旅行</option>
          <option value="life" data-english-text="Everyday">生活</option>
          <option value="special" data-english-text="Special day">重要日子</option>
        </select></label>
      </div>
      <label><span data-english-text="Place (optional)">地点（选填）</span>
        <input name="place" maxlength="80"></label>
      <label><span data-english-text="Details (optional)">小计划（选填）</span>
        <textarea name="detail" maxlength="600" rows="3"></textarea></label>
      <div class="room-actions">
        <button type="submit" class="button" data-plan-save translate="no"></button>
        <button type="button" class="text-button" data-plan-cancel hidden
          data-english-text="Cancel editing">取消编辑</button>
      </div>
      <p class="life-hint" data-plan-edit-hint translate="no"></p>
      <p class="life-hint" role="status" data-plan-prefill-hint translate="no"></p>
    </form>
  </div>
  <div class="life-section-head life-list-head">
    <h3 data-plan-list-title translate="no" tabindex="-1"></h3>
    <label class="life-filter"><span data-english-text="Status">状态</span>
      <select data-plan-filter>
        <option value="all" data-english-text="All">全部</option>
        <option value="open" data-english-text="Open">待完成</option>
        <option value="done" data-english-text="Completed">已完成</option>
        <option value="overdue" data-english-text="Past due">待回顾</option>
      </select></label>
  </div>
  <div id="life-plan-list" data-plan-list class="life-plan-list"></div>
  <p class="room-status" role="status" data-plan-status></p>
</section>
<section class="life-mood room-card" aria-labelledby="life-mood-title">
  <header class="life-section-head">
    <div><p class="room-kicker" translate="no">02 · TODAY'S FEELINGS</p>
      <h2 id="life-mood-title" data-english-text="How do we feel today?">今天的心情</h2></div>
    <button type="button" class="text-button" data-mood-sync
      data-english-text="Sync">同步</button>
  </header>
  <p class="room-description"
    data-english-text="Optional, shared with your partner. No streaks, scores or reminders.">
    自愿填写，与伴侣共享。不打卡、不评分、不催促。</p>
  <div class="life-mood-grid">
    <form class="room-form" data-mood-form>
      <fieldset data-mood-fields disabled>
        <legend data-english-text="Choose how you feel">此刻的我</legend>
        <div class="life-mood-options" data-mood-options></div>
        <label><span data-english-text="A little message (optional)">想对你说（选填）</span>
          <textarea name="note" rows="3" maxlength="100"></textarea></label>
        <div class="room-actions">
          <button class="button" type="submit" data-english-text="Share today's mood">
            分享今日心情</button>
          <button class="text-button" type="button" data-mood-clear
            data-english-text="Clear today">清除今天</button>
        </div>
      </fieldset>
      <button type="button" class="text-button" data-mood-reload hidden
        data-english-text="Discard draft and reload">放弃草稿并重新读取</button>
      <p class="life-hint" data-mood-edit-hint translate="no"></p>
    </form>
    <div class="life-mood-history">
      <h3 data-english-text="Our last seven days">最近七天 · 两个人</h3>
      <div data-mood-history class="life-mood-days"></div>
    </div>
  </div>
  <p class="room-status" role="status" data-mood-status></p>
</section>`;
