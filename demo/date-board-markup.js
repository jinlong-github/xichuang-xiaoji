export const dateBoardMarkup = `<div class="date-toolbar">
  <p data-english-text="Beijing calendar days · nearest first">北京时间 · 按最近日期排列</p>
  <div class="room-actions" data-requires-private>
    <button type="button" class="text-button" data-date-sync
      data-english-text="Sync">同步</button>
    <button type="button" class="button" data-date-add disabled
      data-english-text="+ Add a date">＋ 添加日子</button>
  </div>
</div>
<form class="room-form date-editor" data-date-form hidden>
  <h2 data-date-form-title translate="no"></h2>
  <div class="date-editor-main">
    <label><span data-english-text="Name">名称</span>
      <input name="name" maxlength="60" required></label>
    <label><span data-english-text="Type">类型</span><select name="kind">
      <option value="birthday" data-english-text="Birthday">生日</option>
      <option value="anniversary" data-english-text="Anniversary">纪念日</option>
      <option value="reunion" data-english-text="Reunion">见面</option>
      <option value="trip" data-english-text="Trip">旅行</option>
      <option value="festival" data-english-text="Special day">节日</option>
      <option value="other" data-english-text="Other">其他</option>
    </select></label>
    <label><span data-english-text="Repeat">重复方式</span><select name="repeat">
      <option value="annual" data-english-text="Every year">每年重复</option>
      <option value="once" data-english-text="One time">仅一次</option>
    </select></label>
  </div>
  <div class="date-editor-main" data-date-annual>
    <label><span data-english-text="Month">月</span>
      <input name="month" type="number" inputmode="numeric" min="1" max="12" required></label>
    <label><span data-english-text="Day">日</span>
      <input name="day" type="number" inputmode="numeric" min="1" max="31" required></label>
    <p class="life-hint" data-english-text="Feb 29 is observed on Feb 28 in common years.">
      闰日生日或纪念日，平年按 2 月 28 日计算。</p>
  </div>
  <label data-date-once hidden><span data-english-text="Date">日期</span>
    <input name="date" type="date" min="1000-01-01" max="9999-12-31" disabled required></label>
  <p class="life-hint" data-english-text="Anniversaries can be edited but not deleted.">
    纪念日可修改，不可删除或更换类型。</p>
  <div class="room-actions">
    <button type="submit" class="button" data-date-save data-english-text="Save">保存</button>
    <button type="button" class="text-button" data-date-cancel
      data-english-text="Cancel">取消</button>
  </div>
  <p class="life-hint" data-date-conflict translate="no"></p>
</form>
<section data-date-review class="date-review room-card"
  aria-labelledby="date-review-heading" hidden>
  <div class="room-item-header">
    <h2 data-review-title id="date-review-heading" tabindex="-1" translate="no"></h2>
    <button type="button" class="text-button" data-review-close
      data-english-text="Close memories">关闭回顾</button>
  </div>
  <span class="date-celebration-hearts" aria-hidden="true">♡ ♥ ♡</span>
  <div data-date-celebration class="date-celebration" hidden></div>
  <p class="life-hint" data-review-count role="status" translate="no"></p>
  <div data-review-list></div>
</section>
<div data-date-upcoming class="date-grid"></div>
<details class="date-history" data-date-history hidden>
  <summary data-english-text="Past dates">已经过去的日子</summary>
  <div data-date-past class="date-grid"></div>
</details>
<p class="room-status" data-date-status role="status" translate="no"></p>`;
