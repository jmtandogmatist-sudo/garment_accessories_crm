"use client";
export default function PrintButton({ label = "打印" }: { label?: string }) {
  return <button type="button" className="btn no-print" onClick={() => window.print()}>{label}</button>;
}
