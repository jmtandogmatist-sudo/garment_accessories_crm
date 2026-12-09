"use client";

import { useEffect, useState, type FormEvent } from "react";
import { INQUIRY_TYPES, type InquiryTypeOption } from "./data";
import type { PrefillInquiryDetail } from "./ApplicationSelector";

interface InquiryFormProps {
  action: (formData: FormData) => Promise<void>;
  product?: { slug: string; title: string } | null;
  initialType?: string;
  initialFabric?: string;
  initialUseCase?: string;
  initialExistingModel?: string;
  initialRequirements?: string;
  sent?: string;
  error?: string;
  reference?: string;
  compactHeader?: boolean;
  returnTo?: string;
}

const VALID_TYPE_SET = new Set<string>(INQUIRY_TYPES);

const REQUIREMENT_PRESETS = [
  "耐静水压 ≥ 10,000 mmH₂O",
  "40℃ 机洗 20 次不开胶",
  "剥离强度稳定且无渗胶印",
] as const;

const FABRIC_PRESETS = [
  "含 DWR 强防泼水整理",
  "3L PTFE / PU 微孔膜",
  "氨纶四面弹 / 超轻 20D",
] as const;

const EQUIPMENT_PRESETS = [
  "热风连续压胶机",
  "平板热压机",
  "高频热压机",
] as const;

function appendTag(current: string, tag: string) {
  const trimmed = current.trim();
  if (!trimmed) return tag;
  if (trimmed.includes(tag)) return current;
  return `${trimmed}；${tag}`;
}

