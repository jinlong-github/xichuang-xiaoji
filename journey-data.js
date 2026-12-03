export const journeyStages = [
  { id: "encounter", label: "相遇" },
  { id: "know", label: "相识" },
  { id: "meet", label: "相见" },
  { id: "love", label: "相爱" },
  { id: "daily", label: "日常" }
];

export function stageOf(note) {
  const tag = note?.tags?.find(value => journeyStages.some(stage => stage.label === value));
  return journeyStages.find(stage => stage.label === tag) || journeyStages[4];
}

export function withoutStageTags(tags = []) {
  return tags.filter(tag => !journeyStages.some(stage => stage.label === tag));
}

export function tagsForStage(tags, id) {
  const stage = journeyStages.find(stage => stage.id === id);
  if (!stage) throw new Error("请选择有效的恋爱阶段");
  return [...withoutStageTags(tags), stage.label];
}
