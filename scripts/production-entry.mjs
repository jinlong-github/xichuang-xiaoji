const previewMarker = 'data-dev-preview="true"';

/** Production must not open or remember a simulated account. */
export function productionEntry(html) {
  if (!html.includes(previewMarker) || html.includes('data-static-preview="true"')) {
    throw new Error("Expected an unmodified web build, not a static or production entry.");
  }
  return html.replace(previewMarker, 'data-account-release="true"');
}
