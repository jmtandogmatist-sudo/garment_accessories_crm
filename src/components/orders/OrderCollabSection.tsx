import Link from "next/link";
import Attachments from "@/components/Attachments";
import { ExportCheck } from "@/components/ExportPicker";
import { OrderExperimentsCard } from "@/components/OrderExperiments";
import { OrderTabPanel } from "@/components/orders/OrderWorkspaceShell";
import { addFollowUp } from "@/actions/orders";
import { fmtDateTime } from "@/lib/dates";
import { issueColor } from "@/lib/issues";

export interface FollowUpRow {
  id: number;
  createdAt: Date;
  content: string;
  isSystem: boolean;
  user: { name: string } | null;
}

export interface OrderIssueRow {
  id: number;
  no: string;
  title: string;
  status: string;
}

interface OrderCollabSectionProps {
  orderId: number;
  customerId: number;
  followUps: FollowUpRow[];
  issues: OrderIssueRow[];
}

export function OrderCollabSection({
  orderId,
  customerId,
  followUps,
  issues,
}: OrderCollabSectionProps) {
  return (
    <OrderTabPanel tab="collab">
      <section className="card relative" aria-label="跟进记录">
        <ExportCheck k="followups" />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="card-title mb-0">跟进记录</h3>
          <span className="font-mono text-xs text-muted tabular-nums">
            共 {followUps.length} 条记录
          </span>
        </div>

        <form action={addFollowUp.bind(null, orderId)} className="no-print mb-3.5 flex gap-2">
          <input
            name="content"
            className="input"
            placeholder="如：供应商说后天出货，已同步告知客户"
          />
          <button className="btn btn-primary shrink-0">添加</button>
        </form>

        {followUps.length > 0 ? (
          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 text-[13px]">
            {followUps.map((f) => (
              <li
                key={f.id}
                className={`rounded-md px-3 py-1.5 ${
                  f.isSystem
                    ? "bg-canvas/75 text-muted"
                    : "border border-border-subtle bg-surface-ice/45 text-ink"
                }`}
              >
                <span className="sub mr-2 font-mono tabular-nums">{fmtDateTime(f.createdAt)}</span>
                <span className="font-medium">{f.user?.name ?? "系统"}</span>：{f.content}
              </li>
            ))}
          </ul>
        ) : (
          <p className="sub">暂无跟进记录。</p>
        )}
      </section>

      <OrderExperimentsCard orderId={orderId} customerId={customerId} prefix={<ExportCheck k="experiments" />} />

      <Attachments
        ownerType="order"
        ownerId={orderId}
        back={`/orders/${orderId}`}
        title="附件（客户确认截图、签收单、现场照片）"
        defaultKind="确认截图"
        prefix={<ExportCheck k="attachments" />}
      />

      <section className="card relative" aria-label="生产问题">
        <ExportCheck k="issues" />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="card-title mb-0">生产问题（{issues.length}）</h3>
          <Link href={`/issues/new?order=${orderId}`} className="no-print btn btn-sm">
            + 登记生产问题
          </Link>
        </div>
        {issues.length > 0 && (
          <ul className="mb-2.5 space-y-1.5 text-[13px]">
            {issues.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-canvas/50 px-3 py-2">
                <Link href={`/issues/${x.id}`} className="link font-medium">
                  <span className="font-mono">{x.no}</span> {x.title}
                </Link>
                <span className={`badge ${issueColor[x.status]}`}>{x.status}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="sub">
          工厂用胶出问题时在这里登记，会自动关联这张订单的客户、工厂、型号、方案和实验。
        </p>
      </section>
    </OrderTabPanel>
  );
}
