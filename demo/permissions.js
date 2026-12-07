export const permissionCatalog = Object.freeze([
  Object.freeze({ key: "notesCreate", bit: 1, label: "新增小记",
    description: "新建、导入、迁移小记；新增愿望与计划、寄信和发送心动信号" }),
  Object.freeze({ key: "notesEdit", bit: 2, label: "编辑小记",
    description: "编辑小记、愿望与计划、布置小屋、照顾宠物、换题、心情及在线棋局" }),
  Object.freeze({ key: "notesDelete", bit: 4, label: "删除小记",
    description: "删除小记、愿望和计划、撤回本人情书；配图仍需照片权限" }),
  Object.freeze({ key: "photosManage", bit: 8, label: "管理照片",
    description: "上传、替换或移除小记配图" }),
  Object.freeze({ key: "anniversaryManage", bit: 16, label: "修改纪念日",
    description: "新增、修改纪念日与特别日子；纪念日不可删除" }),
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
