# 我们的时光集

longlong 和 jingjing 的照片手账，仓库沿用「西窗小记」名称。
以相遇、相识、相见、相爱和日常串起照片、双方的回忆与纪念日。

[打开免登录开发站](https://jinlong-github.github.io/xichuang-xiaoji/)
· [原 Sites 入口](https://xichuang-xiaoji.charming09.chatgpt.site)

## 开发阶段：默认免登录体验

当前在线页面默认启用独立的浏览器测试空间，longlong / jingjing 可直接切换；
日记、图片、愿望、情书、宠物、装饰、纪念日、每日话题、心动信号、棋局、共同计划和心情均可测试。
数据保存在新的 IndexedDB 测试库，同源同一浏览器的多个标签页共享，不跨设备、不上传。
正式账号与开发预览隔离；服务端部署可通过 `?mode=account#account` 恢复原登录路径。
GitHub Pages 静态预览固定本地开发模式，不连接正式接口。
关闭开发默认入口时移除 `demo/index.html` 的 `data-dev-preview="true"` 即可。
单文件离线版仍只读。测试库可清空其他记录，保留纪念日，不会迁移到正式服务。
完整使用和验收见 [使用指南](docs/guide.md) 与 [部署说明](docs/deployment.md)。

## 现在可以做什么

- 真人摄影版首页：左侧导航、相遇计时、照片入口、近期回忆、时光轴与共同小屋。
- 欣赏约 12.4 秒的粉紫霓虹恋爱片头，满屏爱心停驻为静态封面，按钮一直可以直接进入。
- 在「装扮」切换中文 / English 和四种主题，手机与桌面使用同一网址。
- 保存 Markdown 小记与最多八张照片，导入旧资料，导出原文和配图 ZIP。
- 同屏玩五子棋、军棋翻棋和照片猜地点；同一账号站的两位成员也可复制对局链接，跨设备玩两种棋。
- 通过连续中心线和左右事件卡片浏览时光轴，探索回忆星球；每日心动题支持双方独立回答、答后互见和最近七天回顾。
- 双人空间：愿望搜索、布置小屋、养糖糖；情书支持已读确认、快捷回信与心动信号。
- 共同日常：统一月历显示计划与纪念日；愿望/日期可安排计划，完成计划可写回忆；每日心情回顾。
- 特别的日子：生日、纪念日与旅行倒计时，回顾同日真实小记；纪念日不可删除。
  首页与日期页共享同一同步状态，保存后首页立即更新；后台标签页暂停日期刷新。

新记录与自定义日期默认私密。游客可浏览示例、公开记录和内置相遇日期；登录只验证身份。
longlong、jingjing 和管理员共同管理一份时光集，修改权限由服务端逐项校验。
Sites 与腾讯云是独立部署，账号、记录和照片不会自动互通。

## 文档

| 要做的事 | 入口 |
| --- | --- |
| 浏览、写作、数据格式、迁移旧记录、游戏规则与验收 | [使用指南](docs/guide.md) |
| 身份绑定、邀请、成员开关和隐私边界 | [权限说明](docs/access-control.md) |
| 部署 Sites 或腾讯云、迁移云端数据与上线检查 | [部署说明](docs/deployment.md) |
| 视觉参考与设计验收 | [视觉设计](docs/visual-design.md) |
| 修改代码 | [开发约定](agents.md) |

## 代码目录

| 目录 | 内容 |
| --- | --- |
| `demo/` | 共用前端、游戏与公开示例照片 |
| `server/` | 共用权限、记录、照片和纪念日 API |
| `app/`、`sites/`、`worker/` | Sites 页面、身份适配与 Worker 入口 |
| `tencent/` | 腾讯云运行服务、会话、存储和迁移工具 |
| `db/schema.ts`、`drizzle/` | Sites 表定义与数据库迁移 |
| `scripts/`、`tests/` | 安装、构建工具与自动化回归 |
| `docs/`、`examples/` | 使用维护说明与可独立阅读的 Markdown 示例 |

## 开发命令

使用 Node.js 24。在仓库根目录运行：

```sh
npm run install:ci
npm test
npm run build:sites

# 腾讯云适配回归，需安装测试依赖
npm install --prefix tencent --include=dev --ignore-scripts --no-package-lock
npm run test:tencent

# 一次运行全部回归（已安装根目录和腾讯云测试依赖）
npm run regression
```

GitHub Actions 的浏览器回归额外检查中心时光轴、移动端与主题/语言，
并将实际页面截图保存为该次运行的 `visual-regression` 产物。
日期回归检查两位成员的新增、编辑、删除普通日期及首页同步，纪念日始终禁止删除。

`npm run build:tencent` 生成发布资源并安装生产依赖，不含测试所需的 PGlite；容器发布见部署说明。
开发使用 `npm run dev:sites` 或 `npm run dev:tencent`。
通用 `dev` / `build` 在 Sites 受管环境选择 Sites，其他环境默认腾讯云；
也可设置 `DEPLOYMENT_TARGET=sites` 或 `tencent`。运行所需的认证和存储见部署说明。

## 制作离线示例

```sh
python3 scripts/build-offline.py ../xichuang-offline/index.html
```

单文件内置公开虚构示例、照片和游戏；离线只读，静态开发站仅写入浏览器测试库。
