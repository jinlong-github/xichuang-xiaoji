# 腾讯云部署与切换

运行入口是 SCF Web 镜像函数，Node.js 24 在 9000 端口提供前端和 API。
持久数据使用腾讯云 PostgreSQL，图片放入私有 COS。生产流量只使用同一 HTTPS 域名。
仓库同时支持 [Sites 独立部署](sites-deployment.md)，两套环境的数据与登录分别管理。
部署腾讯云版使用以下入口。

## 资源与环境

1. 建立同地域 VPC、启用 TLS 的 PostgreSQL 实例、空数据库和私有 COS 桶。
   Web 函数接入数据库子网，安全组仅允许所需来源访问数据库端口。
2. 使用维护账号在空库中执行下列命令。两个脚本在一个事务内运行，每个库只初始化一次。
   为应用账号授予连接、schema 使用及业务表所需 DML 权限。账号开通由维护账号执行。
   应用账号对 login_accounts 只需 SELECT，对 login_sessions 需要读写。
3. 为 SCF 绑定运行角色，在目标桶的 notes/ 前缀授予 GetObject、PutObject、
   DeleteObject；开启禁止公有访问。函数通过每次请求的 SCF 临时凭据访问 COS。
4. 在可信环境配置下表变量。运行实例与维护命令使用各自的数据库账号。
   数据库密码使用环境秘密注入。若使用私有 CA，将证书放入镜像并配置其路径。

```sh
psql -X -v ON_ERROR_STOP=1 -1 -f tencent/journal-schema.sql -f tencent/login-schema.sql
```

| 变量 | 用途 |
| --- | --- |
| PUBLIC_ORIGIN | 对外 HTTPS 来源，含非默认端口时带端口，末尾不加斜线 |
| PGHOST、PGPORT、PGDATABASE | 证书可验证的数据库主机名、端口、库名 |
| PGUSER、PGPASSWORD | 数据库用户名、密码 |
| PGSSLROOTCERT | 私有 CA 文件路径，公共信任链可省略 |
| COS_BUCKET、COS_REGION | 含 APPID 的桶名与地域，如 ap-guangzhou |
| ACCESS_ADMIN_EMAIL | 经所有者核实的管理员邮箱，供首次绑定使用 |

psql 命令使用相同的 PG 连接变量，并设置 PGSSLMODE=verify-full。
Node 驱动启用证书和主机名验证，每实例最多使用 3 个数据库连接。
根据数据库连接限额设置函数最大实例数。密码校验每个并发约需 128 MiB 内存，
建议从 1 GiB 内存和每实例 1 个并发开始，根据实际延迟和内存用量调整。

## 新站开通与密码恢复

在私密维护终端安装腾讯云运行依赖。create 生成随机密码并只在命令输出中显示一次。
通过私密渠道交给经核实的本人，避免终端录制和 CI 日志。

```sh
npm run build:tencent
node tencent/provision.js create owner@example.test
node tencent/provision.js create member@example.test
```

站主使用配置的管理员邮箱登录后，前端通过同源 POST 完成首次管理员绑定。
新成员先用本站账户登录，再领取管理员创建的邀请。
忘记密码时由维护者核实身份并运行 `node tencent/provision.js reset 邮箱`，
这会轮换随机密码并在同一事务中撤销该账户的全部现有会话。

## 从现有 D1 与 R2 切换

1. 停止旧站写入，保留只读备份，导出完整 D1 SQL，并在私有工作目录还原到 SQLite。
   核对旧库已经应用权限迁移。整个复制与核验期间保持旧站只读。
2. 保留对象键复制旧 R2 对象至空的私有 COS 桶。例如使用分别配置好的 rclone S3 远端，
   运行以下命令并核对退出状态。替换示例桶名，访问密钥保存在维护环境。
3. 初始化目标 PostgreSQL 后运行导入命令。导入在单事务中进行，目标业务表须为空。
   核对脚本输出的逐表数量、旧库清单和照片 object_key。
   记录、版本、可见性、席位、停用状态、权限、纪念日和审计历史都保留。
   旧邀请与旧会话失效，未接受的邀请由管理员重新签发。
4. 对每个已有席位，线下核实本人，再用 link 指定旧库的 subject 和邮箱生成本站密码。
   link 同时匹配两个字段，沿用原主体 ID。仅录入邮箱无法接管旧席位。

```sh
sqlite3 journal.sqlite ".read d1-export.sql"
rclone copy r2:old-bucket/notes cos:new-bucket/notes
rclone check --download r2:old-bucket/notes cos:new-bucket/notes
node tencent/import-journal.js /private/path/journal.sqlite
node tencent/provision.js link owner@example.test verified-old-subject
```

## 构建、发布与验收

在仓库根目录构建，推送至与函数同地域的腾讯云容器镜像仓库，再创建 Web 镜像函数。
配置 HTTPS 触发器，使原始路径完整转发到函数，包含根路径、静态资源和 /api/。
本地联调可在同源 HTTPS 反向代理后运行 npm start。照片联调需要 SCF 运行角色。

```sh
docker build --platform linux/amd64 -f tencent/Dockerfile -t YOUR_TCR_IMAGE .
docker push YOUR_TCR_IMAGE
npm install --prefix tencent --ignore-scripts --no-package-lock
npm test
npm run test:tencent
```

验收使用独立测试库、私有测试桶与测试账号。

- 匿名访问首页和公开照片，用旧身份头请求私密记录、照片与管理员接口，确认被拒绝。
- 登录、退出并重放旧 Cookie，重置密码后重试已有会话。缺 Origin 或跨站提交应被拒绝。
- 以管理员发邀请，两位成员分别领取。创建一篇有图的私密小记，检查 COS 对象键，
  确认原图不可直接匿名读取。停用成员后再次读取，确认权限立即生效。
- 修改成员权限，提交过期版本并核对冲突，再发布和撤回一篇记录。
- SCF 文档列出 6 MB 的响应体限制。业务原有上限为每图 8 MiB、每请求 20 MiB，
  实际能力还受所选触发器和网关限制。切流前使用最大存量图片验证上传及原图下载。
  超过入口限制的照片须另行处理，代码未实现分片传输。
- 通过验收后切换域名，再开放新站写入。开放前可直接切回冻结的旧站；
  开放后若需回切，应先停止新写入并对账，避免丢失切换后的记录。

云端资源、域名、TLS、运行角色及真实账号的验收需在自己的腾讯云环境完成。
本地 PostgreSQL 集成测试使用 PGlite，权限矩阵使用 SQLite 和内存对象存储。

[腾讯云 Web 函数说明](https://cloud.tencent.com/document/product/583/56124)
