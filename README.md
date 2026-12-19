# 我们的时光集

longlong 和 jingjing 的照片手账，仓库沿用「西窗小记」名称。
可以记录双方的回忆与照片，查看时光轴、纪念日和共同日历，也可以一起玩五子棋和军棋。

[打开正式账号站](https://xichuang-xiaoji.charming09.chatgpt.site/)
· [本机免登录试玩](docs/deployment.md#本机免登录试玩)
· [使用注意事项](docs/launch-readiness.md#使用注意事项)

正式站仅管理员和受邀成员可写，新记录默认私密。静态预览只在当前浏览器保存试玩数据，
不上传、不跨设备，也不会自动迁到正式站。Sites 与腾讯云的账号和数据各自独立。
临时回收站刷新即清空，重要照片请另存原图。

## 微信小程序

微信开发者工具导入仓库根目录，预览「时光 / 相册 / 写小记」原生界面。
正式接入使用微信登录、一次性站点账号绑定和分张图片上传；共用腾讯云数据与权限。
[开发与部署](docs/miniprogram.md) · [真机验收清单](docs/miniprogram-acceptance.md)。
本版尚未完成真实微信登录联调和真机验收，不代表已上线。

## 文档

| 要做什么 | 看这里 |
| --- | --- |
| 日常使用、导入导出、草稿恢复、游戏规则 | [使用指南](docs/guide.md) · [Markdown 示例](docs/first-memory.md) |
| 邀请、权限和隐私 | [权限说明](docs/access-control.md) |
| 构建、部署、迁移和回滚 | [部署说明](docs/deployment.md) · [发布验收](docs/launch-readiness.md) |
| 修改界面或代码 | [视觉设计](docs/visual-design.md) · [开发约定](agents.md) |

## 开发与验证

使用 Node.js 24，在仓库根目录运行：

```sh
npm run install:ci
npm install --prefix tencent --include=dev --ignore-scripts --no-package-lock
npm run regression
npm run lint
```

只跑指定部分可用 `npm test`、`npm run test:tencent` 或 `npm run build:sites`。
GitHub Actions 另跑浏览器与容器回归，页面截图在 `visual-regression` 产物中。
本地开发用 `npm run dev:sites` 或 `npm run dev:tencent`；通用 `dev` / `build`
会在 Sites 受管环境选择 Sites，其他环境默认腾讯云，可用 `DEPLOYMENT_TARGET` 显式指定。
腾讯云生产构建用 `npm run build:tencent`；容器、认证和存储参数见[部署说明](docs/deployment.md)。

生成内置虚构示例的只读离线单文件：

```sh
python3 scripts/build-offline.py ../xichuang-offline/index.html
```

## 代码目录

- `demo/`：共用前端、游戏和公开示例图；`server/`：共用 API。
- `miniprogram/`：原生小程序；与腾讯云 Web 版共用数据与业务规则。
- `app/`：Sites 页面；`sites/`：Worker、身份、连接器与数据表；`drizzle/`：迁移。
- `tencent/`：腾讯云适配；`scripts/`、`tests/`：构建与验证。
- `docs/`：使用、维护与示例；`artwork/`：不进发布包的开场原图。
