import "server-only";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { db } from "./db";

/** 附件存放目录：默认 system/uploads，可用 UPLOAD_DIR 环境变量改 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
export const MAX_SIZE = 20 * 1024 * 1024; // 单个文件 20MB
export const OWNER_TYPES = ["experiment", "order", "issue"] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];
export const KINDS = ["照片", "测试报告", "确认截图", "签收单", "其他"];

const ALLOWED = /\.(jpe?g|png|gif|webp|heic|pdf|docx?|xlsx?|pptx?|txt|csv|zip|mp4|mov)$/i;

export function isAllowed(name: string) {
  return ALLOWED.test(name);
}

export async function ownerExists(type: string, id: number) {
  if (type === "experiment") return !!(await db.experiment.findUnique({ where: { id } }));
  if (type === "order") return !!(await db.order.findUnique({ where: { id } }));
  if (type === "issue") return !!(await db.issue.findUnique({ where: { id } }));
  return false;
}

export async function saveFile(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  const key = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}${ext}`;
  const full = path.join(UPLOAD_DIR, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, Buffer.from(await file.arrayBuffer()));
  return key;
}

export function filePath(key: string) {
  const full = path.join(UPLOAD_DIR, key);
  if (!full.startsWith(path.resolve(UPLOAD_DIR))) throw new Error("bad key");
  return full;
}

export async function removeFile(key: string) {
  await fs.rm(filePath(key), { force: true });
}

export const isImage = (mime: string) => mime.startsWith("image/");
