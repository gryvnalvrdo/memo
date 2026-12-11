import { NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { isPendingApprovalStatus } from "@/lib/constants";
import { invalidateMemosCache } from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";
import { withdrawMemoSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const limit = checkRateLimit(
    `memo-withdraw:${user.id.toString()}`,
    20,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak penarikan memo. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }
  const memoId = BigInt(id);

  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const parsed = withdrawMemoSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data penarikan tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.memo.findUnique({ where: { id: memoId } });
  if (!existing) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (!isPendingApprovalStatus(existing.status)) {
    return NextResponse.json(
      {
        error:
          "Hanya memo yang sedang menunggu persetujuan atasan yang dapat ditarik ke draf.",
      },
      { status: 409 }
    );
  }

  const reason = parsed.data.reason.trim();
  const clientIp = getClientIp(request);
  const now = new Date();

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.memo.updateMany({
        where: {
          id: memoId,
          status: {
            in: [
              MemoStatus.PENDING_APPROVAL_1,
              MemoStatus.PENDING_APPROVAL_2,
              MemoStatus.PENDING_APPROVAL_3,
            ],
          },
        },
        data: {
          status: MemoStatus.DRAFT,
          currentApprovalStep: 0,
          approver1ApprovedAt: null,
          approver2ApprovedAt: null,
          approver3ApprovedAt: null,
        },
      });

      if (claim.count !== 1) {
        throw new Error("MEMO_STATUS_CHANGED");
      }

      await tx.approvalToken.updateMany({
        where: {
          memoId,
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.approvalLog.create({
        data: {
          memoId,
          actorName: user.name,
          actorEmail: user.email,
          action: LogAction.WITHDRAWN,
          note: reason || "Pengiriman memo ditarik kembali ke draf oleh HRD.",
          ipAddress: clientIp,
        },
      });

      await tx.memoApprover.updateMany({
        where: { memoId },
        data: { approvedAt: null },
      });

      return tx.memo.findUniqueOrThrow({
        where: { id: memoId },
        include: {
          approvers: {
            orderBy: { step: "asc" },
          },
          attachments: {
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          },
          logs: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MEMO_STATUS_CHANGED") {
      return NextResponse.json(
        {
          error:
            "Status memo telah berubah. Hanya memo yang menunggu persetujuan yang dapat ditarik ke draf.",
        },
        { status: 409 }
      );
    }
    throw err;
  }

  invalidateMemosCache();

  await recordAuditLog({
    category: "MEMO",
    action: "MEMO_WITHDRAWN",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: updated.nomorSurat,
    summary: reason
      ? `Menarik memo ${updated.nomorSurat} kembali ke draf: ${reason}`
      : `Menarik memo ${updated.nomorSurat} kembali ke draf.`,
    ipAddress: clientIp,
  });

  return NextResponse.json({ memo: serializeMemo(updated) });
}
