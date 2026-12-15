// Daily deals are derived solely from game name and Beijing date, never from user data.
function randomIndex(seed) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return size => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * size);
  };
}

function shuffle(items, pick) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function near(a, b) {
  const rows = Math.abs(Math.floor(a / 3) - Math.floor(b / 3));
  return rows + Math.abs(a % 3 - b % 3) === 1;
}

const goal = [1, 2, 3, 4, 5, 6, 7, 8, 0];
const windows = goal.map((_, i) => i);

function swap(cells, a, b) {
  [cells[a], cells[b]] = [cells[b], cells[a]];
}

function slideDeal(pick) {
  // Scramble by legal moves without immediate reversals. Odd length excludes the goal.
  const cells = [...goal];
  let gap = 8, last = -1;
  for (let i = 0; i < 21; i++) {
    const moves = windows.filter(index => index !== last && near(index, gap));
    const next = moves[pick(moves.length)];
    swap(cells, next, gap);
    last = gap;
    gap = next;
  }
  return cells;
}

function lightMove(cells, index) {
  return cells.map((on, i) => (i === index || near(i, index)) ? !on : on);
}

function lightDeal(pick) {
  // Each switch is its own inverse and switches commute; track odd presses for hints.
  const solution = shuffle([...windows], pick).slice(0, 4 + pick(4));
  const cells = solution.reduce(lightMove, windows.map(() => true));
  return { cells, solution };
}

export function deal(id, seed) {
  const pick = randomIndex(id + ":" + seed);
  const start = { id, steps: 0, won: false };
  if (id === "lights") return { ...start, ...lightDeal(pick) };
  if (id === "slide") return { ...start, cells: slideDeal(pick) };
  const faces = [0, 1, 2, 3, 4, 5];
  return { ...start, cells: shuffle([...faces, ...faces], pick),
    turn: 0, scores: [0, 0], open: [], found: [] };
}

function reveal(state, index) {
  const { cells, open, found, turn } = state;
  if (found.includes(index)) return state;
  if (open.length !== 1) return { ...state, open: [index] };
  if (open[0] === index) return state;
  const steps = state.steps + 1;
  const pair = [open[0], index];
  if (cells[open[0]] !== cells[index]) {
    return { ...state, open: pair, steps, turn: 1 - turn };
  }
  const scores = [...state.scores];
  scores[turn]++;
  return { ...state, open: [], steps, scores, found: found.concat(pair),
    won: found.length + 2 === cells.length };
}

export function playArcade(state, index) {
  if (state.won || !Number.isInteger(index) || index < 0 || index >= state.cells.length) {
    return state;
  }
  if (state.id === "pairs") return reveal(state, index);
  const steps = state.steps + 1;
  if (state.id === "lights") {
    const cells = lightMove(state.cells, index);
    const solution = state.solution.includes(index)
      ? state.solution.filter(i => i !== index) : [...state.solution, index];
    return { ...state, steps, cells, solution, won: cells.every(Boolean) };
  }
  const gap = state.cells.indexOf(0);
  if (!near(index, gap)) return state;
  const cells = [...state.cells];
  swap(cells, index, gap);
  return { ...state, cells, steps, won: cells.every((value, i) => value === goal[i]) };
}

export function dailyBest(id, date, steps, storage = () => localStorage) {
  const key = "xichuang.arcade.v1." + id;
  try {
    const store = storage();
    let saved;
    try { saved = JSON.parse(store.getItem(key)); } catch { saved = null; }
    const previous = saved?.date === date && Number.isSafeInteger(saved.steps)
      && saved.steps > 0 ? saved.steps : null;
    if (!steps || (previous && previous <= steps)) return previous;
    if (saved?.date > date) return null;
    store.setItem(key, JSON.stringify({ date, steps }));
    return steps;
  } catch {
    return null;
  }
}

// Share only a completed puzzle's round, not the browser's stored best or current date.
export function dailyResult({ id, won, steps }, date, usedHint) {
  if (!won || !date || (id !== "lights" && id !== "slide")) return null;
  const [zh, en] = id === "lights" ? ["小窗点灯", "Window lights"] : ["数字归家", "Slide home"];
  const hint = id === "lights" && usedHint;
  return [zh + " · " + date + "（北京时间） · " + steps + " 步" + (hint ? " · 使用了提示" : ""),
    en + " · " + date + " (Beijing time) · " + steps + " moves" + (hint ? " · Used a hint" : "")];
}
