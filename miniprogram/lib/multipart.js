/* global wx */
const maxPayload = 7 * 1024 * 1024;

function utf8(text) {
  const uri = encodeURIComponent(text);
  const bytes = new Uint8Array(uri.length);
  let offset = 0;
  for (let i = 0; i < uri.length; i++) {
    if (uri[i] === "%") {
      bytes[offset++] = parseInt(uri.slice(i + 1, i + 3), 16);
      i += 2;
    } else bytes[offset++] = uri.charCodeAt(i);
  }
  return bytes.subarray(0, offset);
}

function multipart(note, files, boundary) {
  const parts = [utf8("--" + boundary + '\r\nContent-Disposition: form-data; name="note"' +
    "\r\n\r\n" + JSON.stringify(note) + "\r\n")];
  for (const file of files) {
    const { field, extension, type, buffer } = file;
    const disposition = 'Content-Disposition: form-data; name="' + field +
      '"; filename="photo.' + extension + '"';
    parts.push(utf8("--" + boundary + "\r\n" + disposition +
      "\r\nContent-Type: " + type + "\r\n\r\n"),
    new Uint8Array(buffer), utf8("\r\n"));
  }
  parts.push(utf8("--" + boundary + "--\r\n"));
  const length = parts.reduce((size, part) => size + part.length, 0);
  if (length > maxPayload) throw Error("单次提交最多 7 MiB，请减少新照片或压缩后重试。");
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return { data: bytes.buffer, type: "multipart/form-data; boundary=" + boundary };
}

function readFile(filePath) {
  return new Promise((resolve, reject) => wx.getFileSystemManager().readFile({
    filePath, success: result => resolve(result.data),
    fail: () => reject(new Error("照片临时文件已失效，请重新选择。"))
  }));
}

module.exports = { maxPayload, multipart, readFile };
