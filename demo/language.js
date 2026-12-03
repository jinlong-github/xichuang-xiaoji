import { site } from "./en-site.js";
import { account } from "./en-account.js";
import { desk } from "./en-desk.js";
import { errors } from "./en-errors.js";
import { samples } from "./en-samples.js";

const phrases = new Map(Object.entries({ ...site, ...account, ...desk, ...errors, ...samples,
  "浏览方式": "View", "时光轴": "Timeline", "照片卡片": "Photo cards",
  "时光卡片": "Memory cards", "一起玩": "Play together", "显示": "Display",
  "主题与语言": "Theme and language", "自动保存到此浏览器": "Saved in this browser",
  "让时光集更像你喜欢的样子。": "Make this little space feel like you.",
  "装扮": "Style", "蜜桃粉": "Peach",
  "万千心动，都奔向你。": "Every heartbeat leads to you.",
  "在所有可能里，我们选择了彼此。": "Of all the possibilities, we chose each other.",
  "先牵住你。": "First, your hand in mine.",
  "再让整个世界，慢慢亮起。": "Then, let the whole world light up.",
  "幸好，是你。": "So glad it is you.",
  "人海很大，我的世界刚好有你。": "A world of people. My world has you.",
  "轻点进入，让故事继续。": "Tap to enter. Our story awaits.",
  "跳过本轮": "Skip this cycle", "进入我们的故事": "Enter our story",
  "重播心动开场": "Replay our entrance",
  "两个人的日常收藏夹": "A little collection of us",
  "把日子，": "Little days,", "过成": "our ", "我们的故事。": "favorite story.",
  "一起吃饭、散步、发呆，": "Shared meals, slow walks, doing nothing.",
  "也一起把平凡的小事，记很久。": "Little moments we want to remember for a long time.",
  "故事开始于": "Our story began", "慢慢来，一起走。": "Slow days, together.",
  "胜负随意，开心要紧。": "Good company. A little friendly rivalry.",
  "从心动，到日常": "From butterflies to everyday life",
  "每一件小事，都值得记得": "Little things worth remembering",
  "喜欢的瞬间，慢慢收藏": "Our favorite moments, collected",
  "因为是你，日子有了意义": "Dates made special by you",
  "属于两个人的中场休息": "A little break, just for two",
  "今天，和你玩一会儿。": "A little playtime, together.",
  "下一盘棋，猜一张照片。胜负随意，陪伴刚好。":
    "A board game, a photo, a little friendly rivalry. Good company comes first.",
  "把这一局，也放进回忆里": "Another little memory in the making",
  "下一盘棋，猜一段回忆，和你慢慢消磨好时光。":
    "Play a board game, revisit a photo, and spend a little time together.",
  "玫瑰粉": "Rose", "海盐蓝": "Ocean", "鼠尾草绿": "Sage",
  "薰衣草紫": "Lavender", "主题": "Theme", "语言": "Language", "显示设置": "Display settings",
  "我们的时光轴": "Our timeline", "查看时光轴": "View timeline", "按事件时间排列": "Event order",
  "从早到晚": "Oldest first", "从晚到早": "Newest first", "时刻（选填，北京时间）": "Time (optional, Beijing)",
  "相遇纪念日": "Anniversary of our first meeting", "留给以后的我们": "For our future selves",
  "模拟故事": "Sample story", "虚构配图": "Sample photo", "公开记录": "Public entry",
  "私密记录": "Private entry", "散步": "Walk", "小雨": "Rain", "聊天": "Chat",
  "旅行": "Travel", "慢车": "Slow train", "甜点": "Dessert", "初识": "First hello",
  "见面": "Meeting", "牵手": "Holding hands", "账户": "Account", "只读": "Read-only", "尾声": "Afterword",
  "已有未保存的小记，请先完成它。": "Please finish your unsaved entry first.",
  "等你记录": "No memories yet", "离线版": "Offline edition"
}));

function lookup(value) {
  return phrases.get(value) ?? value;
}

