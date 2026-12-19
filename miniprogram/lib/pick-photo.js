/* global wx */
const { remove } = require("./media");

async function privacy() {
  if (!wx.requirePrivacyAuthorize) throw Error("请升级微信后再选择照片。");
  await new Promise((resolve, reject) => wx.requirePrivacyAuthorize({
    success: resolve, fail: () => reject(Error("需要同意隐私保护指引后才能选择照片。"))
  }));
}
function choose(count) {
  return new Promise((resolve, reject) => wx.chooseMedia({
    count, mediaType: ["image"], sizeType: ["compressed"], sourceType: ["album", "camera"],
    success: result => resolve(result.tempFiles),
    fail: error => /cancel/.test(error.errMsg) ? resolve([]) : reject(Error("无法选择照片。"))
  }));
}
function info(src) {
  return new Promise((resolve, reject) => wx.getImageInfo({
    src, success: resolve, fail: () => reject(Error("无法读取照片信息。"))
  }));
}
function persist(tempFilePath) {
  return new Promise((resolve, reject) => wx.saveFile({
    tempFilePath, success: result => resolve(result.savedFilePath),
    fail: () => reject(Error("本机存储不足，无法保留照片草稿。请清理后重试。"))
  }));
}
async function pick(count, notePath) {
  await privacy();
  const selected = await choose(count);
  const result = [];
  try {
    for (const file of selected) {
      if (!file.size || file.size > 8 * 1024 * 1024) throw Error("每张照片须不超过 8 MiB。");
      const meta = await info(file.tempFilePath);
      const ext = { jpeg: "jpg", jpg: "jpg", png: "png", gif: "gif",
        webp: "webp", avif: "avif" }[meta.type];
      if (!ext) throw Error("照片格式不支持，请转成 JPEG 或 PNG。");
      const name = "photo-" + Date.now() + "-" + Math.random().toString(36).slice(2) + "." + ext;
      const path = notePath.split("/").slice(0, -1).concat(name).join("/");
      result.push({ key: name, path, size: file.size, local: await persist(file.tempFilePath),
        width: meta.width, height: meta.height });
    }
    return result;
  } catch (error) {
    for (const photo of result) remove(photo.local);
    throw error;
  }
}
module.exports = { pick };
