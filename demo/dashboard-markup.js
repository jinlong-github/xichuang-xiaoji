export const dashboardMarkup = `<section class="dashboard-card dashboard-recent">
  <header class="dashboard-heading">
    <h2 data-english-text="Recent memories">最近回忆</h2>
    <a href="#album" data-english-text="View all">查看全部 ›</a>
  </header>
  <div class="dashboard-photos" data-dashboard-photos></div>
  <p class="dashboard-hint" data-dashboard-hint></p>
</section>
<section class="dashboard-card dashboard-story">
  <header class="dashboard-heading">
    <h2 data-english-text="Our timeline">我们的时光轴</h2>
    <a href="#memory-timeline" data-english-text="Full story">完整时光轴 ›</a>
  </header>
  <div class="dashboard-events" data-dashboard-events></div>
  <a class="dashboard-ending" href="#memory-timeline"
    data-english-text="Our story continues ♡">故事还在继续 ♡</a>
</section>
<section class="dashboard-card dashboard-room">
  <header class="dashboard-heading">
    <h2 data-english-text="Our shared home">我们的共同小屋</h2>
    <a href="#room?tab=decor" data-requires-private data-english-text="Decorate">布置 ›</a>
  </header>
  <figure class="love-world" data-world-mode="day" aria-labelledby="world-caption">
    <div class="world-art" id="world-art" aria-hidden="true"></div>
    <figcaption class="world-caption" id="world-caption">
      <div><span class="world-chapter" translate="no">OUR LITTLE HOME</span>
        <strong data-english-text="Home is wherever you are.">有你的地方，就是家。</strong></div>
      <div class="world-caption-actions">
        <a class="world-decor-link text-button" href="#room?tab=decor" data-requires-private
          data-english-text="Decorate">布置小屋</a>
      <button class="world-light" type="button" aria-pressed="false"
        data-english-label="Night lights" aria-label="夜晚灯光">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round">
          <path d="M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>
          <path d="M17 3v4m-2-2h4"/>
        </svg>
        <span data-english-text="Night lights">夜晚灯光</span>
      </button>
      </div>
    </figcaption>
  </figure>
  <a class="dashboard-pet" href="#room?tab=companions" data-requires-private>
    <img src="assets/pet-photo.webp" alt="糖糖" width="155" height="102" loading="lazy">
    <div class="dashboard-pet-copy">
      <h3 data-english-text="Our pet · Tangtang">我们的宠物 · 糖糖</h3>
      <p><span data-english-text="Growth level">成长阶段</span>
        <strong data-dashboard-pet-level translate="no">—</strong></p>
      <progress max="3" value="0" aria-label="成长进度" data-english-label="Growth progress">
      </progress>
      <span class="dashboard-pet-link" data-english-text="Feed · Pet · Play">
        一起喂养 · 抚摸 · 陪玩 ›</span>
    </div>
  </a>
</section>`;
