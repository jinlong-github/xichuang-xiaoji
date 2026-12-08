import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { makeOnlineBoard, drawOnlineBoard, matchCanPlay } from "./online-board.js";
import { gameStatus, chooseJunqi, matchTurn } from "./online-board.js";

import { onlineMarkup } from "./online-markup.js";
import { setupOnlineLobby } from "./online-lobby.js";

function seatLabel(match, kind) {
  if (!match) return ["登录后开始", "Sign in to play"];
  const name = match.seat ? "jingjing" : "longlong";
  if (kind === "gomoku") return [name + (match.seat ? " · 白棋" : " · 黑棋"),
    name + (match.seat ? " · White" : " · Black")];
  const team = match.game?.board.camps[match.seat];
  return team ? [name + (team === "red" ? " · 红方" : " · 蓝方"),
    name + (team === "red" ? " · Red" : " · Blue")] : [name, name];
}

function paintBoard(state) {
  const { cells, match, kind, selected, meta } = state;
  const key = JSON.stringify([match?.revision, match?.seat, selected,
    matchCanPlay(match, kind, meta), document.documentElement.lang]);
  if (state.paintKey === key) return;
  state.paintKey = key;
  drawOnlineBoard(cells, match, kind, selected, meta);
}

function render(state, match, meta) {
  if (state.match?.revision !== match?.revision ||
    !matchCanPlay(match, state.kind, { ...meta, busy: false })) {
    state.selected = null;
  }
  state.match = match;
  state.meta = meta;
  const host = state.host;
  host.querySelector("[data-online-member]").hidden = !meta.member;
  host.querySelector("[data-online-denied]").hidden = meta.member;
  sharedText(host.querySelector("[data-online-seat]"), ...seatLabel(match, state.kind));
  sharedText(host.querySelector("[data-online-status]"), ...gameStatus(match, state.kind));
  sharedText(host.querySelector("[data-online-feedback]"), ...(meta.message ||
    (meta.busy ? ["正在同步…", "Syncing…"] : ["", ""])));
  const start = host.querySelector("[data-online-start]");
  start.disabled = !match?.ready || !meta.editable || meta.busy ||
    Boolean(match.game && !match.game.finished);
  host.querySelector("[data-online-resign]").disabled = !match?.game || match.game.finished ||
    !meta.editable || meta.busy;
  paintBoard(state);
}

function choose(state, index) {
  if (!matchCanPlay(state.match, state.kind, state.meta)) return;
  if (state.kind === "gomoku") {
    if (!state.match.game.board.cells[index]) state.channel.put({ action: "place", index });
    return;
  }
  const next = chooseJunqi(state.match.game.board, state.selected, index);
  state.selected = next.selected;
  if (next.action) state.channel.put(next.action);
  else paintBoard(state);
}

function mountMatch(host) {
  const state = { host, kind: host.dataset.onlineKind, match: null, selected: null };
  state.cells = makeOnlineBoard(host.querySelector(".online-board"), state.kind,
    index => choose(state, index));
  state.channel = mountSharedChannel({ root: host, path: "/api/room/game/" + state.kind,
    field: "match", partnerOnly: true,
    fastWhen: match => match?.ready && (!match.game || (!match.game.finished &&
      matchTurn(match, state.kind) !== match.seat)),
    render: (match, meta) => render(state, match, meta) });
  host.querySelector("[data-online-start]").addEventListener("click", () =>
    state.channel.put({ action: "start" }));
  host.querySelector("[data-online-resign]").addEventListener("click", () => {
    if (window.confirm(document.documentElement.lang === "en" ? "Resign this game?" : "确定认输？")) {
      state.channel.put({ action: "resign" });
    }
  });
  host.querySelector("[data-online-refresh]").addEventListener("click", state.channel.sync);
  return state.channel;
}

export function mountOnlineGames(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = onlineMarkup;
  const panels = [...root.querySelectorAll("[data-online-kind]")];
  const channels = new Map();
  const select = root.querySelector("select");
  setupOnlineLobby(root, select);
  const activate = () => {
    for (const panel of panels) {
      panel.hidden = panel.dataset.onlineKind !== select.value;
      if (panel.hidden) continue;
      if (!channels.has(panel)) channels.set(panel, mountMatch(panel));
      else channels.get(panel).sync();
    }
  };
  select.addEventListener("change", activate);
  activate();
}
