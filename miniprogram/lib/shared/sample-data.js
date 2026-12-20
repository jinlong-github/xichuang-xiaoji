// Generated from demo/sample-data.js. Do not edit.
const { memoryHeadings } = require("./participants.js");
const { storyMoment } = require("./story-time.js");
// 示例事件按相遇起点依次模拟；正文与配图不代表真实经历。
const stories = [
  {
    id: "hello", title: "故事开始于一句你好", ...storyMoment("hello"), place: "线上聊天",
    tags: ["相遇", "初识"], photo: "assets/lanterns.jpg",
    photoShowsPlace: false,
    alt: "纸灯小巷的虚构情境配图，初识发生在线上",
    excerpt: "那天晚上，一句你好出现在聊天框里。",
    voices: [
      "第一次给你发消息，想好的开场白删了又写，最后只发出一句你好。",
      "看到那条消息时，我停下手里的事回了你。聊起喜欢的歌，发现我们收藏过同一段旋律。",
      "我们的故事，就从这一次回复慢慢开始。"
    ]
  },
  {
    id: "closer", title: "晚安之前，再聊五分钟", ...storyMoment("closer"), place: "晚间聊天",
    tags: ["相识", "聊天"], photo: "assets/cups.jpg",
    photoShowsPlace: false,
    alt: "木桌上两杯热茶与橘子的虚构情境配图，聊天仍在线上",
    excerpt: "你的口味、你的习惯，都变成了我想知道的小事。",
    voices: [
      "晚上聊到喜欢的甜点，你说草莓味总能让心情变好。我把这件事偷偷记在备忘录里。",
      "从喜欢的电影聊到小时候的糗事，明明已经说了晚安，又忍不住多发了一条消息。",
      "如果见面，就找一家安静的茶室，把没聊完的话慢慢说完。"
    ]
  },
  {
    id: "first-date", title: "把屏幕里的你，带到身边", ...storyMoment("first-date"),
    place: "南街茶室", tags: ["相见", "见面"], photo: "assets/cups.jpg",
    alt: "茶室木桌上摆着两杯热茶与橘子的虚构情境配图",
    excerpt: "第一次坐在你对面，比隔着屏幕聊天还开心。",
    voices: [
      "在茶室门口认出你的那一刻，准备了很久的话一下子都变成了笑。",
      "我们点了两杯热茶，把手机里的话题接着聊下去。原来面对面也可以这样自然。",
      "离开前约好，下次一起去海边看晚霞。"
    ]
  },
  {
    id: "together", title: "晚霞里，刚好牵住你", ...storyMoment("together"), place: "日落海岸",
    tags: ["相爱", "牵手"], photo: "assets/seaside.jpg",
    alt: "虚构成年情侣在海边晚霞中牵着手",
    excerpt: "从今天起，想说的每一个以后，都有你。",
    voices: [
      "我们按约定来到海边。晚霞把天边染成粉色，我鼓起勇气问，以后可不可以一起走。",
      "我说好，然后把手交给你。海风有一点凉，掌心却很暖，回去的路上一直舍不得松开。",
      "一起把平凡的日子，过成值得记住的日子。"
    ]
  },
  {
    id: "rain",
    title: "一把伞的两边",
    ...storyMoment("rain"),
    place: "纸灯巷口",
    tags: ["散步", "小雨", "日常"],
    photo: "assets/lanterns.jpg",
    alt: "雨后的小巷里，纸灯的倒影落在青石板上",
    excerpt: "走到茶室门口一摸，你湿了左肩，我湿了右肩。",
    voices: [
      "出门时你坚持只带一把伞，说两个人挤一挤就好。" +
        "走到巷口，你忽然拉住我，说先别走。我以为你鞋带松了，" +
        "低头才看见积水里有两盏倒过来的纸灯，一晃一晃的。",
      "其实我先看见的是水里那把伞。你总往我这边斜，我又偷偷推回去。" +
        "走到茶室门口一摸，你湿了左肩，我湿了右肩。",
      "下次还带一把伞吧。挑把大一点的。"
    ]
  },
  {
    id: "tea",
    title: "橘子留了一半",
    ...storyMoment("tea"),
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
    ...storyMoment("train"),
    place: "南山小站",
    tags: ["旅行", "慢车", "日常"],
    photo: "assets/platform.jpg",
    alt: "绿皮火车停在有树荫的山间月台",
    excerpt: "列车晚了十分钟，我们多听了十分钟的风。",
    voices: [
      "午后到站，我以为你在看时刻表。凑过去才发现，你在看几片落叶沿着月台打转。",
      "等车的十分钟，我们并肩坐着听风。车来时你还笑着说，下次也不用把行程排得太满。",
      "再搭一次慢车吧。到了站，也不用急着走。"
    ]
  },
  {
    id: "strawberry", title: "草莓留给你，今天也留给你", ...storyMoment("strawberry"),
    place: "街角咖啡馆",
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

const voiceHeadings = [...memoryHeadings, "留给以后的我们"];
const notes = stories.map(story => ({
  ...story,
  body: story.voices.join("\n"),
  photos: [{path: story.photo, alt: story.alt}]
}));

module.exports = {
  voiceHeadings,
  notes
};
