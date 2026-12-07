import { reject } from "./http.js";
import { memberSlots, requireIdentity, session } from "./identity.js";
import { permissionGuard, requirePermissions } from "./grants.js";

export function requireRoom(access, letters = false) {
  requireIdentity(access);
  if (!access.canReadPrivate || (letters && !memberSlots.includes(access.user.slot))) {
    reject(403, "当前账户不能访问此双人空间内容。");
  }
}

export function textValue(value, maximum, required = true) {
  if (typeof value !== "string" || value.length > maximum || (required && !value.trim())) {
    reject(400, "请填写有效内容，且不要超过字数限制。");
  }
  return value.trim();
}

export function writeGuard(access, permission, extra = "", values = []) {
  return { sql: permissionGuard([permission]) + extra, values: [access.user.id, ...values] };
}

export async function conflict(request, env, permission, letters = false) {
  const access = await session(request, env);
  requireRoom(access, letters);
  requirePermissions(access, [permission]);
  reject(409, "内容已变化或达到数量上限，请刷新后重试。");
}

