export const decorCatalog = Object.freeze([
  { id: "flowers", name: "粉色花束", en: "Pink bouquet", memories: 0, wishes: 0 },
  { id: "frame", name: "心动相框", en: "Memory frame", memories: 1, wishes: 0 },
  { id: "cushion", name: "爱心靠枕", en: "Heart cushion", memories: 0, wishes: 1 },
  { id: "garland", name: "星星灯串", en: "Fairy lights", memories: 3, wishes: 0 },
  { id: "musicbox", name: "旋律音乐盒", en: "Music box", memories: 0, wishes: 3 },
  { id: "moon", name: "月亮挂饰", en: "Moon mobile", memories: 5, wishes: 2 }
].map(Object.freeze));

export function knownDecor(ids) {
  return decorCatalog.filter(item => Array.isArray(ids) && ids.includes(item.id))
    .map(item => item.id);
}

export function availableDecor(progress, earned = []) {
  return decorCatalog.filter(item => earned.includes(item.id) ||
    (progress.memories >= item.memories && progress.wishes >= item.wishes)).map(item => item.id);
}

export function decorRequirements(ids) {
  return decorCatalog.filter(item => ids.includes(item.id)).reduce((result, item) => ({
    memories: Math.max(result.memories, item.memories), wishes: Math.max(result.wishes, item.wishes)
  }), { memories: 0, wishes: 0 });
}
