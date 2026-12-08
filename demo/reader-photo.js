// Keep desktop viewing and animated images on the original-only path.
export function readerThumbnail(asset, urls) {
  if (!asset || asset.mime === "image/gif" || asset.blob?.type === "image/gif" ||
      !matchMedia("(max-width: 46rem)").matches) return "";
  if (!asset.thumbnailBlob) return asset.thumbnail || "";
  const url = URL.createObjectURL(asset.thumbnailBlob);
  urls.push(url);
  return url;
}

function needsOriginal(image) {
  if (!image.naturalWidth || !image.naturalHeight) return true;
  const scale = Math.min(image.clientWidth / image.naturalWidth,
    image.clientHeight / image.naturalHeight);
  return scale * (window.devicePixelRatio || 1) > 1;
}

// Decode the original offscreen so a slower upgrade never blanks the preview.
export function loadReaderPhoto(image, thumbnail, original, createImage) {
  if (!thumbnail) {
    image.src = original;
    return () => image.removeAttribute("src");
  }
  let final, closed = false;
  function upgrade() {
    if (final) return;
    final = createImage();
    final.src = original;
    final.decode().then(() => {
      if (!closed) image.replaceWith(final);
    }, () => {/* Keep the decoded preview if the original is unavailable. */});
  }
  function resize() {
    if (image.complete && image.isConnected && needsOriginal(image)) upgrade();
  }
  image.onload = resize;
  image.onerror = () => {
    image.onerror = null;
    image.onload = null;
    window.removeEventListener("resize", resize);
    image.src = original;
  };
  window.addEventListener("resize", resize);
  image.src = thumbnail;
  return () => {
    closed = true;
    window.removeEventListener("resize", resize);
    image.onload = image.onerror = null;
    image.removeAttribute("src");
    final?.removeAttribute("src");
  };
}
