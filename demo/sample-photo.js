// The offline edition stores its three original JPEGs in the readable fallback album.
const packedAlbum = document.querySelector("#offline-album");
const objectUrls = new Map();

export function originalPhotoURL(path) {
  if (!packedAlbum) return path;
  if (objectUrls.has(path)) return objectUrls.get(path);
  const picture = Array.from(packedAlbum.querySelectorAll("img[data-file]"))
    .find(image => image.dataset.file === path);
  if (!picture) throw new Error("离线文件中缺少示例照片：" + path);
  const payload = picture.src.slice(picture.src.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
  objectUrls.set(path, url);
  return url;
}

export function setSamplePhoto(image, original, sizes) {
  if (!packedAlbum) {
    const base = original.slice(0, -".jpg".length);
    image.sizes = sizes;
    image.srcset = [
      base + "-480.jpg 480w", base + "-900.jpg 900w", original + " 1400w"
    ].join(", ");
  }
  image.src = originalPhotoURL(original);
}