export function InquiryForm({
  action,
  product,
  initialType,
  initialFabric,
  initialUseCase,
  initialExistingModel,
  initialRequirements,
  sent,
  error,
  reference,
  compactHeader = false,
  returnTo,
}: InquiryFormProps) {
  const resolvedInitialType =
    initialType && VALID_TYPE_SET.has(initialType)
      ? (initialType as InquiryTypeOption)
      : product
        ? "申请样品"
        : "";

  const hasInitialContext = Boolean(
    product ||
      initialFabric ||
      initialUseCase ||
      initialExistingModel ||
      resolvedInitialType === "面料测试" ||
      resolvedInitialType === "申请样品",
  );

  const [type, setType] = useState<InquiryTypeOption | "">(resolvedInitialType);
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [existingModel, setExistingModel] = useState(initialExistingModel ?? "");
  const [fabric, setFabric] = useState(initialFabric ?? "");
  const [useCase, setUseCase] = useState(initialUseCase ?? "");
  const [processInfo, setProcessInfo] = useState("");
  const [requirements, setRequirements] = useState(initialRequirements ?? "");
  const [advancedOpen, setAdvancedOpen] = useState(hasInitialContext);
  const [clientError, setClientError] = useState<string | null>(null);
  const [prefillBanner, setPrefillBanner] = useState<string | null>(
    hasInitialContext && resolvedInitialType
      ? `已自动带入「${resolvedInitialType}」${initialUseCase ? ` · ${initialUseCase}` : ""}`
      : null,
  );

  useEffect(() => {
    const handlePrefill = (event: Event) => {
      const detail = (event as CustomEvent<PrefillInquiryDetail>).detail;
      if (!detail) return;
      setType(detail.type);
      if (detail.useCase) setUseCase(detail.useCase);
      if (detail.fabric) setFabric(detail.fabric);
      if (detail.existingModel) setExistingModel(detail.existingModel);
      if (detail.processInfo) setProcessInfo(detail.processInfo);
      if (detail.requirements) setRequirements(detail.requirements);
      if (detail.expandAdvanced) setAdvancedOpen(true);
      setClientError(null);
      setPrefillBanner(
        `已带入「${detail.type}」${detail.useCase ? ` · ${detail.useCase}` : ""}`,
      );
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

  const inputClass =
    "w-full rounded-md border border-[#94A3B8]/80 bg-white px-3.5 py-2.5 text-[14.5px] text-[#0F172A] placeholder:text-[#64748B] hover:border-[#64748B] focus:border-[#00A6A6] focus:ring-2 focus:ring-[#00A6A6]/20 focus:outline-none transition-colors";

  return (
    <form
      action={action}
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-xl border border-[#CBD7E0] shadow-sm p-5 sm:p-7 space-y-6"
    >
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#DCE5EB]">
          <div>
            <span className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-[#087F7D]">
              QUICK INQUIRY & LAB REQUEST
            </span>
            <h3 className="text-[19px] font-semibold text-[#0F172A] mt-1">
              30 秒填写核心需求 · 面料与设备参数按需补充
            </h3>
          </div>
          <span className="font-mono text-[12px] font-medium text-[#334155] bg-[#F1F5F9] border border-[#CBD7E0] px-2.5 py-1 rounded">
            * 为必填项
          </span>
        </div>
      )}

      {sent === "1" && (
        <div
          className="rounded-lg border border-[#15803D]/35 bg-[#ECFDF5] px-4 py-3.5 text-[#14532D] text-[14.5px]"
          role="status"
        >
          <div className="font-semibold">需求已成功记录</div>
          <p className="mt-1 text-[14px] leading-[1.65]">
            {reference
              ? `线索建档编号：${reference}。业务与技术对接人员将根据您留下的联系方式与您确认面料或样品细节。`
              : "我们已收到您的线索，业务与技术对接人员将尽快跟进。"}
          </p>
        </div>
      )}

      {(clientError || serverErrorText) && (
        <div
          className="rounded-lg border border-[#B91C1C]/35 bg-[#FEF2F2] px-4 py-3 text-[#991B1B] text-[14px] font-medium"
          role="alert"
        >
          {clientError || serverErrorText}
        </div>
      )}

      {prefillBanner && sent !== "1" && (
        <div className="rounded-md border border-[#00A6A6]/40 bg-[#E6F6F6] px-4 py-2.5 text-[13.5px] font-medium text-[#087F7D] flex items-center justify-between gap-2">
          <span>{prefillBanner}</span>
          <button
            type="button"
            onClick={() => setPrefillBanner(null)}
            className="text-[12.5px] font-semibold underline hover:no-underline cursor-pointer shrink-0"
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
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      {product && (
        <div className="rounded-lg border border-[#087F7D]/30 bg-[#E6F6F6]/75 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[14px]">
          <input type="hidden" name="productSlug" value={product.slug} />
          <span className="text-[#12304A]">
            当前绑定产品：<strong className="font-semibold">{product.title}</strong>
          </span>
          <span className="font-mono text-[12px] font-medium text-[#087F7D]">已关联公开档案</span>
        </div>
      )}

      {/* 分组 01：基础需求与联系方式 */}
      <div className="rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5EB] pb-2.5">
          <span className="font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-[#12304A]">
            01 · 需求类型与联系人（必填）
          </span>
          <span className="text-[12.5px] text-[#526472]">用于建档与技术跟进回复</span>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label htmlFor="inquiry-type-select" className="text-[14px] font-semibold text-[#0F172A]">
              需求类型 <span className="text-[#B91C1C]">*</span>
            </label>
            <span className="text-[12.5px] text-[#526472]">点选卡片或从下拉框切换</span>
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
                  className={`px-3.5 py-2 rounded-md text-[13.5px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#12304A] border-[#12304A] text-white shadow-xs"
                      : "bg-white border-[#94A3B8]/80 text-[#334155] hover:border-[#00A6A6] hover:text-[#0F172A]"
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
            className={inputClass}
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
            <span className="block text-[14px] font-semibold text-[#0F172A]">
              公司 / 工厂名称 <span className="text-[#B91C1C]">*</span>
            </span>
            <input
              name="company"
              required
              maxLength={100}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="例如：XX 户外制衣厂"
              className={inputClass}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[14px] font-semibold text-[#0F172A]">
              联系人 <span className="text-[#B91C1C]">*</span>
            </span>
            <input
              name="contact"
              required
              maxLength={50}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="您的称呼 / 职务"
              className={inputClass}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[14px] font-semibold text-[#0F172A]">
              联系电话 <span className="text-[#B91C1C]">*</span>
            </span>
            <input
              name="phone"
              required
              maxLength={30}
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="手机或微信同号"
              className={`${inputClass} font-mono`}
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="block text-[14px] font-semibold text-[#0F172A]">
              需求说明与目标水洗 / 水压标准 <span className="text-[#B91C1C]">*</span>
            </span>
            <textarea
              name="requirements"
              required
              maxLength={2000}
              rows={4}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="例如：3L 冲锋衣拼缝需耐静水压 ≥ 10,000 mmH₂O，40℃ 机洗 20 次不开胶；或已有参考宽幅厚度想找替代并寄样试压。"
              className={`${inputClass} leading-[1.65]`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[12px] font-medium text-[#526472] mr-1">快捷填入指标：</span>
            {REQUIREMENT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRequirements((prev) => appendTag(prev, preset))}
                className="rounded border border-[#CBD7E0] bg-white hover:border-[#00A6A6] hover:text-[#087F7D] px-2.5 py-1 text-[12px] font-medium text-[#334155] transition-colors cursor-pointer"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 分组 02：所有选填参数常驻 DOM 保证标准表单与 E2E 一致提交 */}
      <details
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="rounded-lg border border-[#CBD7E0] bg-[#F8FAFC]"
      >
        <summary className="cursor-pointer select-none px-4 sm:px-5 py-3.5 text-[14px] font-semibold text-[#12304A] flex items-center justify-between gap-3 hover:bg-[#EEF4F7] rounded-lg transition-colors">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-[#087F7D]">
              02 ·
            </span>
            <span>面料成分、涂层防泼水与压烫设备参数（选填 · 加速精准配样）</span>
          </div>
          <span className="font-mono text-[12px] font-semibold text-[#087F7D] shrink-0 whitespace-nowrap">
            {advancedOpen ? "收起 ▲" : "展开 5 项 ▼"}
          </span>
        </summary>

        <div className="px-4 sm:px-5 pb-5 pt-4 space-y-5 border-t border-[#DCE5EB]">
          {/* 面料与涂层块 */}
          <div className="rounded-lg border border-[#DCE5EB] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#087F7D]">
                面料与表面处理
              </span>
              <span className="text-[12px] text-[#526472]">直接决定胶膜激活温度与润湿选型</span>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                面料成分、底布膜层与涂层 / 防泼水情况
              </span>
              <input
                name="fabric"
                maxLength={300}
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                placeholder="例如：40D 尼龙三层复合（PTFE 膜）+ C0 无氟 DWR 防泼水"
                className={inputClass}
              />
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-[#526472] mr-1">常见整理：</span>
              {FABRIC_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFabric((prev) => appendTag(prev, preset))}
                  className="rounded border border-[#DCE5EB] bg-[#F8FAFC] hover:border-[#00A6A6] hover:text-[#087F7D] px-2.5 py-1 text-[12px] font-medium text-[#334155] transition-colors cursor-pointer"
                >
                  + {preset}
                </button>
              ))}
            </div>

            <label className="block space-y-1.5 pt-1">
              <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                成衣品类与具体部位
              </span>
              <input
                name="useCase"
                maxLength={300}
                value={useCase}
                onChange={(e) => setUseCase(e.target.value)}
                placeholder="例如：冲锋衣肩缝与 T 字台阶 / 无痕门襟 / 胸袋拉链饰面"
                className={inputClass}
              />
            </label>
          </div>

          {/* 设备与参考型号块 */}
          <div className="rounded-lg border border-[#DCE5EB] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#087F7D]">
                压烫设备与参考规格
              </span>
              <span className="text-[12px] text-[#526472]">便于对齐产线温/速/压窗口</span>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                压烫设备类型与现有工艺参数
              </span>
              <input
                name="processInfo"
                maxLength={500}
                value={processInfo}
                onChange={(e) => setProcessInfo(e.target.value)}
                placeholder="例如：热风连续压胶机（20mm 平口喷嘴），370°C / 4.8 m/min / 2.8 kgf"
                className={inputClass}
              />
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-[#526472] mr-1">设备类型：</span>
              {EQUIPMENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setProcessInfo((prev) => appendTag(prev, preset))}
                  className="rounded border border-[#DCE5EB] bg-[#F8FAFC] hover:border-[#00A6A6] hover:text-[#087F7D] px-2.5 py-1 text-[12px] font-medium text-[#334155] transition-colors cursor-pointer"
                >
                  + {preset}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-1">
              <label className="block space-y-1.5">
                <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                  已有参考型号或规格（选填）
                </span>
                <input
                  name="existingModel"
                  maxLength={100}
                  value={existingModel}
                  onChange={(e) => setExistingModel(e.target.value)}
                  placeholder="例如：参考宽幅 20mm / 厚度 0.30mm 哑光黑或平替需求"
                  className={`${inputClass} font-mono`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                  工作邮箱（用于接收参数卡）
                </span>
                <input
                  name="email"
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="接收电子物性表或 EX 实测参数卡"
                  className={inputClass}
                />
              </label>
            </div>
          </div>
        </div>
      </details>

      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="submit"
          className="shrink-0 whitespace-nowrap inline-flex items-center justify-center min-h-[46px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition-colors cursor-pointer"
        >
          提交验证 / 申请样品 →
        </button>
        <p className="text-[13px] leading-[1.6] text-[#475569]">
          暂不直接在线传输附件；提交后由跟单与实验团队联系确认寄样或样图细节。
        </p>
      </div>
    </form>
  );
}
