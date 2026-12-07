export const notePageSize = 40;

export function noteCursor(row) {
  return JSON.stringify([Number(row.created_at), row.id]);
}

export function parseNoteCursor(value) {
  if (value === null) return null;
  try {
    if (value.length > 180) throw Error();
    const [created_at, id, extra] = JSON.parse(value);
    if (!Number.isSafeInteger(created_at) || created_at < 0 || extra !== undefined ||
      typeof id !== "string" || !/^(?:draft:)?[\w-]{1,100}$/.test(id)) throw Error();
    return { created_at, id };
  } catch {
    const error = new Error("小记分页位置无效。");
    error.status = 400;
    throw error;
  }
}

export function compareNoteKeys(a, b) {
  return b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
