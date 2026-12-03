import { junqiKinds } from "./junqi.js";

export function junqiText(tag, zh, en, style) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (zh !== undefined) {
    node.dataset.englishText = en || zh;
    node.textContent = zh;
  }
  return node;
}

export function junqiLabel(node, zh, en) {
  node.dataset.englishLabel = en;
  node.setAttribute("aria-label", zh);
}

export function junqiPlayer(state, player) {
  const team = state.camps[player];
  const zh = player ? "后手" : "先手";
  const en = player ? "Player 2" : "Player 1";
  return team ? [zh + " · " + (team === "red" ? "红方" : "蓝方"),
    en + " · " + (team === "red" ? "Red" : "Blue")] : [zh, en];
}

export function junqiStatus(state) {
  if (state.reason === "draw") return ["和棋 · 连续 80 步未翻棋或吃子", "Draw · 80 quiet moves"];
  if (state.reason) {
    const player = junqiPlayer(state, state.winner);
    return [player[0] + "获胜 · " + (state.reason === "flag" ? "夺得军旗" : "对方无棋可走"),
      player[1] + " wins · " +
        (state.reason === "flag" ? "flag captured" : "opponent cannot move")];
  }
  const player = junqiPlayer(state, state.turn);
  return ["轮到" + player[0], player[1] + " to play"];
}

function pieceName(piece, english = false) {
  const definition = junqiKinds[piece.kind];
  return english ? (piece.team === "red" ? "Red " : "Blue ") + definition.english :
    (piece.team === "red" ? "红方" : "蓝方") + definition.name;
}

export function junqiCellLabel(piece, index, selected, target) {
  const position = ["第 " + (Math.floor(index / 5) + 1) + " 行第 " + (index % 5 + 1) + " 列，",
    "Row " + (Math.floor(index / 5) + 1) + ", column " + (index % 5 + 1) + ", "];
  if (!piece) return [position[0] + "空位" + (target ? "，可以移动到这里" : ""),
    position[1] + "empty" + (target ? ", legal destination" : "")];
  if (!piece.faceUp) return [position[0] + "未翻棋子", position[1] + "face-down piece"];
  return [position[0] + pieceName(piece) + (selected ? "，已选中" : target ? "，可攻击" : ""),
    position[1] + pieceName(piece, true) +
      (selected ? ", selected" : target ? ", can attack" : "")];
}

export function junqiHistory(event) {
  if (!event) return ["先翻开一枚棋子，揭晓彼此的阵营。", "Flip any piece to discover your camps."];
  const zh = pieceName(event.piece);
  const en = pieceName(event.piece, true);
  if (event.type === "flip") return ["翻开了" + zh, "Revealed " + en];
  if (event.result === "move") return [zh + "移动一步", en + " moved one step"];
  if (event.result === "both") return [zh + "与" + pieceName(event.defender) + "同归于尽",
    en + " and " + pieceName(event.defender, true) + " removed each other"];
  if (event.result === "defender") return [zh + "进攻失败", en + " lost the attack"];
  return [zh + "吃掉" + pieceName(event.defender),
    en + " captured " + pieceName(event.defender, true)];
}

export function junqiRules() {
  const details = junqiText("details", undefined, undefined, "junqi-rules");
  details.append(junqiText("summary", "玩法与棋子大小", "Rules and piece ranks"));
  const rules = [
    ["双人同屏，双方轮流行动。首枚翻开的棋子（包括军旗、地雷）的颜色归先手。",
      "Two players share this screen. The first flipped piece gives Player 1 its color."],
    ["每回合翻开一枚暗棋，或移动一枚己方明棋。只能横竖走一格，不能攻击暗棋。",
      "Flip one hidden piece or move your revealed piece one square horizontally or vertically."],
    ["数字越大棋力越强，同级相遇同归于尽；炸弹与任何敌棋都同归于尽。",
      "Higher ranks win; equal ranks remove each other. Bombs remove both pieces in any attack."],
    ["军旗、地雷不能移动。工兵可以排雷，其他普通棋子碰到地雷会被消灭。",
      "Flags and mines cannot move. Engineers defuse mines; other ranked pieces lose to mines."],
    ["夺得军旗或让对方无合法行动即获胜。连续 80 步未翻棋或吃子，判为和棋。",
      "Capture the flag or leave the opponent without an action to win. 80 quiet moves is a draw."],
    ["这是休闲翻棋规则，不设铁路与行营，也不设司令阵亡亮旗；翻棋不可悔棋。",
      "Casual rules: no railways, camps or flag reveal after commander loss. No undo."]
  ];
  const list = junqiText("ol");
  for (const [zh, en] of rules) list.append(junqiText("li", zh, en));
  details.append(list, junqiText("p", "司令 9 ＞ 军长 8 ＞ 师长 7 ＞ 旅长 6 ＞ 团长 5",
    "Commander 9 > General 8 > Division 7 > Brigade 6 > Regiment 5", "junqi-rank-line"));
  details.append(junqiText("p", "营长 4 ＞ 连长 3 ＞ 排长 2 ＞ 工兵 1",
    "Battalion 4 > Company 3 > Platoon 2 > Engineer 1", "junqi-rank-line"));
  return details;
}
