"use client";

import { useState } from "react";

/** 一键复制链接按钮（带即时反馈） */
export default function CopyLinkButton({ path, label = "复制客户在线确认链接", className = "btn" }: { path: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const url = path.startsWith("http") ? path : `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      window.prompt("请复制以下链接发送给客户：", url);
    }
  };

  return (
    <button type="button" onClick={copy} className={className}>
      {copied ? "✓ 已复制确认链接" : label}
    </button>
  );
}
