# 西窗小记 · 微信小程序 v2

本版重新做「时光 → 相册/详情 → 写小记」核心流程，不以网页套壳或堆叠功能代替小程序。
原 Web 版保留；微信与腾讯云站点共用小记、照片、权限和版本记录。
**目前交付为待真机验收的代码，未发布到微信。**

## 打开预览

1. 微信开发者工具导入仓库根目录，读取 `project.config.json`。
2. 用自己的测试号/正式 AppID 替换 `touristappid`；源码位于 `miniprogram/`。
3. `miniprogram/config.js` 的 `apiOrigin` 留空时是明确标注的虚构示例，
   可体验时光、相册、原图查看和编辑器；示例编辑不上传。
4. 不需要 npm 构建，生成的共用模型已提交。修改源模型后才需 `npm run build:miniprogram`。

## 界面与交互

- **首页 / 时光轴**：沿用原网页手机单列版，封面在前，接蜜桃粉爱心纸面、
  相遇计时、可用快捷卡、两列最近照片和三段单侧摘要。完整时光轴按月份分组，
  保留同侧连线、搜索、分页和下拉刷新。
- **心动相册**：沿用原网页手机单列胶带拍立得及章节插画。封面点按进入同篇
  原图浏览，左右滑看；「查看小记」打开故事。原图仅用请求头传凭据，不持久保存。
- **详情 / 书桌**：详情保留原网页浅绿相片页和双人正文纸卡，独立读取；
  写小记保留原网页簿册插画和表单风格，电脑端书桌双栏不搬到手机。
- **编辑**：先添加照片、记一句，默认北京时间当天，不强制填写标题或地点。
  标题为空用首句或日期，编辑保留原有标题；允许只写文字或只放照片。
  「更多选项」保留地点、时间、标题、双方回忆和标签；保留原格式 Markdown 入口。
  默认私密，只有原站有发布权限的账号可切换公开。
- **草稿**：按服务地址和账号隔离，只在本机保存；新照片用持久文件保存，不依赖临时路径。
  单张上传、进度反馈、失败续传；成功上传的暂存引用可复用 24 小时。
- **账号**：微信登录，首次主动验证原腾讯云网站账号并绑定；之后不再日常输入网站密码。

网页电影开场、主题切换、回忆星球、日历、棋馆、小屋、宠物、共同日常、心情/问答、
愿望/情书、批量导入导出及管理后台本轮不迁移，
继续在 Web 版使用。没有伪装为可用的占位入口。正文的导入 Markdown 在详情中按文字展示，
图片独立展示；不加载第三方远程 Markdown 图片。

网页样式以 `demo/styles.css`、`appearance.css`、`home.css`、
`photo-dashboard.css`、`timeline.css`、`styles-reader.css`、`journal.css` 的手机断点为准。
`miniprogram/assets/rose/` 封面原样来自 `demo/assets/couple-portrait.webp`，
爱心纸纹来自 `appearance.css`，章节插画来自 `page-art.js`，
相册、书写和品牌线条图标来自 `demo/index.html` 的内联矢量，已转成同源 PNG。
示例故事随 `demo/sample-data.js` 生成，并继续明确标注为虚构；
接真实后端时不把这些示例混入账号数据。

## 登录与数据链路

```text
wx.login() → 服务端 code2Session → 服务端取得 AppID + OpenID
  ├─已有且有效绑定 → 发放 12 小时会话 → 按原站权限访问
  └─未绑定/账号密码已更新 → 5 分钟绑定票据
       → 用户输入既有站点邮箱+密码 → 服务端验证 → 事务中绑定并消费票据
       → 后续可直接微信登录

wx.chooseMedia → 本机照片草稿 → wx.uploadFile 单张暂存（最多 8 MiB/张）
  → 最终 JSON 提交（文字、版本、配图引用）
  → 同一事务：权限/版本/引用有效性检查 + 小记/照片写入 + 消费暂存引用
  → Web 与小程序读取同一数据
```

不信任客户端提供的 OpenID、邮箱或角色作为身份；不自动注册、按邮箱自动关联，
不覆盖另一个账号的绑定。同一 AppID 中账号与微信身份一对一。
AppSecret 仅在服务端；code、session_key、绑定票据、会话和密码不得记录到日志。
Web Cookie 与小程序会话分域摘要保存，不互认。每次 API 使用当前账号和绑定状态，
权限仍由原站决定；停用账号不能继续读取私密数据或写入。

