// Generated from demo/gomoku.js. Do not edit.
const gomokuSize = 15;
const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

function createGomoku() {
  return { cells: Array(gomokuSize * gomokuSize).fill(0), turn: 1, moves: [],
    winner: 0, drawn: false, line: [] };
}

function ray(cells, index, rowStep, columnStep) {
  const result = [];
  const player = cells[index];
  let row = Math.floor(index / gomokuSize) + rowStep;
  let column = index % gomokuSize + columnStep;
  while (row >= 0 && row < gomokuSize && column >= 0 && column < gomokuSize) {
    const next = row * gomokuSize + column;
    if (cells[next] !== player) break;
    result.push(next);
    row += rowStep;
    column += columnStep;
  }
  return result;
}

function winningLine(cells, index) {
  for (const [row, column] of directions) {
    const before = ray(cells, index, -row, -column).reverse();
    const after = ray(cells, index, row, column);
    const line = [...before, index, ...after];
    if (line.length >= 5) return line;
  }
  return [];
}

function placeGomoku(state, index) {
  const valid = Number.isInteger(index) && index >= 0 && index < state.cells.length;
  if (!valid || state.winner || state.drawn || state.cells[index]) return state;
  const cells = [...state.cells];
  cells[index] = state.turn;
  const moves = [...state.moves, { index, player: state.turn }];
  const line = winningLine(cells, index);
  const winner = line.length ? state.turn : 0;
  return { cells, moves, line, winner, turn: 3 - state.turn,
    drawn: !winner && moves.length === cells.length };
}

function undoGomoku(state) {
  const last = state.moves.at(-1);
  if (!last) return state;
  const cells = [...state.cells];
  cells[last.index] = 0;
  return { cells, moves: state.moves.slice(0, -1), turn: last.player,
    winner: 0, drawn: false, line: [] };
}

module.exports = {
  gomokuSize,
  createGomoku,
  placeGomoku,
  undoGomoku
};
