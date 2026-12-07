# 衣凡达双机生产运维与应急手册（Operations Runbook）

## 一、双机架构拓扑（ICP 备案过渡期 → 备案后切换）

| 节点 | 阿里云 ECS | 地域 / 规格 | 当前角色 |
|---|---|---|---|
| **香港节点（`garment-crm-hk`）** | `47.82.91.148` | 香港 `cn-hongkong-c`（2C2G + 2G Swap） | **当前对外主站**（`https://preview.yifanda.cc`，免备案），承载官网 + 登录后台 + PostgreSQL 主库 + 附件存储 |
| **北京节点（`garment-crm-cloud`）** | `47.95.113.239` | 北京 `cn-beijing-e`（2C4G + 2G Swap） | **生产热备 / 异地备份库 / 外部监控哨兵**；已运行同版本 PostgreSQL 生产环境，待 `yifanda.cc` 完成 ICP 备案后接管国内主站 |

统一目录规范（两台服务器完全一致）：
- 发布版本目录：`/opt/garment-crm-releases/<timestamp>-<sha>`
- 当前生效软链：`/opt/garment-crm-current`
- 环境变量文件：`/etc/garment-crm/prod.env`（`600`，`admin:admin`）
- 持久化附件目录：`/opt/garment-crm-data/uploads`
- 中文字体路径：`/usr/local/share/fonts/NotoSansCJKsc-Regular.otf`
- 备份目录：`/var/backups/garment-crm/local`（本机）、`/var/backups/garment-crm/from-hk`（北京机拉取的香港异地备份）

---

## 二、自动化定时任务（systemd timers）

### 香港主站（`47.82.91.148`）
- `garment-crm.service`：Next.js 生产服务（`127.0.0.1:3000`）
- `garment-crm-backup.timer`：每日 `03:00 CST` 执行 `scripts/backup-daily.sh`（PostgreSQL custom dump + `uploads.tar.gz` + `SHA256SUMS`，本机保留 7 天）
- `yifanda-preview-cert-renew.timer`：Let's Encrypt 证书自动续期

### 北京灾备与监控机（`47.95.113.239`）
- `garment-crm.service`：最新 PostgreSQL 生产就绪服务（`127.0.0.1:3000`）
- `garment-crm-backup.timer`：每日 `03:10 CST` 备份北京本机库（保留 14 天）
- `garment-crm-offsite-pull.timer`：每日 `03:30 CST` 从香港机拉取加密备份至 `/var/backups/garment-crm/from-hk`（保留 30 天，采用 Pull 模式防主站受损时删除历史备份）
- `garment-crm-restore-drill.timer`：每周日 `04:00 CST` 自动抽取最新香港备份恢复至临时 UTF8 库并校验核心表与附件完整性，校验后自动清理临时库
- `garment-crm-monitor.timer`：每 5 分钟检查 `https://preview.yifanda.cc` 的 `/api/health`、`/website`（含 `/login` 入口）、`/login`、TLS 证书剩余天数、异地备份新鲜度与磁盘水位

常用排查命令：
```bash
systemctl status garment-crm
journalctl -u garment-crm -n 100 --no-pager
journalctl -u garment-crm-monitor -n 30 --no-pager
systemctl list-timers 'garment-crm-*'
```

---

## 三、待 `yifanda.cc` 完成 ICP 备案后切换北京为主站（5 分钟 SOP）

1. 在香港机暂停对外写入并做最终快照：`sudo systemctl start garment-crm-backup.service`
2. 在北京机立即拉取最新香港快照：`sudo systemctl start garment-crm-offsite-pull.service`
3. 在北京机将最新香港快照恢复到全新的 UTF8 库（如 `garment_crm_yifanda_prod`）与新附件目录，验证核心表行数和附件 SHA-256。
4. 更新北京机 `/etc/garment-crm/prod.env` 中的 `DATABASE_URL`、`UPLOAD_DIR` 并重启 `garment-crm`。
5. 在阿里云 DNS 将 `yifanda.cc` 的 `A` 记录指向 `47.95.113.239`，启用北京机 `/etc/nginx/conf.d/yifanda-cc.conf`（由 `/etc/nginx/snippets/yifanda-https-ready.conf.template` 启用），`sudo nginx -t && sudo systemctl reload nginx`。
6. 验证 `https://yifanda.cc/api/health`、`https://yifanda.cc/website`、`https://yifanda.cc/login` 全部返回 `200` 后，将双机备份方向改为“香港机拉取北京机”。

---

## 四、1 分钟接入阿里云 OSS（附件存储 & 异地归档）

### 1. 开启 OSS 附件存储
在 `/etc/garment-crm/prod.env` 补充以下变量并执行 `sudo systemctl restart garment-crm`：
```env
STORAGE_DRIVER="oss"
OSS_BUCKET="your-private-bucket"
OSS_ENDPOINT="oss-cn-hongkong.aliyuncs.com"
OSS_ACCESS_KEY_ID="你的RAM子账号AK"
OSS_ACCESS_KEY_SECRET="你的RAM子账号SK"
OSS_PREFIX="crm-uploads"
```
> 注意：Bucket 必须设置为 **私有读写**，应用继续通过服务端鉴权接口 `/api/files/[id]` 控制访问。

### 2. 开启 OSS 备份归档
安装 `ossutil` 并配置 RAM 凭证后，在 `/etc/garment-crm/backup.env` 添加：
```env
OSS_BACKUP_URI="oss://your-backup-bucket/garment-crm-backups"
```

---

## 五、GitHub Actions CI/CD 启用配置

- **CI 门禁**（`.github/workflows/ci.yml`）：推送或 PR 到 `main` 自动生效，无需额外配置密钥。
- **自动推送镜像到阿里云 ACR**：在 GitHub 仓库 Settings → Secrets 添加 `ACR_REGISTRY`、`ACR_USERNAME`、`ACR_PASSWORD`（可选 `ACR_REPOSITORY`）。
- **一键部署到香港 / 北京 ECS**（`.github/workflows/deploy.yml`）：添加 `ECS_HK_HOST`、`ECS_HK_SSH_KEY`（及可选 `ECS_BJ_HOST`、`ECS_BJ_SSH_KEY`），之后可在 Actions 页面手动选择目标环境一键发布或通过打 `v*.*.*` Tag 触发。

---

## 六、故障应急回滚

```bash
# 查看历史版本
ls -lt /opt/garment-crm-releases
# 切回上一版本并重启
ln -sfn /opt/garment-crm-releases/<previous-release> /opt/garment-crm-current
sudo systemctl restart garment-crm
curl -fsS http://127.0.0.1:3000/api/health
```
