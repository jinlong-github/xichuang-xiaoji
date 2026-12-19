/* global Page */
const api = require("../../lib/api");
const game = require("../../lib/game");
const { busy, confirm } = require("../../lib/ui");

Page({
  data: { kind: "gomoku", mode: "local", connected: api.connected, cells: [],
    selected: -1, status: "", ready: false, hasGame: false, finished: false },
  onLoad() { this.local = {}; },
  onShow() {
    this.render();
    if (this.data.mode === "online") this.sync();
  },
  async change(event) {
    if (this.data.busy) return;
    this.remote = null;
    this.setData({ ...event.currentTarget.dataset, selected: -1, error: "" });
    this.render();
    if (this.data.mode === "online") await this.sync();
  },
  board() {
    return this.data.mode === "local" ? this.local[this.data.kind] : this.remote?.game?.board;
  },
  render() {
    const { kind, mode } = this.data;
    if (mode === "local" && !this.local[kind]) this.local[kind] = game.start(kind);
    const board = this.board();
    const resigned = this.remote?.game?.resigned;
    const status = resigned != null && mode === "online" ?
      "玩家 " + (resigned + 1) + " 已认输" : game.summary(kind, board);
    this.setData({ cells: game.boardView(kind, board), status, hasGame: Boolean(board),
      ready: Boolean(this.remote?.ready),
      finished: mode === "local" ? Boolean(board?.winner || board?.drawn || board?.reason) :
        Boolean(this.remote?.game?.finished),
      seat: this.remote?.seat == null ? "" : "你是玩家 " + (this.remote.seat + 1) });
  },
  path() { return "/room/game/" + this.data.kind; },
  sync() {
    return busy(this, async () => {
      if (!api.token()) {
        this.remote = null;
        this.render();
        throw Error("请先在「我的」登录。");
      }
      this.remote = (await api.request(this.path())).match;
      this.setData({ selected: -1 });
      this.render();
    });
  },
  async send(input) {
    await busy(this, async () => {
      const data = { ...input, revision: this.remote?.revision ?? null };
      const options = { method: "PUT", data };
      this.remote = (await api.request(this.path(), options)).match;
      this.setData({ selected: -1 });
      this.render();
    });
  },
  start() {
    if (this.data.mode === "online") return this.send({ action: "start" });
    this.local[this.data.kind] = game.start(this.data.kind);
    this.setData({ selected: -1, error: "" });
    this.render();
  },
  async resign() {
    if (await confirm("确定认输并结束线上棋局？")) await this.send({ action: "resign" });
  },
  tap(event) {
    if (this.data.busy || this.data.finished || !this.board()) return;
    const { mode, kind, selected } = this.data;
    const index = event.currentTarget.dataset.index;
    const input = game.action(kind, this.board(), selected, index);
    if (!input) return;
    if (input.select !== undefined) return this.setData({ selected: input.select });
    if (mode === "online") return this.send(input);
    const { state, invalid } = game.apply(kind, this.board(), input);
    if (invalid) return this.setData({ error: "这一步不符合规则。" });
    this.local[kind] = state;
    this.setData({ selected: -1, error: "" });
    this.render();
  }
});
