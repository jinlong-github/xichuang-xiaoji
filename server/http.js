export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function reject(status, message) {
  throw new ApiError(status, message);
}

export function validateDomain(action) {
  try { return action(); }
  catch (error) {
    if ([400, 409].includes(error.status)) reject(error.status, error.message);
    throw error;
  }
}

export function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Vary": "Cookie"
    }
  });
}

export function protectMutation(request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  const origin = new URL(request.url).origin;
  if (request.headers.get("Origin") !== origin) reject(403, "请从本站页面提交修改。");
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") reject(403, "不接受跨站修改。");
}

export async function boundedBody(request, maximum) {
  const claimed = Number(request.headers.get("Content-Length") || 0);
  if (claimed > maximum) reject(413, "提交内容过大。");
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const parts = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximum) {
      await reader.cancel();
      reject(413, "提交内容过大。");
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

export async function bodyJson(request, maximum = 65536) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    reject(415, "请使用 JSON 提交。");
  }
  const bytes = await boundedBody(request, maximum);
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    reject(400, "提交格式有误。");
  }
}

export function revision(value, nullable = false) {
  if (nullable && (value === null || value === undefined)) return null;
  if (typeof value !== "string" || !/^[\w-]{1,100}$/.test(value)) {
    reject(400, "缺少有效版本，请刷新后重试。");
  }
  return value;
}

export function statement(db, sql, ...values) {
  return db.prepare(sql).bind(...values);
}

export function audit(db, actor, action, target) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) VALUES (?,?,?,?,?)";
  return statement(db, sql, crypto.randomUUID(), actor, action, target, Date.now());
}
