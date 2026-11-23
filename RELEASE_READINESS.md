# 本地稳定版与上线门禁

更新时间：2026-11-23（Asia/Shanghai）

## 当前结论

本地代码已具备可重复启动、迁移、测试、构建和生产模式运行能力。开发库与测试库均使用 PostgreSQL，测试库与日常库物理隔离。

技术门禁结果：

- 单元测试：33 / 33 通过
- 端到端业务回归：178 / 178 通过
- 测试库数据一致性：22 / 22 通过（18 张种子订单；对账和附件由端到端回归覆盖）
- 历史数据迁移：旧 SQLite 逐表逐行核对通过；本地 PostgreSQL 26 张订单、4 张对账单、11 条库存流水、3 条附件记录的 22 项业务规则通过
- 全新空库迁移演练：两条 Prisma 迁移、SQLite 导入及再次逐行核对通过；5 条旧实验执行主体记录已转换为当前公司名称
- ESLint：通过
- TypeScript / Next.js 生产构建：通过
- 生产模式冒烟：健康检查、登录页、官网、产品中心均返回 200
- 官网页已显示公司主体名称，询样表单不再出现测试环境提示
- SheetJS：已使用官方 0.20.3 包，替换 npm registry 的已知漏洞旧版

## 本地启动

本机没有 Docker 或 PostgreSQL 时，先按 `README.md` 配置 `.env` 中的本地连接地址：

```bash
npm install
npm run db:local
```

另开终端：

```bash
npm run db:migrate
npm run dev
```

发布前基础门禁：

```bash
npm run release:check
```

完整 E2E：

```bash
npm run test:db
npm run test:server
# 另开终端
npm run test:e2e
```

## 正式上线时必须注入的真实配置

以下是生产环境和业务资料，部署前必须确认：

- 正式 PostgreSQL `DATABASE_URL`
- 至少 32 字节随机 `SESSION_SECRET`
- 持久化附件目录 `UPLOAD_DIR`
- 公司完整地址、电话、Logo 和 MC 系列供应商全称（主体已改为“北京衣凡达服装贸易有限公司”，地址暂为“北京市朝阳区xxxx”）
- HTTPS 域名、反向代理与 ICP 备案信息（如部署在中国大陆公网）
- 企业微信机器人地址（若启用群提醒）
- 每日数据库及附件备份调度，并至少完成一次恢复演练

旧 SQLite 文件 `prisma/dev.db` 保留未改动；一致性快照保存在 `.local-postgres/sqlite-pre-migration-20261123.db`。本地默认 PostgreSQL 库 `garment_crm` 已切换至逐行核对通过的迁移数据；先前只有一个初始化管理员的空库保留为 `garment_crm_empty_backup`。正式服务器的数据切换仍应按 `DEPLOYMENT.md` 独立备份、核验和演练。

当前金额字段仍使用 Prisma `Float`，价格计算在应用层按分舍入；转换成数据库 `Decimal` 需要独立迁移及实账核对。发布前要用生产数据副本完成该核对。容器构建在本机缺少 Docker，尚未实测；生产环境的 HTTPS、定时备份和恢复演练也尚未实测。

权限观察项：当前任何登录用户都能查看和删除附件，业务角色也可删除尚无业务记录的客户。上线前应由业务负责人确认这一权限范围是否符合实际分工。
