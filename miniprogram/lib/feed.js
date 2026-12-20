const api = require("./transport");
const notes = require("./notes");
const auth = require("./auth");

function initialize(page) {
  page.generation = (page.generation || 0) + 1;
  page.cursor = null;
  page.seen = new Set();
  page.scope = api.token();
  page.setData({ ...page.renderRows?.([]), rows: [], more: false, error: "",
    permission: {}, locked: false });
}
async function load(page, reset = false) {
  if (reset) initialize(page);
  if (page.data.busy && !reset) return;
  const generation = page.generation;
  if (api.connected && !api.token()) return page.setData({ locked: true, busy: false });
  page.setData({ busy: true, error: "" });
  try {
    const access = api.connected && reset ? await auth.refresh() : auth.current();
    const result = await notes.list(page.cursor, page.data.activeQuery ?? page.data.query);
    if (generation !== page.generation || page.scope !== api.token()) return;
    if (result.nextCursor && page.seen.has(result.nextCursor)) throw Error("分页异常，请刷新。");
    const rows = reset ? [] : page.data.rows;
    const ids = new Set(rows.map(row => row.id));
    page.cursor = result.nextCursor;
    page.seen.add(result.nextCursor);
    const merged = [...rows, ...result.notes.filter(row => !ids.has(row.id)).map(notes.card)];
    page.setData({ ...page.renderRows?.(merged), rows: merged, more: Boolean(page.cursor),
      permission: access?.permissions || {} });
    page.loadedVersion = notes.changed();
  } catch (error) {
    if (generation === page.generation) page.setData({ error: error.message });
  } finally {
    if (generation === page.generation) page.setData({ busy: false });
  }
}
module.exports = { initialize, load };
