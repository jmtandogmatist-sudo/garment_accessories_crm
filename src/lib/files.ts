import "server-only";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { db } from "./db";
import { createOssStorageAdapter, readOssConfigFromEnv } from "./oss";

/** 附件存放目录：默认 system/uploads，可用 UPLOAD_DIR 环境变量改 */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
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

/**
 * 对象存储抽象接口：默认本地磁盘实现，后续接入阿里云 OSS / S3 时只需实现该接口并通过 STORAGE_DRIVER 切换。
 */
export interface StorageAdapter {
  readonly driver: string;
  put(key: string, data: Buffer, mime?: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

class LocalStorageAdapter implements StorageAdapter {
  readonly driver = "local";

  resolve(key: string) {
    const full = path.resolve(UPLOAD_DIR, key);
    if (!full.startsWith(UPLOAD_DIR + path.sep)) throw new Error("bad key");
    return full;
  }

  async put(key: string, data: Buffer) {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }

  async get(key: string) {
    return fs.readFile(this.resolve(key));
  }

  async remove(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }
}

const localAdapter = new LocalStorageAdapter();
let cachedOssAdapter: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (process.env.STORAGE_DRIVER === "oss") {
    if (!cachedOssAdapter) cachedOssAdapter = createOssStorageAdapter(readOssConfigFromEnv());
    return cachedOssAdapter;
  }
  return localAdapter;
}

export async function saveFile(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  const key = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}${ext}`;
  await getStorage().put(key, Buffer.from(await file.arrayBuffer()), file.type);
  return key;
}

export function filePath(key: string) {
  return localAdapter.resolve(key);
}

export async function readFileBytes(key: string) {
  return getStorage().get(key);
}

export async function removeFile(key: string) {
  await getStorage().remove(key);
}

export const isImage = (mime: string) => mime.startsWith("image/");
