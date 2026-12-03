export const permissionCatalog = Object.freeze([
  Object.freeze({ key: "notesCreate", bit: 1, label: "新增小记",
    description: "新建、导入、迁移小记；新增愿望和寄出情书" }),
  Object.freeze({ key: "notesEdit", bit: 2, label: "编辑小记",
    description: "修改小记、编辑愿望与完成状态、布置共同小屋" }),
  Object.freeze({ key: "notesDelete", bit: 4, label: "删除小记",
    description: "删除小记和愿望、撤回本人情书；配图仍需照片权限" }),
  Object.freeze({ key: "photosManage", bit: 8, label: "管理照片",
    description: "上传、替换或移除小记配图" }),
  Object.freeze({ key: "anniversaryManage", bit: 16, label: "修改纪念日",
    description: "设置、修改或清除共同纪念日" }),
  Object.freeze({ key: "notesPublish", bit: 32, label: "公开与撤回",
    description: "发布、修改已公开内容或撤回公开；还需相应的小记操作权限" })
]);

export const allPermissionMask = 63;

export function permissionsFromMask(value) {
  const mask = Number.isInteger(value) && value >= 0 && value <= allPermissionMask ? value : 0;
  return Object.freeze(Object.fromEntries(permissionCatalog.map(item =>
    [item.key, (mask & item.bit) === item.bit])));
}

export function permissionMask(value) {
  return permissionCatalog.reduce((mask, item) =>
    value?.[item.key] === true ? mask | item.bit : mask, 0);
}

export function permissionLabel(key) {
  return permissionCatalog.find(item => item.key === key)?.label || "此操作";
}
