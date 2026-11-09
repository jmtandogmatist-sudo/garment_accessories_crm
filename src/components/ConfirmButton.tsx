"use client";
/** 提交前弹出确认框的按钮（用于删除、作废等操作） */
export default function ConfirmButton({ message, className = "btn", children }: { message: string; className?: string; children: React.ReactNode }) {
  return (
    <button className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
