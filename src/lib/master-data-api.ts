import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export const VALID_ENTITIES = [
  "clusters",
  "scopes",
  "cost-categories",
  "units",
  "approvers",
] as const;

export type MasterEntity = (typeof VALID_ENTITIES)[number];

export function parseMasterEntity(raw: string): MasterEntity | null {
  return (VALID_ENTITIES as readonly string[]).includes(raw)
    ? (raw as MasterEntity)
    : null;
}

export function parseBigIntId(raw: string): bigint | null {
  if (!/^\d+$/.test(raw)) return null;
  try {
    const val = BigInt(raw);
    return val > 0n ? val : null;
  } catch {
    return null;
  }
}

export function buildCostCategoryValue(code: string, name: string): string {
  const cleanCode = code.trim();
  const cleanName = name.trim();
  return cleanCode ? `${cleanCode} - ${cleanName}` : cleanName;
}

export async function syncDefaultApproverToSettings(
  tx: Prisma.TransactionClient,
  step: number,
  title: string,
  email: string
) {
  if (step !== 1 && step !== 2) return;
  const data =
    step === 1
      ? { approver1Title: title, approver1Email: email }
      : { approver2Title: title, approver2Email: email };

  await tx.appSetting.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });
}

export function handleMasterDbError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "Data dengan nama atau kode tersebut sudah ada." },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json(
        { error: "Data tidak ditemukan." },
        { status: 404 }
      );
    }
  }
  console.error("Master data operation failed:", error);
  return NextResponse.json(
    { error: "Terjadi kesalahan saat memproses Data Master." },
    { status: 500 }
  );
}
