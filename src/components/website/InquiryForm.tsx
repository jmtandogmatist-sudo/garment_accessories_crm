"use client";

import { useEffect, useState, type FormEvent } from "react";
import { INQUIRY_TYPES, type InquiryTypeOption } from "./data";
import type { PrefillInquiryDetail } from "./ApplicationSelector";

interface InquiryFormProps {
  action: (formData: FormData) => Promise<void>;
  product?: { slug: string; title: string } | null;
  initialType?: string;
  sent?: string;
  error?: string;
  reference?: string;
  compactHeader?: boolean;
}

const VALID_TYPE_SET = new Set<string>(INQUIRY_TYPES);

export function InquiryForm({
  action,
  product,
  initialType,
  sent,
  error,
  reference,
  compactHeader = false,
}: InquiryFormProps) {
  const resolvedInitialType =
    initialType && VALID_TYPE_SET.has(initialType)
      ? (initialType as InquiryTypeOption)
      : product
        ? "申请样品"
        : "";

  const [type, setType] = useState<InquiryTypeOption | "">(resolvedInitialType);
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [existingModel, setExistingModel] = useState("");
  const [fabric, setFabric] = useState("");
  const [useCase, setUseCase] = useState("");
  const [processInfo, setProcessInfo] = useState("");
  const [requirements, setRequirements] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(product));
  const [clientError, setClientError] = useState<string | null>(null);
  const [prefillBanner, setPrefillBanner] = useState<string | null>(null);

  useEffect(() => {
    const handlePrefill = (event: Event) => {
      const detail = (event as CustomEvent<PrefillInquiryDetail>).detail;
      if (!detail) return;
      setType(detail.type);
      if (detail.useCase) setUseCase(detail.useCase);
      if (detail.fabric) setFabric(detail.fabric);
      if (detail.expandAdvanced) setAdvancedOpen(true);
      setClientError(null);
      setPrefillBanner(`已带入「${detail.type}」${detail.useCase ? ` · ${detail.useCase}` : ""}`);
    };
    window.addEventListener("yifanda:prefill-inquiry", handlePrefill);
    return () => window.removeEventListener("yifanda:prefill-inquiry", handlePrefill);
  }, []);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    if (!type || !company.trim() || !contact.trim() || !phone.trim() || !requirements.trim()) {
      e.preventDefault();
      setClientError("请补全加星号必填项：需求类型、公司名称、联系人、联系电话与需求说明。");
      return;
    }
    setClientError(null);
  };

  const serverErrorText =
    error === "rate"
      ? "提交过于频繁，请稍后再试。"
      : error === "product"
        ? "该产品暂不可指定询样，您仍可选择需求类型提交通用咨询。"
        : error
          ? "请完整填写需求类型、公司名称、联系人、电话和需求说明。"
          : null;

  return (
    <form
      action={action}
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm p-5 sm:p-7 space-y-5"
    >
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EEF4F7]">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F7D] font-semibold">
              QUICK INQUIRY & LAB REQUEST
            </span>
            <h3 className="text-[18px] font-bold text-[#0F172A] mt-0.5">
              30 秒填写核心需求 · 工程细节按需展开
            </h3>
          </div>
          <span className="font-mono text-[12px] text-[#526472] bg-[#F7F9FB] border border-[#DCE5EB] px-2.5 py-1 rounded">
            * 为必填项
          </span>
        </div>
      )}

      {sent === "1" && (
        <div
          className="rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-4 py-3.5 text-[#14532D] text-[14px]"
          role="status"
        >
          <div className="font-bold">需求已成功记录</div>
          <p className="mt-0.5 text-[13.5px]">
            {reference
              ? `线索建档编号：${reference}。业务与技术对接人员将根据您留下的联系方式与您确认面料或样品细节。`
              : "我们已收到您的线索，业务与技术对接人员将尽快跟进。"}
          </p>
        </div>
      )}

      {(clientError || serverErrorText) && (
        <div
          className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-[#991B1B] text-[13.5px] font-medium"
          role="alert"
        >
          {clientError || serverErrorText}
        </div>
      )}

      {prefillBanner && sent !== "1" && (
        <div className="rounded-md border border-[#00A6A6]/35 bg-[#E6F6F6] px-3.5 py-2 text-[13px] font-medium text-[#087F7D] flex items-center justify-between gap-2">
          <span>{prefillBanner}</span>
          <button
            type="button"
            onClick={() => setPrefillBanner(null)}
            className="text-[12px] underline hover:no-underline cursor-pointer"
          >
            收起提示
          </button>
        </div>
      )}

      {/* 蜜罐防垃圾字段：对视觉与辅助工具隐藏 */}
      <div className="sr-only" aria-hidden="true">
        <label>
          网站
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {product && (
        <div className="rounded-lg border border-[#087F7D]/25 bg-[#E6F6F6]/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          <input type="hidden" name="productSlug" value={product.slug} />
          <span className="text-[#12304A]">
            当前绑定产品：<strong className="font-bold">{product.title}</strong>
          </span>
          <span className="font-mono text-[12px] text-[#087F7D]">{product.slug}</span>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <label htmlFor="inquiry-type-select" className="text-[13.5px] font-semibold text-[#0F172A]">
            需求类型 <span className="text-[#B91C1C]">*</span>
          </label>
          <span className="text-[12px] text-[#526472]">点击快速切换，也可下拉选择</span>
        </div>
        <div className="flex flex-wrap gap-2 mb-2.5">
          {INQUIRY_TYPES.map((option) => {
            const active = type === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setType(option);
                  setClientError(null);
                }}
                className={`px-3 py-1.5 rounded-md text-[13px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#12304A] border-[#12304A] text-white"
                    : "bg-[#F7F9FB] border-[#CBD7E0] text-[#334155] hover:border-[#00A6A6] hover:text-[#0F172A]"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
        <select
          id="inquiry-type-select"
          name="type"
          required
          value={type}
          onChange={(e) => {
            setType(e.target.value as InquiryTypeOption | "");
            setClientError(null);
          }}
          className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[14px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
        >
          <option value="" disabled>
            请选择需求类型
          </option>
          {INQUIRY_TYPES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="block text-[13.5px] font-semibold text-[#0F172A]">
            公司 / 工厂名称 <span className="text-[#B91C1C]">*</span>
          </span>
          <input
            name="company"
            required
            maxLength={100}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="例如：XX 户外制衣"
            className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[14px] text-[#0F172A] placeholder:text-[#7D93A8] focus:border-[#00A6A6] focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="block text-[13.5px] font-semibold text-[#0F172A]">
            联系人 <span className="text-[#B91C1C]">*</span>
          </span>
          <input
            name="contact"
            required
            maxLength={50}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="怎么称呼您"
            className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[14px] text-[#0F172A] placeholder:text-[#7D93A8] focus:border-[#00A6A6] focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="block text-[13.5px] font-semibold text-[#0F172A]">
            联系电话 <span className="text-[#B91C1C]">*</span>
          </span>
          <input
            name="phone"
            required
            maxLength={30}
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="手机或座机"
            className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[14px] font-mono text-[#0F172A] placeholder:text-[#7D93A8] focus:border-[#00A6A6] focus:outline-none"
          />
        </label>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-[13.5px] font-semibold text-[#0F172A]">
          需求说明与目标性能 <span className="text-[#B91C1C]">*</span>
        </span>
        <textarea
          name="requirements"
          required
          maxLength={2000}
          rows={4}
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
          placeholder="例如：2.5L 冲锋衣拼缝压胶需耐静水压与多次水洗；或已有参考宽幅/克重想找替代并寄样试压。"
          className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] placeholder:text-[#7D93A8] focus:border-[#00A6A6] focus:outline-none"
        />
      </label>

      {/* 所有选填参数常驻 DOM 保证标准表单与 E2E 一致提交，同时默认收起避免首屏表单过载 */}
      <details
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="rounded-lg border border-[#DCE5EB] bg-[#F7F9FB]/80"
      >
        <summary className="cursor-pointer select-none px-4 py-3 text-[13.5px] font-semibold text-[#12304A] flex items-center justify-between gap-3 hover:bg-[#EEF4F7]/70 rounded-lg transition-colors">
          <span>补充面料、参考型号与产线工艺参数（选填 · 有助于直接配样）</span>
          <span className="font-mono text-[11.5px] text-[#087F7D] shrink-0 whitespace-nowrap">
            {advancedOpen ? "收起 ▲" : "展开 5 项 ▼"}
          </span>
        </summary>
        <div className="px-4 pb-4 pt-2 grid gap-4 sm:grid-cols-2 border-t border-[#DCE5EB]">
          <label className="block space-y-1.5">
            <span className="block text-[13px] font-medium text-[#334155]">工作邮箱（选填）</span>
            <input
              name="email"
              type="email"
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="用于接收电子资料或测试记录"
              className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[13px] font-medium text-[#334155]">已有型号或参考样（选填）</span>
            <input
              name="existingModel"
              maxLength={100}
              value={existingModel}
              onChange={(e) => setExistingModel(e.target.value)}
              placeholder="现有胶条型号、宽度、厚度或平替意向"
              className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-[13px] font-medium text-[#334155]">面料成分与涂层信息（选填）</span>
            <input
              name="fabric"
              maxLength={300}
              value={fabric}
              onChange={(e) => setFabric(e.target.value)}
              placeholder="如：尼龙塔丝隆 3L / PU 亲水膜 / 带防泼水 DWR"
              className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[13px] font-medium text-[#334155]">成衣品类与部位（选填）</span>
            <input
              name="useCase"
              maxLength={300}
              value={useCase}
              onChange={(e) => setUseCase(e.target.value)}
              placeholder="如：冲锋衣拼缝、无痕门襟、胸袋拉链"
              className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[13px] font-medium text-[#334155]">现有设备与工艺条件（选填）</span>
            <input
              name="processInfo"
              maxLength={500}
              value={processInfo}
              onChange={(e) => setProcessInfo(e.target.value)}
              placeholder="热风机台、喷嘴温度、车速及压轮压力"
              className="w-full rounded-md border border-[#CBD7E0] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] focus:border-[#00A6A6] focus:outline-none"
            />
          </label>
        </div>
      </details>

      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="submit"
          className="shrink-0 whitespace-nowrap inline-flex items-center justify-center rounded-md bg-[#087F7D] hover:bg-[#066765] px-6 py-3 text-[14.5px] font-bold text-white shadow-sm transition-colors cursor-pointer"
        >
          提交验证 / 申请样品 →
        </button>
        <p className="text-[12.5px] text-[#526472]">
          暂不直接在线传输附件；提交后由跟单与实验团队联系确认寄样或样图细节。
        </p>
      </div>
    </form>
  );
}
