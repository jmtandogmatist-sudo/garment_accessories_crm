"use client";

import { useState } from "react";

export default function CopyTextButton({
  text,
  label = "复制",
  className = "",
}: {
  readonly text: string;
  readonly label?: string;
  readonly className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`${label} ${text}`}
      aria-label={`${label} ${text}`}
      className={`inline-flex h-5 cursor-pointer items-center rounded px-1 text-[11px] text-slate-400 transition-colors hover:bg-[#E0F2FE] hover:text-[#0284C7] ${className}`}
    >
      {copied ? (
        <span className="font-medium text-[#10B981]">已复制</span>
      ) : (
        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
    </button>
  );
}
