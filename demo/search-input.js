import { normalizeAlbumQuery } from "./gallery-model.js";

export function committedSearch(search, draw) {
  let value = normalizeAlbumQuery(search.value);
  let composing = false;
  function commit() {
    const next = normalizeAlbumQuery(search.value);
    if (value === next) return;
    value = next;
    draw();
  }
  search.addEventListener("compositionstart", () => { composing = true; });
  search.addEventListener("compositionend", () => {
    composing = false;
    commit();
  });
  search.addEventListener("input", event => {
    if (!composing && !event.isComposing) commit();
  });
  const read = () => value;
  read.reset = () => {
    composing = false;
    value = normalizeAlbumQuery(search.value);
  };
  return read;
}
