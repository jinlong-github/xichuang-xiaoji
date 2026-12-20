// A shorter, non-blocking native version of the beats in demo/entrance.js.
const beats = [
  { at: 0, phase: "portal" }, { at: 1050, phase: "meet" },
  { at: 2070, phase: "film" }, { at: 3290, phase: "title" },
  { at: 4650, phase: "done" }
];
const stillDuration = 850, fullDuration = beats[beats.length - 1].at;
const copy = {
  portal: ["万千心动，都奔向你。", "在所有可能里，我们选择了彼此。"],
  meet: ["两道光，刚好相遇。",
    "从不同的地方出发，在同一刻认出了彼此。"],
  film: ["幸好，是你。", "日子那么长，我想把每一页都写上你。"],
  title: ["西窗小记", "把往后的每一天，写成我们的故事。"]
};
function words(phase) {
  const finale = phase === "title" || phase === "still";
  const [heading, caption] = copy[finale ? "title" : phase];
  return { phase, heading, caption, finale };
}
function frame(elapsed) {
  const next = beats.findIndex(beat => beat.at > elapsed);
  if (next < 0) return { phase: "done", wait: 0 };
  return { phase: beats[Math.max(0, next - 1)].phase, wait: beats[next].at - elapsed };
}
module.exports = { frame, words, stillDuration, fullDuration };
