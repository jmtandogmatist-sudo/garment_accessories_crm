import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { computeReminders, digestText, getNotifySettings } from "@/lib/reminders";
import { fmtDateTime } from "@/lib/dates";
import { saveNotify, sendTest, sendDigestNow } from "@/actions/notify";

export default async function NotifySettingsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireAdminPage();
  const sp = await searchParams;
  const s = await getNotifySettings();
  const [preview, logs] = await Promise.all([computeReminders(), db.reminderLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 })]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">提醒设置 · 企业微信</h1>
        <p className="sub">每天定时往公司企业微信群发一条"今日提醒"汇总；接单超时未制单、订单逾期、生产问题这类紧急情况，出现时马上推送（同一件事只推一次，逾期每天一次）。</p>
      </div>
      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <form action={saveNotify} className="card grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><label className="label">企业微信群机器人地址（Webhook）</label>
          <input name="webhook" className="input font-mono text-[12px]" defaultValue={s.webhook} placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=……" />
          <p className="sub mt-1">获取方法：企业微信群 → 右上角 ··· → 添加群机器人 → 新建 → 复制 Webhook 地址。这个地址相当于群的"钥匙"，不要发给外人。</p></div>
        <div className="md:col-span-2"><label className="label">系统网址（选填，填了消息里的订单号可以点开）</label><input name="appUrl" className="input" defaultValue={s.appUrl} placeholder="部署后填，如 https://crm.你的域名.com" /></div>
        <div className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="digestEnabled" value="1" defaultChecked={s.digestEnabled} />每天发汇总，时间</label><input name="digestTime" type="time" className="input w-32" defaultValue={s.digestTime} /></div>
        <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="urgentEnabled" value="1" defaultChecked={s.urgentEnabled} />紧急情况即时推送（每天 8:00–20:00）</label>
        <div className="md:col-span-2 flex flex-wrap gap-2"><button className="btn btn-primary">保存</button></div>
      </form>
      <div className="flex flex-wrap gap-2">
        <form action={sendTest}><button className="btn" disabled={!s.webhook}>发一条测试消息</button></form>
        <form action={sendDigestNow}><button className="btn" disabled={!s.webhook}>立即发送今日汇总</button></form>
        {!s.webhook && <span className="sub self-center">先填好机器人地址并保存</span>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">今日汇总预览（群里看到的内容）</h3>
          <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-[12px] leading-relaxed">{digestText(preview, s.appUrl)}</pre>
        </div>
        <div className="card">
          <h3 className="card-title">发送记录（最近 30 条）</h3>
          <ul className="space-y-1.5 text-[13px]">
            {logs.map((l) => (
              <li key={l.id}><span className="sub mr-2">{fmtDateTime(l.createdAt)}</span><span className={`badge mr-1 ${l.ok ? "b-grn" : "b-red"}`}>{l.ok ? "成功" : "失败"}</span>{l.kind}：{l.content.split("\n").find((x) => x.trim() && !x.startsWith("##"))?.replace(/<[^>]+>|[#>*\[\]]/g, "").slice(0, 50) ?? ""}{l.error && <span className="text-red-600"> · {l.error}</span>}</li>
            ))}
            {!logs.length && <li className="sub">还没有发送过</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
