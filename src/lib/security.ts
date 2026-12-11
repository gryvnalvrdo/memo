import crypto from "crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function getSessionSecretBytes(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error(
      "SESSION_SECRET environment variable is missing or shorter than 32 characters."
    );
  }
  return new TextEncoder().encode(secret.trim());
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeFilename(name: string): string {
  const baseName = name.split(/[/\\]/).pop() ?? "lampiran";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "lampiran";
  return cleaned.slice(0, 120);
}

export interface FileValidationResult {
  ok: true;
  fileName: string;
  mimeType: "application/pdf" | "image/png" | "image/jpeg";
  fileSize: number;
}

export interface FileValidationError {
  ok: false;
  error: string;
}

export function validateUploadedFile(
  buffer: Buffer,
  declaredMimeType: string,
  originalName: string
): FileValidationResult | FileValidationError {
  if (buffer.byteLength === 0) {
    return { ok: false, error: "File lampiran kosong." };
  }
  if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
    return {
      ok: false,
      error: "Ukuran file lampiran melebihi batas maksimal 5 MB.",
    };
  }

  const isPdf =
    buffer.byteLength >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isPng =
    buffer.byteLength >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isJpeg =
    buffer.byteLength >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  let detectedMime: FileValidationResult["mimeType"] | null = null;
  if (isPdf) detectedMime = "application/pdf";
  else if (isPng) detectedMime = "image/png";
  else if (isJpeg) detectedMime = "image/jpeg";

  if (!detectedMime) {
    return {
      ok: false,
      error: "Format lampiran tidak valid. Hanya file PDF, PNG, atau JPG yang diizinkan.",
    };
  }

  if (
    declaredMimeType &&
    declaredMimeType !== "application/octet-stream" &&
    declaredMimeType !== detectedMime &&
    !(declaredMimeType === "image/jpg" && detectedMime === "image/jpeg")
  ) {
    return {
      ok: false,
      error: "Tipe file lampiran tidak sesuai dengan isi file.",
    };
  }

  return {
    ok: true,
    fileName: sanitizeFilename(originalName),
    mimeType: detectedMime,
    fileSize: buffer.byteLength,
  };
}

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = rateBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  rateBuckets.set(key, bucket);

  if (rateBuckets.size > 5000) {
    for (const [entryKey, entryBucket] of rateBuckets.entries()) {
      const fresh = entryBucket.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) rateBuckets.delete(entryKey);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export async function checkRateLimitPersistent(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const safeKey = key.slice(0, 180);
  const nextReset = new Date(Date.now() + windowMs);

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
      VALUES (${safeKey}, 1, ${nextReset})
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" <= NOW() THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" <= NOW() THEN EXCLUDED."resetAt"
          ELSE "RateLimitBucket"."resetAt"
        END
      RETURNING "count", "resetAt"
    `;

    // Pembersihan berkala agar tabel tidak menumpuk
    if (Math.random() < 0.02) {
      void prisma
        .$executeRaw`DELETE FROM "RateLimitBucket" WHERE "resetAt" < NOW()`
        .catch(() => {});
    }

    const row = rows[0];
    if (!row) {
      return { allowed: true, retryAfterSec: 0 };
    }

    if (row.count > maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((new Date(row.resetAt).getTime() - Date.now()) / 1000)
      );
      return { allowed: false, retryAfterSec };
    }

    return { allowed: true, retryAfterSec: 0 };
  } catch {
    return checkRateLimit(safeKey, maxRequests, windowMs);
  }
}

export function getClientIp(request: NextRequest | Request): string {
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "unknown";
}

export function verifySameOrigin(request: NextRequest | Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      return originUrl.host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      return refererUrl.host === host;
    } catch {
      return false;
    }
  }

  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "same-site" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  return true;
}

export function signAttachmentAccess(attachmentId: bigint, memoId: bigint): string {
  return crypto
    .createHmac("sha256", getSessionSecretBytes())
    .update(`attachment:${attachmentId.toString()}:${memoId.toString()}`)
    .digest("base64url");
}

export function verifyAttachmentAccess(
  attachmentId: bigint,
  memoId: bigint,
  sig: string
): boolean {
  if (!sig) return false;
  try {
    const expected = signAttachmentAccess(attachmentId, memoId);
    const expectedBuf = Buffer.from(expected, "utf8");
    const providedBuf = Buffer.from(sig, "utf8");
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  } catch {
    return false;
  }
}

export function buildSignedAttachmentUrl(
  baseUrl: string,
  attachmentId: bigint,
  memoId: bigint,
  options?: { view?: boolean }
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const sig = signAttachmentAccess(attachmentId, memoId);
  const viewSuffix = options?.view ? "&view=1" : "";
  return `${cleanBase}/api/attachments/${attachmentId.toString()}?sig=${encodeURIComponent(sig)}${viewSuffix}`;
}
