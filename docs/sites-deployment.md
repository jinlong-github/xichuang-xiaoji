# Sites 在线部署

现有站点地址：https://xichuang-xiaoji.charming09.chatgpt.site

本次部署基于 GitHub `main` 的 `a00329c9cdd0f587ad360c60b4930fa033609118`，
增加 Sites 运行适配，保留双语、四种主题和带时分的时光轴。
源仓库： https://github.com/jinlong-github/xichuang-xiaoji

## 运行方式

| 项目 | Sites | 腾讯云 |
| --- | --- | --- |
| 登录 | Sites 提供的 ChatGPT 登录 | 预先开通的邮箱和密码 |
| 业务数据 | D1，绑定名 `DB` | PostgreSQL |
| 私密照片 | R2，绑定名 `BUCKET` | 私有 COS |
| 服务入口 | Vinext / Cloudflare Worker | Node.js 24 / SCF |
| 权限 | 共享服务端权限逻辑 | 共享服务端权限逻辑 |

两种登录方式均只验证身份；longlong、jingjing 和管理员席位仍由服务端授权。
Sites 只在平台托管入口读取平台验证的身份头，腾讯云继续使用自己的会话解析器。
登录和退出采用顶层导航，保留本站账户页作为登录后的返回位置。

## 构建与发布

```sh
npm run install:ci
npm test
npm run build:sites
```

构建产物为 `dist/server/index.js` 和 `dist/client/`。
`.openai/hosting.json` 中的项目 ID、`DB` 和 `BUCKET` 沿用现有站点。
Sites 受管环境会自动选择 Sites 构建；其他环境显式使用 `build:sites`，
或设置 `DEPLOYMENT_TARGET=sites` 后运行 `npm run build`。
开发预览使用 `npm run dev:sites`，腾讯云使用 `npm run dev:tencent`。

构建后将对应源码提交推送到该 Site 的源仓库，再保存版本并发布对应产物。
只对成功发布的版本提供访问地址；发布失败时保留当前线上版本。
在已有站点上发布新版本会更新同一个地址，并沿用当前可访问范围。

## 数据与账号

`ACCESS_ADMIN_EMAIL` 通过 Sites 的运行环境秘密配置，不能写入源码或前端。
既有环境沿用该配置及已绑定的席位，不重新初始化管理员或清空数据库。
现有 D1 迁移见 `drizzle/`；发布不会把腾讯云的账号、数据或照片导入 Sites。
如要迁移数据，单独执行经核验的迁移流程并停止双边同时写入。

## 验收

- 首页、五个章节、相册、时光轴、中文 / English 和主题切换可浏览。
- 游客只能读取公开内容；登录后由服务端返回实际席位与权限。
- 登录入口转到平台登录；退出由平台清除会话，不能只刷新前端状态。
- 未授权写入、跨站请求、停用成员和过期版本仍由服务端拒绝。
- 使用专用测试记录检查新增、编辑、照片和删除；避免改动现有真实记录。

常规自动化测试覆盖权限和数据逻辑；Sites 适配测试覆盖平台身份到业务会话的连接。
线上身份登录和真实记录写入需使用对应账号验证，发布成功不等同于完成所有账号验收。
