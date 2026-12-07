import { localPhotoBlob } from "./note-files.js";
import { orderedAssets } from "./gallery-model.js";

export const photoLimit = 8;
const maxFile = 8 * 1024 * 1024;
const uploadBudget = 18 * 1024 * 1024;

function nextPath(used, ext) {
  let index = 1;
  let path = "photos/original." + ext;
  while (used.has(path)) path = "photos/original-" + (++index) + "." + ext;
  used.add(path);
  return path;
}

export function composePhotos(previous, removed, files) {
  const old = previous || [];
  const assets = old.filter(asset => !removed.has(asset.path));
  if (assets.length + files.length > photoLimit) throw Error("每篇最多 8 张照片。");
  const used = new Set(old.map(asset => asset.path));
  let bytes = 0;
  for (const file of files) {
    const blob = localPhotoBlob(file);
    if (!blob) throw Error("请选择支持的照片格式");
    if (!blob.size || blob.size > maxFile) throw Error("每张照片须大于 0 且不超过 8 MiB。");
    bytes += blob.size;
    if (bytes > uploadBudget) throw Error("本次新照片总量不能超过 18 MiB。");
    const ext = file.name.split(".").pop().toLowerCase();
    assets.push({ path: nextPath(used, ext), blob });
  }
  return assets;
}

export function readPhotos(form, previous, input) {
  const field = form.elements.photo;
  const files = Array.from(field?.files || []);
  const single = input.get("photo");
  if (!files.length && single?.name) files.push(single);
  const controls = form.querySelectorAll("[data-keep-photo]");
  const removed = new Set([...controls].filter(control => !control.checked).map(c => c.value));
  return composePhotos(orderedAssets(previous || {}), removed, files);
}

export function showRetainedPhotos(form, note) {
  const host = form.querySelector("[data-photo-retain]");
  if (!host) return;
  const assets = orderedAssets(note || {});
  host.replaceChildren();
  host.hidden = !assets.length;
  for (const asset of assets) {
    const label = document.createElement("label");
    const control = document.createElement("input");
    control.type = "checkbox";
    control.checked = true;
    control.value = asset.path;
    control.dataset.keepPhoto = "";
    const name = document.createElement("span");
    name.setAttribute("translate", "no");
    name.textContent = asset.path;
    label.append(control, name);
    host.append(label);
  }
}
