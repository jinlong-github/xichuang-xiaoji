# 部署与迁移

[项目入口](../README.md) · [使用说明](guide.md) · [权限说明](access-control.md)

当前 Sites 地址：[我们的时光集](https://xichuang-xiaoji.charming09.chatgpt.site/)。
两套部署共用 `demo/` 前端与 `server/` 业务逻辑，账号、记录和照片各自独立，不自动同步。

| 项目 | Sites | 腾讯云 |
| --- | --- | --- |
| 服务入口 | Vinext / Cloudflare Worker | Node.js 24 / SCF Web 镜像函数 |
| 登录 | 平台提供的 ChatGPT 登录 | 维护者开通的邮箱和密码 |
| 数据库 | D1，绑定名 `DB` | PostgreSQL |
| 照片 | 私有 R2，绑定名 `BUCKET` | 私有 COS |
| 身份适配 | `sites/identity.js` | `tencent/auth.js` |

登录只确认身份，写入与私密读取由三席位授权控制，详见[权限说明](access-control.md)。
真实数据、环境秘密和备份均放在仓库外。更换部署环境前应停写、备份、核验，再切流。

## 本机免登录试玩

在干净的、已通过回归的检出上构建。安装依赖见 [开发与验证](../README.md#开发与验证)。
从仓库根目录运行，输出目录须为空：

```sh
node scripts/build-static-preview.mjs ../xichuang-static-preview
python3 -m http.server --bind 127.0.0.1 --directory ../xichuang-static-preview 4173
```

浏览器打开 `http://127.0.0.1:4173/`，不用登录，也不用恢复 `gh-pages` 分支。
保持相同浏览器和地址（含端口），便能继续使用原试玩数据；数据不会同步到正式站或其他设备。
不要双击构建目录的 `index.html`；如需直接打开文件，请构建 [只读离线版](../README.md#开发与验证)。

静态产物仅含前端、虚构示例及 `version.json`，阻止 API 访问，不能切入正式账号。
`version.json` 记录构建时的 Git HEAD，不能证明未提交改动不存在。
构建不会发布。旧版 Pages 按分支发布时才需要 `gh-pages`；线上试玩需另行安排发布，
并核验 HTTPS、版本标记和实际资源。正式站、接口和数据库不受影响。

## Sites

### 构建与发布

Vite 使用 `sites/worker.ts` 作为入口，连接器和身份适配与它同目录。

```sh
npm run install:ci
npm test
npm run build:sites
```

产物为 `dist/server/index.js` 与 `dist/client/`。
`.openai/hosting.json` 声明现有项目 ID、D1 和 R2 绑定，更新时保留原配置。
Sites 受管环境中的 `npm run dev` / `npm run build` 自动选择 Sites；其他环境使用
`dev:sites` / `build:sites`，或显式设置 `DEPLOYMENT_TARGET=sites`。

将验证后的源码推送到该 Site 的源仓库，再保存版本并发布对应产物。
新版本沿用原网址与访问范围；发布失败时保留当前线上版本。
平台构建、预览和安装脚本属于运行集成，升级时按其版本迁移约定处理。

### 数据与身份

- 将 `ACCESS_ADMIN_EMAIL` 配入 Sites 运行环境秘密，用于首次管理员绑定。
  既有环境保留秘密配置、数据库和已绑定席位，不重新初始化。
- D1 迁移与快照保存在 `drizzle/`，结构定义在 `sites/schema.ts`。
  发布前应用对应版本的迁移；既有迁移不重写，结构变化追加新迁移。
- 平台托管入口验证身份，业务适配只读取平台验证的身份头；登录和退出使用顶层导航。
  不将这套身份头规则用于自建的腾讯云入口。
- 发布不会导入腾讯云账号或记录。跨环境迁移需单独核验，不要双边同时写入。

## 腾讯云

Node.js 24 在 9000 端口提供前端和 API；对外使用同一 HTTPS 来源。

### 资源与环境

1. 建立同地域 VPC、启用 TLS 的 PostgreSQL 空库和私有 COS 桶。
   Web 函数接入数据库子网，安全组仅允许必要来源访问数据库。
2. 使用维护账号初始化数据库；两个脚本在同一事务内运行，每个库仅初始化一次。
   应用账号只授予连接、schema 使用和业务表所需 DML 权限。
   `login_accounts` 仅需 SELECT，`login_sessions` 需要读写；账号开通使用维护账号。
3. 为 SCF 运行角色授予目标桶 `notes/` 前缀的 GetObject、PutObject、DeleteObject。
   桶禁止公有访问，函数按请求使用 SCF 临时凭据访问 COS。
4. 将环境变量注入运行实例或私密维护终端；两者使用各自的数据库账号。

```sh
psql -X -v ON_ERROR_STOP=1 -1 -f tencent/journal-schema.sql -f tencent/login-schema.sql
```

| 变量 | 用途 |
| --- | --- |
| `PUBLIC_ORIGIN` | 对外 HTTPS 来源，包含非默认端口，末尾不加斜线 |
| `PGHOST`、`PGPORT`、`PGDATABASE` | 证书可验证的数据库主机名、端口、库名 |
| `PGUSER`、`PGPASSWORD` | 数据库账号与密码 |
| `PGSSLROOTCERT` | 私有 CA 文件路径；公共信任链可省略 |
| `COS_BUCKET`、`COS_REGION` | 含 APPID 的桶名与地域，例如 `ap-guangzhou` |
| `ACCESS_ADMIN_EMAIL` | 经所有者核实的管理员邮箱，用于首次绑定 |

变量模板见 [`.env.example`](../.env.example)，程序不会自动加载该文件，需注入进程环境。
`psql` 另设 `PGSSLMODE=verify-full`；Node 驱动验证证书和主机名。
每实例最多使用 3 个数据库连接，应按连接限额限制函数实例数。
密码校验每个并发约需 128 MiB 内存，可从 1 GiB 内存、每实例 1 个并发开始实测调整。

### 账号开通与密码恢复

```sh
npm run build:tencent
node tencent/provision.js create owner@example.test
node tencent/provision.js create member@example.test
```

`create` 生成随机密码并只输出一次，通过私密渠道交给核实后的本人，避免录入 CI 日志。
站主使用配置的邮箱登录，前端以同源 POST 完成首次绑定；成员登录后领取管理员的邀请。
忘记密码时，维护者核实身份后运行 `node tencent/provision.js reset 邮箱`。
该命令轮换密码，并在同一事务中撤销此账号全部已有会话。

### 构建与发布

```sh
docker build --platform linux/amd64 -f tencent/Dockerfile -t YOUR_TCR_IMAGE .
docker push YOUR_TCR_IMAGE
```

在同地域镜像仓库推送后创建 SCF Web 镜像函数，配置 HTTPS 触发器，完整转发
根路径、静态资源和 `/api/`。本地可在同源 HTTPS 反向代理后运行 `npm start`；
开发热重载使用 `npm run dev:tencent`，照片联调仍需 SCF 运行角色。

普通本地环境的 `npm run dev` / `npm run build` 默认选择腾讯云。
`build:tencent` 安装运行依赖，不创建云端资源或构建容器镜像。

## 从 Sites 的 D1 / R2 迁移至腾讯云

此方向有现成导入脚本；反向迁移尚无自动化工具。

1. 停止旧站写入并保留备份，导出完整 D1 SQL，在私有目录还原为 SQLite。
   确认旧库已应用权限迁移，复制与核验期间保持只读。
2. 保留对象键，将 R2 的 `notes/` 对象复制到空的私有 COS 桶，并核验内容。
   下列 rclone 命令中的远端与桶名按维护环境配置，凭据不写入仓库。
3. 初始化目标 PostgreSQL 后执行导入。目标业务表必须为空，导入在单事务中完成。
   核对逐表数量、照片 `object_key`，以及记录版本、可见性、席位和权限。
   共同愿望和情书存放于 `access_settings`，随原导入脚本完整迁移；保留主体 ID。
   小记 ZIP 不能替代数据库备份，迁移前后须检查双人空间的数量和身份隔离。
4. 新站不沿用旧邀请与会话。对已有席位核实本人后，用 `link` 同时匹配旧 subject 和邮箱，
   沿用原主体 ID 并生成本站密码；仅录入邮箱不能接管旧席位。未接受的邀请重新签发。

```sh
sqlite3 journal.sqlite ".read d1-export.sql"
rclone copy r2:old-bucket/notes cos:new-bucket/notes
rclone check --download r2:old-bucket/notes cos:new-bucket/notes
node tencent/import-journal.js /private/path/journal.sqlite
node tencent/provision.js link owner@example.test verified-old-subject
```

## 试玩和正式入口

以 [README 的正式与试玩入口](../README.md) 为准。正式构建自动启用真实账号，
旧试玩设置和 `?mode=demo` 不会改变入口。静态预览上线不代表正式站已更新。
账号站切换前按[发布放行顺序](launch-readiness.md#正式发布放行顺序)核验备份、迁移和恢复。

## 上线与切流验收

使用独立测试库、私有桶与测试账号。在 [README 的自动化回归](../README.md#开发与验证)
之外，按下列用例在实际设备与网络验收。SQLite、内存桶和 PGlite 均不能代替云资源验收。

- 游客可浏览示例和公开内容，不能读取私密记录及其原图或管理员接口。
  腾讯云入口不接受伪造的平台身份头。
- 登录与退出使用各自部署的完整流程；退出或重置密码后重放旧会话应被拒绝。
  写入缺少 Origin、跨站提交、成员停用和提交过期版本均应得到正确拒绝或冲突反馈。
- 管理员发邀请、两位成员领取，用专用测试记录完成新增、修改、传图、公开与撤回。
  检查停用成员后的私密读取，以及对象存储原图不能匿名直读。
- 核验首页、时光卡片、相册、纪念日、游戏、语言和主题；手机与电脑均能操作。
- 使用两个专用成员测试愿望同步、版本冲突、情书收发和撤回；游客及管理员信箱拒绝访问。
  切换账户后旧情书不再显示，换绑不继承旧收件箱；备份包括双人空间。
- 共同小屋验证两端布置同步、首次解锁条件、撤权及并发冲突；访客不得获得私密计数。
  `room.decor` 随现有数据库导入脚本迁移，不需新增表。
- 验证宠物成长、跨日话题同步、心动信号、两台设备的两类棋局和重连；拒绝越权及暗棋泄漏。
- 核验星球旋转、分页、私密照片及换号清理，确保游客只看到原有公开内容。
- 应用限制为每图 8 MiB、每请求 20 MiB，触发器、网关和函数还可能有更低的限制。
  用最大存量图片验证上传与原图下载；当前未实现分片传输。
- 迁移核验通过后切换域名，再开放新站写入。开放前可回切冻结的旧站；
  开放后回切前先停写并对账，避免丢失新记录。

腾讯云入口配置可参考[Web 函数说明](https://cloud.tencent.com/document/product/583/56124)。

### 双人生活扩展验收

计划与每日心情沿用 `access_settings`，无新迁移脚本。升级保留已保存的记录，
旧浏览器预览库缺少的新字段在读取时使用空值，无需清库。
正式上线需用两个专用测试成员验证计划权限、同日心情共享、换绑隔离与并发版本冲突。
静态预览只在同源浏览器 IndexedDB 中保存，不会连接真实账号服务。

### 日期数据迁移与验收

新版只有 `/api/room/dates` 接口。旧单纪念日 API 已删除，日期统一为私密设置。
正式服务升级前先停止写入、备份数据库，然后应用 D1 的 0002 数据迁移。
PostgreSQL 既有库或从旧 D1 导入后的库执行：

```sh
psql -X -v ON_ERROR_STOP=1 -1 -f tencent/migrate-dates.sql
```

迁移保留原名称、月日及纪念日类型，原始旧数据行仅作存档，不再读取或写入。
确认旧纪念日已出现在新版私密列表后发布；迁移脚本可重复执行，不覆盖已编辑记录。
浏览器 IndexedDB 在升级到 v2 时一次性移动旧记录，无需清库。
验收包含纪念日删除与降级类型拒绝、闰日、跨日/跨年、并发、权限及数据迁移。

## 性能与缓存边界

同一权限快照下的并发小记读取只发送一次请求，不长期缓存私密数据；
每次保存或删除使旧请求失效，权限变化立即清理旧内容。服务端只读取可见记录的
照片元数据，按小记 ID 一次分组，避免全库照片的逐篇扫描。私密 API 和原图保持
no-store；腾讯云静态资源使用 ETag 条件请求与 HEAD 长度，未变化时返回 304，
不会为条件命中读取文件内容，脚本与样式仍需重新验证，不设置长期缓存。

共享面板共用一个调度器，普通面板每 4 秒运行，首页摘要每 12 秒同步。已打开的联机棋局
等待开局或对方下一步时，棋局单独约每秒读取一次，不加快其他面板，也不重复绘制未变化棋盘。
页面隐藏时暂停；切换视图、账号、重新聚焦或网络恢复时立即检查。

静态 ETag 采用内容 SHA-256；单实例公共资源惰性 LRU 缓存最多 8 MiB，
文件元数据变化时重新读取。不缓存任何用户接口或原图。

既有 D1 环境应用 0003 索引迁移；PostgreSQL 既有库运行
`psql -X -v ON_ERROR_STOP=1 -1 -f tencent/migrate-performance.sql`。
照片 note_id 索引同时服务按小记读取和级联删除；不改变记录、权限或纪念日。

腾讯云 HTTP 响应使用 Node 流式转发及背压，不再通过 arrayBuffer 复制整个响应；
保留 HEAD、304、独立 Cookie 和私密资源 no-store 语义。底层 COS SDK 仍可能缓冲原图，
未声称已实现对象存储到客户端的端到端零拷贝。

开场源图保存在 artwork，网页仅发布 WebP。使用 `node scripts/encode-entrance.mjs --write`
重新生成；完整回归验证实际已提交的 WebP，要求原始尺寸与透明度不变、PSNR ≥ 38 dB、
文件 ≤ 250000 字节。生成使用锁定依赖中的 sharp，不增加线上图像处理服务。

小记列表 API 使用 40 条的 created_at/id 游标页；照片 SQL 仅查询当前页并再次验证权限，
新增时间索引。客户端合并同身份的分页读取；全文搜索、排序和导出目前仍读取全部页，
不声明为服务端全文索引。新照片可附浏览器生成的独立 640px WebP（最多 200000 B），
原图按原有格式与字节保存；没有缩略图的存量图片仍显示原图，不改写历史照片。
旧数据库需先备份并应用 D1 0004；PostgreSQL 执行 `tencent/migrate-thumbnails.sql`。
新缩略图使用同一私密对象桶，权限、撤回公开、删除及失败回滚与原图一致。

浏览器预览库升级为 v3，将含照片的记录数组与互动状态拆成不同键；普通轮询不读取原图
或缩略图，装饰解锁只读取同事务更新的记录数量。升级保留原记录与纪念日，重置仍保留纪念日。

### 功能按需加载
开场、书桌、宠物、共同日常面板和游戏使用动态模块；加载失败可重试。
正式账号不加载本地预览 API。离线单文件将这些模块嵌入文档，无外部请求。

### 统一发布构建
`scripts/build-web.mjs` 生成带内容哈希的 ESM 分包、主 CSS 和独立游戏 CSS。
Pages、Sites 与腾讯云生产使用同一构建器；原始模块保留在 demo 供开发与测试，
不会作为生产站点的重复资源发布。腾讯云容器包含构建阶段；本地开发使用 --source。
`npm run build:assets` 可独立生成 dist/site。静态发布仅使用通过浏览器回归的产物。

每日双人问答复用 access_settings，不增加表结构；记录键包含双方主体配对摘要、
北京日期和席位。预览使用独立本地状态。验收双账号互见、换题保留、撤回、
跨日、重新绑定和只读权限；问答历史仅在主动打开时请求。

多图编辑、相册与纪念日回顾不增加数据库表或 API 路由；复用现有版本化照片事务。
回归验证多图上传、原图哈希、选择性移除、保留的附件 ID、照片权限、相册筛选、
纪念日回顾、身份切换清理和原图 ZIP。预览与服务端统一最多八张配图。
