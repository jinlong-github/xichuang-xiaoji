export const thumbnailSide = 640;
export const thumbnailLimit = 200000;

function ascii(bytes, offset, value) {
  return [...value].every((character, i) => bytes[offset + i] === character.charCodeAt(0));
}

function little(bytes, offset, length) {
  let result = 0;
  for (let i = 0; i < length; i++) result += bytes[offset + i] * 256 ** i;
  return result;
}

// Read the dimensions of a bounded still WebP, not client-supplied metadata.
export function webpDimensions(bytes) {
  if (bytes.length < 25 || !ascii(bytes, 0, "RIFF") || !ascii(bytes, 8, "WEBP") ||
    little(bytes, 4, 4) !== bytes.length - 8) return null;
  const length = little(bytes, 16, 4);
  if (20 + length > bytes.length) return null;
  if (ascii(bytes, 12, "VP8X") && length === 10 && !(bytes[20] & 2)) {
    return { width: 1 + little(bytes, 24, 3), height: 1 + little(bytes, 27, 3) };
  }
  if (ascii(bytes, 12, "VP8L") && length >= 5 && bytes[20] === 47) {
    const bits = little(bytes, 21, 4);
    return { width: 1 + (bits & 16383), height: 1 + ((bits >>> 14) & 16383) };
  }
  if (ascii(bytes, 12, "VP8 ") && length >= 10 && !(bytes[20] & 1) &&
    bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42) {
    return { width: little(bytes, 26, 2) & 16383, height: little(bytes, 28, 2) & 16383 };
  }
  return null;
}

export function validThumbnail(bytes) {
  const size = webpDimensions(bytes);
  return Boolean(size && bytes.length <= thumbnailLimit &&
    size.width > 0 && size.height > 0 && Math.max(size.width, size.height) <= thumbnailSide);
}

export function previewPhotoURL(asset, urls) {
  const blob = asset.thumbnailBlob || (!asset.thumbnail && asset.blob);
  if (blob) {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    return url;
  }
  return asset.thumbnail || asset.url;
}