## 部署顺序

1. 备份 PostgreSQL。先确认原腾讯云网站正常，再执行增量建表：
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tencent/mini/schema.sql`。
   DATABASE_URL 是操作环境变量示例，不应写进仓库。原站表不改动。
2. 部署本分支腾讯云容器。设置运行时：
   - `MINIPROGRAM_ENABLED=1`
   - `WECHAT_APPID` 与小程序项目 AppID 一致
   - `WECHAT_APP_SECRET` 通过服务端私密环境注入
   - 原有 `PUBLIC_ORIGIN`、PostgreSQL、COS 等配置不变
3. 小程序后台配置同一 HTTPS 服务域名为 **request、uploadFile、downloadFile** 合法域名。
   不使用 HTTP、IP 地址或关闭域名检查作为上线方案。
4. 将 HTTPS 来源填入 `miniprogram/config.js`（无路径，无末尾斜杠）。
5. 微信后台填写与实际行为一致的隐私保护指引，说明微信身份、图片选择、上传及本机草稿用途；
   配置涉及 `chooseMedia`、`getImageInfo` 等接口的隐私声明。
   客户端在选择照片前调用 `wx.requirePrivacyAuthorize`，拒绝时不继续选图。
6. 按[验收单](miniprogram-acceptance.md)完成开发者工具与 iOS/Android 真机验收，再提交审核。

首次绑定不创建站点权限。原站管理员需先开通或邀请账号；
Sites 账号与腾讯云账号并不通用，Sites 数据也不会自动迁移。
若旧数据仍在 Sites，先按现有迁移流程迁至腾讯云，不要通过改客户端字段强行关联。

## 维护与回滚

- 解绑：在受控服务端运行 `node tencent/mini-admin.js revoke account@example.com`。
  它撤销该账号所有微信绑定与全部设备会话（包含 Web），不删除小记照片，不改原站权限。
  用户之后可重新绑定。此命令不能在客户端运行。
- 密码重置会撤销已有会话；绑定需用新密码再次证明原账号所有权。
- 未发布上传 24 小时过期，上传请求会分批清理过期引用并使用原照片清理队列。
  低流量环境应由受控维护任务调用管理员接口 `POST /api/mini/maintenance/uploads`，
  重复到过期引用清空；该接口不对匿名开放。不要删除仍被小记引用的 COS 对象。
- 回滚先设置 `MINIPROGRAM_ENABLED=0`，再回滚容器或客户端。
  不删除新增表，不回滚用户已经正常保存的资料；Web 继续可用。
- 为 `/api/mini/wechat/*` 配置网关请求频率限制，避免匿名请求无约束访问微信上游。
  服务端已有账号密码尝试、身份登录和上传限流，但它不是全网网关防护的替代。
- 单张上限 8 MiB，每篇 8 张，每个账号最多 24 个未消费暂存项。
  开发者工具和真机的内存、网络、网关请求体上限仍需实际核对。

## 代码与验证

```sh
npm run build:miniprogram
npm test
npm install --prefix tencent --include=dev --ignore-scripts --no-package-lock
npm run test:tencent
```

`miniprogram/lib/` 拆分传输、身份、媒体、分页、草稿和编辑逻辑；
共用 Markdown 模型从 `demo/` 生成 CommonJS 副本，不手工分叉。
`tencent/mini/` 负责微信身份、绑定、上传暂存与客户端协议。
最终保存仍走 `server/notes.js` 的共享权限、版本和照片清理路径。
提交、暂存取消和过期清理必须全部使用 PostgreSQL 适配器的 `DB.batch`：
它在事务开始后、任何守卫查询之前获取统一事务 advisory lock（471028）。
不可改成独立 `run()` 或移除该锁；该串行化保证删除与提交不会让已保存照片被清理。

自动测试覆盖本机客户端控制器和 PostgreSQL 兼容内存数据库；
微信身份交换在测试中是明确注入的模拟。官方 WXML tokenizer 已用于语法检查，
**不等于开发者工具完整编译、真实微信登录或真机验收**。
