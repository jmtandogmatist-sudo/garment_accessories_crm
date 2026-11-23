import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 容器 / 负载均衡健康检查端点 */
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({
      status: "ok",
      db: "connected",
      latencyMs: Date.now() - started,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const reference = randomUUID();
    console.error("[health] database check failed", { reference, error });
    return Response.json(
      {
        status: "error",
        db: "disconnected",
        reference,
      },
      { status: 503 },
    );
  }
}
