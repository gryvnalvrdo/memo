import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function buildResilientDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl);
    const isPooler =
      parsed.hostname.includes("pooler.supabase.com") ||
      parsed.searchParams.get("pgbouncer") === "true";
    if (!isPooler) return rawUrl;

    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", "5");
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    if (!parsed.searchParams.has("connect_timeout")) {
      parsed.searchParams.set("connect_timeout", "15");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const resolvedUrl = buildResilientDatabaseUrl(process.env.DATABASE_URL);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedUrl ? { datasources: { db: { url: resolvedUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    transactionOptions: {
      maxWait: 10000,
      timeout: 25000,
    },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

const TRANSIENT_CODES = new Set(["P1001", "P1002", "P1017", "P2024"]);

function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { code?: string; message?: string };
  if (errObj.code && TRANSIENT_CODES.has(errObj.code)) return true;
  const msg = String(errObj.message ?? "");
  return (
    msg.includes("Can't reach database server") ||
    msg.includes("Connection closed") ||
    msg.includes("Server has closed the connection") ||
    msg.includes("Engine is not yet connected") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT")
  );
}

export async function withDbRetry<T>(
  fn: () => Promise<T>,
  retries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < retries && isTransientDbError(error)) {
        await new Promise((resolve) =>
          setTimeout(resolve, 300 * (attempt + 1))
        );
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}
