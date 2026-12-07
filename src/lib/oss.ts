import crypto from "crypto";

export interface OssConfig {
  bucket: string;
  endpoint: string; // e.g. oss-cn-beijing.aliyuncs.com or oss-cn-hongkong-internal.aliyuncs.com
  accessKeyId: string;
  accessKeySecret: string;
  prefix?: string;
  secure?: boolean;
}

/** 规范化对象键，防止路径穿越和多余斜杠 */
export function normalizeOssKey(key: string, prefix = ""): string {
  const cleanPart = (value: string) =>
    value
      .replace(/\\/g, "/")
      .split("/")
      .filter((seg) => {
        if (!seg || seg === ".") return false;
        if (seg === "..") throw new Error("invalid storage key");
        return true;
      })
      .join("/");
  const base = cleanPart(prefix);
  const rel = cleanPart(key);
  if (!rel) throw new Error("empty storage key");
  return base ? `${base}/${rel}` : rel;
}

export function encodeOssObjectPath(objectKey: string): string {
  return objectKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** 生成阿里云 OSS REST API v1 签名（HMAC-SHA1） */
export function signOssRequest(params: {
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  bucket: string;
  objectKey: string;
  date: string;
  contentType?: string;
  accessKeyId: string;
  accessKeySecret: string;
}): string {
  const canonicalResource = `/${params.bucket}/${params.objectKey}`;
  const stringToSign = [
    params.method,
    "", // Content-MD5
    params.contentType ?? "",
    params.date,
    canonicalResource,
  ].join("\n");
  const signature = crypto
    .createHmac("sha1", params.accessKeySecret)
    .update(stringToSign, "utf8")
    .digest("base64");
  return `OSS ${params.accessKeyId}:${signature}`;
}

export function buildOssUrl(config: Pick<OssConfig, "bucket" | "endpoint" | "secure">, objectKey: string): string {
  const scheme = config.secure === false ? "http" : "https";
  const cleanEndpoint = config.endpoint.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  return `${scheme}://${config.bucket}.${cleanEndpoint}/${encodeOssObjectPath(objectKey)}`;
}

export function readOssConfigFromEnv(env: Record<string, string | undefined> = process.env): OssConfig {
  const bucket = env.OSS_BUCKET?.trim();
  const accessKeyId = env.OSS_ACCESS_KEY_ID?.trim();
  const accessKeySecret = env.OSS_ACCESS_KEY_SECRET?.trim();
  const rawEndpoint = env.OSS_ENDPOINT?.trim() || (env.OSS_REGION?.trim() ? `oss-${env.OSS_REGION.trim()}.aliyuncs.com` : "");
  if (!bucket || !rawEndpoint || !accessKeyId || !accessKeySecret) {
    throw new Error("STORAGE_DRIVER=oss 需要配置 OSS_BUCKET、OSS_ENDPOINT（或 OSS_REGION）、OSS_ACCESS_KEY_ID 和 OSS_ACCESS_KEY_SECRET");
  }
  const secure = env.OSS_SECURE === "0" || env.OSS_SECURE === "false" ? false : !rawEndpoint.startsWith("http://");
  return {
    bucket,
    endpoint: rawEndpoint.replace(/^https?:\/\//i, "").replace(/\/+$/, ""),
    accessKeyId,
    accessKeySecret,
    prefix: env.OSS_PREFIX?.trim() || "",
    secure,
  };
}

export function createOssStorageAdapter(config: OssConfig) {
  const request = async (method: "GET" | "PUT" | "DELETE", key: string, body?: Buffer, mime?: string) => {
    const objectKey = normalizeOssKey(key, config.prefix);
    const date = new Date().toUTCString();
    const contentType = method === "PUT" ? mime || "application/octet-stream" : "";
    const authorization = signOssRequest({
      method,
      bucket: config.bucket,
      objectKey,
      date,
      contentType,
      accessKeyId: config.accessKeyId,
      accessKeySecret: config.accessKeySecret,
    });
    const headers: Record<string, string> = { Date: date, Authorization: authorization };
    if (contentType) headers["Content-Type"] = contentType;
    const response = await fetch(buildOssUrl(config, objectKey), {
      method,
      headers,
      body: body ? new Uint8Array(body) : undefined,
    });
    if (!response.ok) {
      if (method === "DELETE" && response.status === 404) return response;
      const text = await response.text().catch(() => "");
      throw new Error(`OSS ${method} ${objectKey} failed (${response.status}): ${text.slice(0, 200)}`);
    }
    return response;
  };

  return {
    driver: "oss" as const,
    async put(key: string, data: Buffer, mime?: string) {
      await request("PUT", key, data, mime);
    },
    async get(key: string) {
      const res = await request("GET", key);
      return Buffer.from(await res.arrayBuffer());
    },
    async remove(key: string) {
      await request("DELETE", key);
    },
  };
}
