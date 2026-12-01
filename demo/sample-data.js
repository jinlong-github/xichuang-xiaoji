import { memoryHeadings, encounterAt } from "./participants.js";
// 《一把伞的两边》沿用仓库 examples/first-memory.md 中双方的原文。
const stories = [
  {
    id: "rain",
    title: "一把伞的两边",
    date: "2026-04-18",
    place: "纸灯巷口",
    tags: ["散步", "春雨", "日常"],
    photo: "assets/lanterns.jpg",
    alt: "雨后的小巷里，纸灯的倒影落在青石板上",
    excerpt: "到家一摸，你湿了左肩，我湿了右肩。",
    voices: [
      "出门时你坚持只带一把伞，说两个人挤一挤就好。" +
        "走到巷口，你忽然拉住我，说先别走。我以为你鞋带松了，" +
        "低头才看见积水里有两盏倒过来的纸灯，一晃一晃的。",
      "其实我先看见的是水里那把伞。你总往我这边斜，我又偷偷推回去。" +
        "到家一摸，你湿了左肩，我湿了右肩。",
      "下次还带一把伞吧。挑把大一点的。"
    ]
  },
  {
    id: "tea",
    title: "橘子留了一半",
    date: "2026-04-18",
    place: "南街茶室",
    tags: ["聊天", "日常"],
    photo: "assets/cups.jpg",
    alt: "靠窗的旧木桌上放着两杯茶和一个剥开的橘子",
    excerpt: "你把甜的那一瓣，悄悄放在我的杯子旁边。",
    voices: [
      "我们推开茶室的门，伞靠在门外还在滴水。你把橘子掰成两半，递过来大的那半。",
      "我还记得那两只杯子都缺了一点釉。你讲了好久的故事，橘子只来得及吃一瓣。",
      "下次还坐靠窗的这张桌子。"
    ]
  },
  {
    id: "train",
    title: "慢车停靠的午后",
    date: "2026-06-07",
    place: "南山小站",
    tags: ["旅行", "慢车", "日常"],
    photo: "assets/platform.jpg",
    alt: "绿皮火车停在有树荫的山间月台",
    excerpt: "列车晚了十分钟，我们多听了十分钟的蝉。",
    voices: [
      "到站以后，我以为你在看时刻表。凑过去才发现，你在数树影里晃动的知了。",
      "车来的时候你还想再坐一会儿。后来一听见蝉叫，我就想起那个没有钟的站台。",
      "再搭一次慢车吧。到了站，也不用急着走。"
    ]
  },
  {
    id: "hello", title: "故事开始于一句你好", date: encounterAt.slice(0, 10),
    time: encounterAt.slice(11, 16), place: "春日河畔",
    tags: ["相遇", "初见"], photo: "assets/spring.jpg",
    alt: "虚构情侣在开满樱花的河畔牵手散步",
    excerpt: "那天的风很轻，刚好把你带到我身边。",
    voices: [
      "还记得第一次和你打招呼，想好的开场白忽然忘了一半，只剩下一句你好。",
      "其实我也有一点紧张。后来聊起喜欢的歌，才发现我们收藏过同一段旋律。",
      "幸好，那天我们都没有匆匆走开。"
    ]
  },
  {
    id: "closer", title: "晚安之前，再聊五分钟", date: "2026-03-12", place: "街角咖啡馆",
    tags: ["相识", "聊天"], photo: "assets/cafe.jpg",
    alt: "虚构咖啡馆的草莓饮品、蛋糕和相握的双手",
    excerpt: "你的口味、你的习惯，都变成了我想知道的小事。",
    voices: [
      "你说草莓味的甜点总能让心情变好。我把这件事偷偷记在备忘录里。",
      "从喜欢的电影聊到小时候的糗事，明明已经说了晚安，又舍不得结束。",
      "以后的五分钟，也都留给你。"
    ]
  },
  {
    id: "first-date", title: "把屏幕里的你，带到身边", date: "2026-03-28", place: "日落海岸",
    tags: ["相见", "约会"], photo: "assets/seaside.jpg",
    alt: "虚构情侣在粉色日落下的海边牵手",
    excerpt: "见面那天，比想象里还要开心一点。",
    voices: [
      "隔着人群认出你的那一刻，准备了很久的话一下子都变成了笑。",
      "我们沿着海边慢慢走，潮水的声音把聊天的空隙也填得很温柔。",
      "下次见面，想再走远一点。"
    ]
  },
  {
    id: "together", title: "花开时，刚好牵住你", date: "2026-04-02", place: "樱花河畔",
    tags: ["相爱", "牵手"], photo: "assets/spring.jpg",
    alt: "虚构成年情侣在春日樱花下牵着手",
    excerpt: "从今天起，想说的每一个以后，都有你。",
    voices: [
      "风吹落了几片花瓣，你伸手替我拿掉肩上的一片。我也顺势牵住了你的手。",
      "你问要不要一起慢慢走下去。我说好，心里已经开始期待明天。",
      "一起把平凡的日子，过成值得记住的日子。"
    ]
  },
  {
    id: "strawberry", title: "草莓留给你，今天也留给你", date: "2026-05-20", place: "街角咖啡馆",
    tags: ["日常", "甜点"], photo: "assets/cafe.jpg",
    alt: "粉色草莓饮品与一块两人分享的蛋糕",
    excerpt: "没有特别的安排，坐在你对面就很开心。",
    voices: [
      "下班后绕了一点路，买到你喜欢的草莓蛋糕。今天好像也没那么累了。",
      "你把最大的一颗草莓留给我。我想了想，把第一口蛋糕递给了你。",
      "下一次，试试窗边那张小桌子。"
    ]
  }
];

export const voiceHeadings = [...memoryHeadings, "留给以后的我们"];
export const notes = stories.map(story => ({
  ...story,
  body: story.voices.join("\n"),
  photos: [{path: story.photo, alt: story.alt}]
}));
