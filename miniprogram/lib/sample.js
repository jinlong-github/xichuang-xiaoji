module.exports = [
  { id: "sample-sea", path: "sample-sea.md", date: "2025-06-14", title: "把夏天装进口袋",
    place: "海边", tags: ["旅行", "一起"], body: "海风吹过来的时候，我们都没有说话。",
    fields: { mine: "今天没有赶路，只沿着海边慢慢走。", yours: "下次还想和你一起看日落。" },
    assets: [{ id: "sea", path: "seaside.jpg", local: "/assets/seaside.jpg" }],
    published: false },
  { id: "sample-cafe", path: "sample-cafe.md", date: "2025-05-20", title: "下雨天，刚刚好",
    place: "街角咖啡店", tags: ["日常"], body: "一杯咖啡，一整个下午。",
    fields: { mine: "你点了热拿铁，我还是冰美式。窗外的雨下了很久。", yours: "不赶时间真好。" },
    assets: [{ id: "cafe", path: "cafe.jpg", local: "/assets/cafe.jpg" },
      { id: "cups", path: "cups.jpg", local: "/assets/cups.jpg" }], published: false },
  { id: "sample-lights", path: "sample-lights.md", date: "2025-02-12", title: "灯火里的愿望",
    place: "老街", tags: ["节日"], body: "愿每一年，都有人一起看灯。",
    fields: { mine: "街上人很多，你一直牵着我的手。", yours: "把愿望藏进这一盏灯里。" },
    assets: [{ id: "lights", path: "lanterns.jpg", local: "/assets/lanterns.jpg" }],
    published: false }
];