const formats = [
  [/^找到 (\d+) 段回忆$/, n => n + (n === "1" ? " match" : " matches")],
  [/^(\d+) 段回忆$/, n => n + (n === "1" ? " memory" : " memories")],
  [/^共 (\d+) 篇$/, n => n + (n === "1" ? " entry" : " entries")],
  [/^选择第 (\d+) 张照片$/, n => "Choose photo " + n],
  [/^写下属于我们的(.+)$/, stage => "Write about " + lookup(stage).toLowerCase()],
  [/^(longlong|jingjing) 的回忆$/, who => who + "'s memory"],
  [/^当前身份：(.+)$/, who => "Signed in as " + lookup(who)],
  [/^查看(.+)的照片$/, place => "View photo: " + lookup(place)],
  [/^(.+)的照片$/, place => "Photo: " + lookup(place)],
  [/^《(.+)》的配图$/, title => "Photo for “" + title + "”"],
  [/^(.+)的配图$/, title => "Photo for “" + lookup(title) + "”"],
  [/^你猜的是“(.+)”，这次差了一点。$/, guess => "You guessed “" + guess + "”. Almost!"],
  [/^(\d+) 年 (\d+) 月 (\d+) 日$/, (y, m, d) => [y,m,d].join("/")],
  [/^为 (.+) 生成新邀请？原有未使用邀请将失效。$/, who => "Replace the invitation for " + who + "?"],
  [/^撤销 (.+) 的账户授权？重新加入需要新的邀请。$/, who => "Revoke access for " + who +
    "? A new invitation will be required."],
  [/^从时光集中删除《(.+)》及其配图？$/, title => "Delete “" + title + "” and its photos?"],
  [/^将 (\d+) 篇旧版记录存入时光集，默认为私密？$/, n => "Import " + n + " old entries as private?"],
  [/^当前没有「(.+)」权限，请联系管理员。$/, p => "Ask the administrator for permission: " + lookup(p)],
  [/^当前缺少“(.+)”权限。$/, p => "Missing permission: " + lookup(p)],
  [/^“(.+)”权限已关闭。表单已保留，可下载当前 Markdown。$/, p => lookup(p) +
    " is disabled. Your draft is here and can be downloaded as Markdown."],
  [/^已生成 (\d+) 篇小记的 ZIP 备份。$/, n => "Created a ZIP backup of " + n + " entries."],
  [/^已预览 (\d+) 篇。选中后可存入时光集。$/, n => "Previewing " + n + " entries. Select one to import."],
  [/^已迁移 (.+) 篇。$/, n => "Migrated " + n + " entries."],
  [/^已迁移 (\d+) 篇私密记录，原本机记录仍保留。$/, n => "Migrated " + n +
    " private entries. Local originals are still here."],
  [/^已迁移 (\d+) 篇，其余未完成。$/, n => "Migrated " + n + " entries. The rest are pending."],
  [/^(管理员|longlong|jingjing) (.+)$/, (who, p) => lookup(who) + " " + lookup(p)],
  [/^♡ (.+)$/, place => "♡ " + lookup(place)]
];

export function english(value) {
  if (phrases.has(value)) return lookup(value);
  if (value.startsWith("未加载配图 · ")) return "Photo unavailable: " + value.slice("未加载配图 · ".length);
  const singleLine = "须为单行文字";
  if (value.endsWith(singleLine)) return lookup(value.slice(0, -singleLine.length)) +
    " must fit on one line.";
  if (value.includes(" · ")) return value.split(" · ").map(english).join(" · ");
  for (const [pattern, format] of formats) {
    const match = pattern.exec(value);
    if (match) return format(...match.slice(1));
  }
  const sentences = value.match(/[^。]+。\s*|[^。]+$/g);
  if (sentences?.length > 1) {
    const translated = sentences.map(sentence => english(sentence.trim()));
    if (translated.some((text, i) => text !== sentences[i].trim())) return translated.join(" ");
  }
  return value;
}

export function uiMessage(text) {
  return globalThis.document?.documentElement?.lang === "en" ? english(text) : text;
}

export function original(node) {
  node.setAttribute("translate", "no");
  return node;
}
