/**
 * 服务器启动时开一个定时器：每分钟检查一次要不要发企业微信提醒。
 * （部署成多台服务器时，改成只在一台上运行，或换成系统的定时任务）
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DISABLE_REMINDERS === "1") return;
  const g = globalThis as unknown as { __reminderTimer?: NodeJS.Timeout };
  if (g.__reminderTimer) return;
  const { runScheduledReminders } = await import("./lib/reminders");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runScheduledReminders();
    } catch (e) {
      console.error("[提醒] 定时检查出错", e);
    } finally {
      running = false;
    }
  };
  g.__reminderTimer = setInterval(tick, 60 * 1000);
  setTimeout(tick, 15 * 1000);
}

export const onRequestError: import("next").Instrumentation.onRequestError = (error, request, context) => {
  console.error(JSON.stringify({
    event: "request_error",
    reference: typeof error === "object" && error !== null && "digest" in error ? error.digest : undefined,
    method: request.method,
    route: context.routePath,
    type: context.routeType,
    timestamp: new Date().toISOString(),
  }));
};
