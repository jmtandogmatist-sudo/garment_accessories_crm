import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { computeReminders, digestText, getNotifySettings } from "@/lib/reminders";
import { fmtDateTime } from "@/lib/dates";
import { saveNotify, sendTest, sendDigestNow } from "@/actions/notify";

export default async function NotifySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const s = await getNotifySettings();
  const [preview, logs] = await Promise.all([
    computeReminders(),
    db.reminderLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">提醒设置 · 企业微信</h1>
        <p className="sub mt-0.5">
          定时往公司企业微信群发送“今日提醒”汇总；接单超时未制单、订单逾期、生产问题等紧急事件出现时即时推送。
        </p>
      </div>

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <form action={saveNotify} className="card grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="label">企业微信群机器人地址（Webhook）</label>
          <input
            name="webhook"
            className="input font-mono text-xs"
            defaultValue={s.webhook}
            placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=……"
          />
          <p className="sub mt-1">
            获取方式：企业微信群 → 右上角 ··· → 添加群机器人 → 新建 → 复制 Webhook 地址。请妥善保管勿外泄。
          </p>
        </div>
        <div className="md:col-span-2">
          <label className="label">系统网址（选填，填写后推送消息中的单号可直接跳转）</label>
          <input
            name="appUrl"
            className="input font-mono text-xs"
            defaultValue={s.appUrl}
            placeholder="部署后填写，如 https://crm.example.com"
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-[13px] text-[#334155]">
            <input
              type="checkbox"
              name="digestEnabled"
              value="1"
              defaultChecked={s.digestEnabled}
            />
            每天发汇总，时间
          </label>
          <input
            name="digestTime"
            type="time"
            className="input w-32 font-mono tabular-nums"
            defaultValue={s.digestTime}
          />
        </div>
        <label className="flex items-center gap-1.5 text-[13px] text-[#334155]">
          <input
            type="checkbox"
            name="urgentEnabled"
            value="1"
            defaultChecked={s.urgentEnabled}
          />
          紧急情况即时推送（每天 8:00–20:00）
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button className="btn btn-primary">保存</button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <form action={sendTest}>
          <button className="btn" disabled={!s.webhook}>
            发一条测试消息
          </button>
        </form>
        <form action={sendDigestNow}>
          <button className="btn" disabled={!s.webhook}>
            立即发送今日汇总
          </button>
        </form>
        {!s.webhook && <span className="sub">请先填写并保存机器人 Webhook 地址</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">今日汇总预览（群内展示效果）</h3>
          <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs leading-relaxed text-[#334155]">
            {digestText(preview, s.appUrl)}
          </pre>
        </div>
        <div className="card">
          <h3 className="card-title">发送记录（最近 30 条）</h3>
          <ul className="space-y-1.5 text-xs">
            {logs.map((l) => (
              <li key={l.id} className="border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0">
                <span className="sub mr-2 font-mono tabular-nums">{fmtDateTime(l.createdAt)}</span>
                <span className={`badge mr-1.5 ${l.ok ? "b-grn" : "b-red"}`}>
                  {l.ok ? "成功" : "失败"}
                </span>
                <span className="text-[#334155]">
                  {l.kind}：
                  {l.content
                    .split("\n")
                    .find((x) => x.trim() && !x.startsWith("##"))
                    ?.replace(/<[^>]+>|[#>*\[\]]/g, "")
                    .slice(0, 50) ?? ""}
                </span>
                {l.error && <span className="text-[#EF4444]"> · {l.error}</span>}
              </li>
            ))}
            {!logs.length && <li className="sub">还没有发送过</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
