import { memoryHeadings } from "./participants.js";
// 《一把伞的两边》沿用仓库 examples/first-memory.md 中双方的原文。
const stories = [
  {
    id: "rain",
    title: "一把伞的两边",
    date: "2026-04-18",
    place: "纸灯巷口",
    tags: ["散步", "春雨"],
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
    tags: ["旅行", "慢车"],
    photo: "assets/platform.jpg",
    alt: "绿皮火车停在有树荫的山间月台",
    excerpt: "列车晚了十分钟，我们多听了十分钟的蝉。",
    voices: [
      "到站以后，我以为你在看时刻表。凑过去才发现，你在数树影里晃动的知了。",
      "车来的时候你还想再坐一会儿。后来一听见蝉叫，我就想起那个没有钟的站台。",
      "再搭一次慢车吧。到了站，也不用急着走。"
    ]
  }
];

export const voiceHeadings = [...memoryHeadings, "留给以后的我们"];
export const notes = stories.map(story => ({
  ...story,
  body: story.voices.join("\n"),
  photos: [{path: story.photo, alt: story.alt}]
}));
