// Every persisted mutation receives a new revision. Sample records are immutable objects.
export function sameMemoryList(before, after) {
  return before.length === after.length && before.every((note, i) => {
    const next = after[i];
    return note === next || (note.id === next.id && Boolean(note.revision) &&
      note.revision === next.revision);
  });
}

export function createMemoryViews(renderers) {
  let entries = [];
  let version = 0;
  const rendered = new Map();
  function show(name) {
    if (!renderers[name] || rendered.get(name) === version) return;
    renderers[name](entries);
    rendered.set(name, version);
  }
  function set(next) {
    if (sameMemoryList(entries, next)) return false;
    entries = next;
    version++;
    return true;
  }
  function clear(next) {
    entries = next;
    version++;
    // Remove old private DOM and object URLs immediately, even from hidden pages.
    for (const name of rendered.keys()) show(name);
  }
  return { show, set, clear };
}
