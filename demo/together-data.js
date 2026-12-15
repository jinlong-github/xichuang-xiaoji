// Original prompts and activities; no third-party app questions or art copied.
export const questions = [
  ["今天哪个小瞬间，让你想到了我？", "What little moment made you think of me today?"],
  ["如果把我们的一天画成漫画，你最想画哪一格？", "Which moment of our day belongs in a comic?"],
  ["你最喜欢我们一起做的一件普通小事是什么？", "What ordinary thing do you love doing together?"],
  ["如果今晚有一小时只属于我们，你想怎么度过？", "How would you spend an hour just for us?"],
  ["哪一首歌最像我们现在的故事？", "Which song feels like our story right now?"],
  ["说一个最近让我觉得很暖心的细节。", "Share one thoughtful thing you noticed recently."],
  ["下一次见面，你最想和我一起吃什么？", "What would you like to eat together next time?"],
  ["如果有一个共同的小愿望，你想许什么？", "What little wish would you make for us?"],
  ["我们第一次见面的哪个细节，你还记得？", "What detail do you remember from our first meeting?"],
  ["哪张合照最想洗出来，放在我们的桌上？", "Which photo would you frame on our table?"],
  ["今天希望得到一个拥抱，还是一起聊一会儿？", "Would you like a hug or a quiet chat today?"],
  ["以后想和我一起学习哪件新鲜事？", "What new thing would you like to learn together?"],
  ["给我们下个周末取一个甜甜的名字吧。", "Give our next weekend a sweet little title."],
  ["有哪些简单的小事，能让你感受到被爱？", "What simple things help you feel loved?"]
];

export const dateIdeas = [
  ["一起选一首歌，给今天做一张专属歌单封面。", "Choose a song and make a cover for today's playlist."],
  ["各自分享一张今天拍的照片，讲讲照片背后的故事。", "Share one photo from today and tell its story."],
  ["散步时找三种喜欢的颜色，拍下来做拼贴。", "Find three favorite colors on a walk and make a collage."],
  ["买两种没尝过的甜点，一起交换试吃。", "Try two new desserts and swap a bite."],
  ["给未来的我们写两句悄悄话。", "Write two little notes to our future selves."],
  ["挑一张旧合照，聊聊当时发生的趣事。", "Pick an old photo and remember something funny."],
  ["下一局五子棋，赢的人选下次约会地点。", "Play Gomoku; the winner picks the next date spot."],
  ["一起看日落，或者各自拍下同一片晚霞。", "Watch the sunset or share photos of it from afar."],
  ["计划一个不赶时间的周末早餐。", "Plan a slow weekend breakfast together."],
  ["一起画两张小卡片，互相交换。", "Draw two little cards and exchange them."],
  ["选一部电影，准备彼此喜欢的小零食。", "Pick a film and prepare each other's favorite snacks."],
  ["做一次两个人的迷你拍照挑战。", "Try a mini photo challenge for two."],
  ["给彼此推荐一本书、一首歌或一处小店。", "Recommend a book, a song or a little shop to each other."],
  ["留出十分钟，认真听听彼此今天的故事。", "Spend ten minutes really listening to each other's day."]
];

const dayMilliseconds = 86400000;

export function dayNumber(now = Date.now()) {
  return Math.floor((now + 8 * 3600000) / dayMilliseconds);
}

export function dayDate(day) {
  return new Date(day * dayMilliseconds).toISOString().slice(0, 10);
}

export function dailyChoice(pool, day, offset = 0) {
  if (!pool.length) return undefined;
  const index = ((day + offset) % pool.length + pool.length) % pool.length;
  return pool[index];
}

export function ritualView(value, day, revision = value?.revision ?? null) {
  const today = value?.day === day ? value : { day, question: 0, date: 0 };
  return { ...today, revision };
}

export function nextRitual({ day, question, date }, kind) {
  const pool = kind === "question" ? questions : kind === "date" ? dateIdeas : null;
  if (!pool) return null;
  const value = { day, question, date };
  value[kind] = (value[kind] + 1) % pool.length;
  return value;
}
