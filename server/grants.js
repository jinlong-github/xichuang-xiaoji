import { allPermissionMask, permissionCatalog, permissionsFromMask } from "../demo/permissions.js";
import { reject } from "./http.js";

export function userPermissionMask(row) {
  if (!row?.enabled) return 0;
  if (row.slot === "admin") return allPermissionMask;
  return ["longlong", "jingjing"].includes(row.slot) ? row.mask ?? allPermissionMask : 0;
}

export function configuredPermissions(slot, row) {
  return permissionsFromMask(slot === "admin" ? allPermissionMask : row?.mask ?? allPermissionMask);
}

export function requiredMask(keys) {
  return keys.reduce((mask, key) => {
    const item = permissionCatalog.find(permission => permission.key === key);
    if (!item) throw new Error("Unknown permission");
    return mask | item.bit;
  }, 0);
}

export function requirePermissions(access, keys) {
  if (!access.authenticated) reject(401, "请先登录。");
  for (const key of keys) {
    const item = permissionCatalog.find(permission => permission.key === key);
    if (!item || access.permissions?.[key] !== true) {
      reject(403, "当前没有「" + (item?.label || "此操作") + "」权限，请联系管理员。");
    }
  }
}

export function permissionGuard(keys) {
  const mask = requiredMask(keys);
  return "EXISTS (SELECT 1 FROM access_users u LEFT JOIN access_permissions g ON g.slot=u.slot " +
    "WHERE u.subject=? AND u.enabled=1 AND (u.slot='admin' OR " +
    "(COALESCE(g.mask,63) & " + mask + ")=" + mask + "))";
}
