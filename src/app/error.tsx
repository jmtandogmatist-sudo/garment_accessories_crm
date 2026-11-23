"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main role="alert" style={{ padding: "2rem", maxWidth: "42rem", margin: "auto" }}>
      <h1>暂时无法完成操作</h1>
      {error.digest && <p>错误编号：<code>{error.digest}</code>。联系支持时请提供此编号和发生时间。</p>}
      <button type="button" onClick={reset}>重试</button>
    </main>
  );
}
