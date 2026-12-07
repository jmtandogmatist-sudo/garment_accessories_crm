# 衣凡达部署与恢复手册

## 构建与初始化

- 正式环境使用 PostgreSQL。配置 `DATABASE_URL`、`SESSION_SECRET` 与持久化 `UPLOAD_DIR`。数据库应只监听内网或本地。阿里云单机当前用 Unix socket 和操作系统用户 admin 进行 peer 认证。
- 在独立发布目录执行 `npm ci`、`npx prisma generate`、`npm run db:migrate` 和 `npm run build`。生产库使用已提交的 Prisma 迁移。
- 使用 `docker compose` 时，`migrate` 服务会在数据库健康后先执行 Prisma 迁移，成功后应用服务才启动。首次空库仍需单独执行管理员初始化。
- 新建空库时，设置 `CRM_BOOTSTRAP_PHONE`、`CRM_BOOTSTRAP_NAME` 和 `CRM_BOOTSTRAP_PASSWORD` 后执行 `npm run db:bootstrap`，随后清除临时环境变量。已有账号的迁移库直接沿用账号。示例数据只在隔离测试库初始化。
- 将 `PDF_FONT_PATH` 和 `CONFIRM_FONT_PATH` 指向服务账号可读的中文字体文件，并分别验证对账 PDF 和确认单 PNG。通过 systemd 管理业务服务，Next.js 绑定本地端口，Nginx 负责公网入口。

## 从 SQLite 一次性迁移

1. 用 SQLite 在线备份 API 生成一致性副本，执行 `PRAGMA quick_check`。切换时先暂停旧服务写入，再制作最终副本。
2. 显式创建 UTF8 空 PostgreSQL 库，例如 `createdb --template=template0 --encoding=UTF8 --locale=C NEW_DB`。对该库运行 `npm run db:migrate`。安装 Python 3 和 `psycopg[binary]`，设置 `PGHOST`、`PGPORT`、`PGUSER`、`PGPASSWORD`、`PGDATABASE` 指向该库，再执行 `python3 scripts/import-sqlite-postgres.py /path/snapshot.db`。脚本在事务中导入，检查行数、外键、自增序列，转换旧实验执行主体并按目标列精度核对金额；完成后再用 `--verify-only` 逐表逐行复核。
3. 执行 `node_modules/.bin/tsx scripts/import-public-catalog.ts`，补齐三项独立发布的官网内容。核对客户、订单、实验、库存、报价及附件关联。保留旧数据库和上传目录。

## 回归、切换与回滚

阿里云原有 SQLite 服务的一次性切换脚本为 `CRM_CUTOVER_DATABASE=NEW_DB bash scripts/cutover-aliyun.sh`。它以当前线上 SQLite 为源，需在确认正式数据来源、通过备份恢复演练并完成业务验收后使用。脚本会暂停公网写操作、创建最终备份、迁移数据、切换服务并验证入口。

- 使用独立 PostgreSQL 库设置 `TEST_DATABASE_URL`，数据库名须以 `_test` 结尾。执行 `npm run test:db`、`npm run test:server` 与 `npm run test:e2e`。单元测试使用 `npm run test:unit`。
- 切换前记录旧版本目录、systemd 配置、Nginx 配置和备份位置。暂停公网写入，切换 systemd 工作目录与环境，验证健康接口、官网、登录与主要业务页面，再恢复公网写入。
- 解除写入暂停前如有阻断故障，恢复旧 systemd 配置和目录，让旧 SQLite 恢复服务。已经接收新版写入后若需回滚，先停写，保存 PostgreSQL 和附件，然后核对并回填切换后产生的业务记录。由业务负责人确认数据核对后恢复对外写入。
- 公网 HTTP 用于公开页面。员工登录优先使用本机 SSH 转发，正式对外使用 HTTPS。

## 数据库和附件恢复

- 暂停写入以建立一致的恢复点，设置 `PGDATABASE` 和 `UPLOAD_DIR`，执行 `bash scripts/backup-release.sh /backup/root`。备份应另存至服务器之外并验证可读性。
- 创建新的空数据库并选定一个不存在的附件目录。设置新的 `PGDATABASE` 和 `UPLOAD_DIR`，执行 `bash scripts/restore-release.sh /backup/release`。对恢复后的库运行关键表行数检查、附件内容校验和应用冒烟，再决定是否切换。
- 用户报告错误时记录页面显示的错误编号、发生时间和页面。使用 `journalctl -u garment-crm` 检索该编号，结合结构化事件中的路由和请求方法排查。
