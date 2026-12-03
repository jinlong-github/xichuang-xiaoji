export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

export function previewRevision() { return crypto.randomUUID(); }

export function expectPreview(value, record) {
  if ((value ?? null) !== (record?.revision ?? null)) {
    fail(409, "测试记录已变化，请同步后重试。");
  }
}

export function previewText(value, limit, required = true) {
  if (typeof value !== "string" || value.length > limit || (required && !value.trim())) {
    fail(400, "请输入有效内容，注意字数限制。");
  }
  return value.trim();
}

export function previewJson(body) {
  try {
    const value = JSON.parse(body || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch { fail(400, "提交格式有误。"); }
}

export function touch(value, now = Date.now()) {
  return { ...value, revision: previewRevision(), updatedAt: now };
}

export function replacePreview(list, value) {
  return [value, ...list.filter(item => item.id !== value.id)];
}

export function otherSlot(slot) { return slot === "longlong" ? "jingjing" : "longlong"; }
