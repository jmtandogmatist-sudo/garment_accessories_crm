import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import ImportForm from "@/components/ImportForm";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  await requireCostPage();
  const { supplier } = await searchParams;
  const suppliers = await db.supplier.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true } });
  return (
    <div className="space-y-2">
      <div className="sub"><Link href="/products" className="link">产品价格</Link> / 导入报价单</div>
      <h1 className="text-xl font-semibold">导入报价单</h1>
      <p className="sub">供应商发来新报价单时，在这里上传，系统会对比现有价格，列出新增和调价，确认后再写入。</p>
      <ImportForm suppliers={suppliers} defaultSupplier={supplier} />
    </div>
  );
}
