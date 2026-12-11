import { NextResponse, type NextRequest } from "next/server";
import { MemoStatus } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import {
  formatMemoNumber,
  formatSuratParty,
  resolveApproverDisplayName,
} from "@/lib/constants";
import {
  getAppSettingsCached,
  getMasterDataCached,
  invalidateMemosCache,
} from "@/lib/master-data";
import { buildDecimal, parseMemoFormData } from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";

function parseBigIntId(raw: string): bigint | null {
  if (!/^\d+$/.test(raw)) return null;
  try {
    const val = BigInt(raw);
    return val > 0n ? val : null;
  } catch {
    return null;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const { id } = await context.params;
  const memoId = parseBigIntId(id);
  if (!memoId) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }

  const [memo, settings, masterData] = await Promise.all([
    prisma.memo.findUnique({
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
    }),
    getAppSettingsCached(),
    getMasterDataCached(),
  ]);

  if (!memo) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  const serialized = serializeMemo(memo);
  if (serialized.approvers) {
    serialized.approvers = serialized.approvers.map((a) => ({
      ...a,
      name: resolveApproverDisplayName(a, masterData.approvers, memo.cluster),
    }));
  }

  return NextResponse.json(
    {
      memo: serialized,
      settings,
    },
    {
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}

export async function PATCH(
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

  const { id } = await context.params;
  const memoId = parseBigIntId(id);
  if (!memoId) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }

  const existing = await prisma.memo.findUnique({
    where: { id: memoId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (
    existing.status !== MemoStatus.DRAFT &&
    existing.status !== MemoStatus.REVISION_REQUESTED
  ) {
    return NextResponse.json(
      {
        error:
          "Memo hanya dapat diubah ketika berstatus Draf atau Perlu Revisi.",
      },
      { status: 409 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Format form tidak valid." }, { status: 400 });
  }

  const parsedResult = await parseMemoFormData(formData);
  if (!parsedResult.ok) {
    return NextResponse.json({ error: parsedResult.error }, { status: 400 });
  }

  const { data, approvers, attachments, removeAttachment, removeAttachmentIds } =
    parsedResult.payload;

  const settings = await getAppSettingsCached();

  const nomorSurat = formatMemoNumber(
    existing.sequenceNumber,
    settings.memoPrefix,
    data.divisi,
    data.bulanSurat,
    data.tahunSurat
  );
  const suratDitujukan = formatSuratParty(data.ditujukanUnit, data.ditujukanScope);
  const suratDari = formatSuratParty(data.dariUnit, data.dariScope);
  const firstApprover = approvers[0];
  const secondApprover = approvers[1];
  const thirdApprover = approvers[2];

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.memo.updateMany({
        where: {
          id: memoId,
          status: {
            in: [MemoStatus.DRAFT, MemoStatus.REVISION_REQUESTED],
          },
        },
        data: {
          nomorSurat,
          divisi: data.divisi.trim().toUpperCase(),
          cluster: data.cluster,
          tanggalSurat: new Date(`${data.tanggalSurat}T00:00:00.000Z`),
          bulanSurat: data.bulanSurat,
          tahunSurat: data.tahunSurat,
          ditujukanUnit: data.ditujukanUnit.trim(),
          ditujukanScope: data.ditujukanScope,
          suratDitujukan,
          dariUnit: data.dariUnit.trim(),
          dariScope: data.dariScope,
          suratDari,
          perihalSurat: data.perihalSurat,
          pengantar: data.pengantar,
          kategoriBiaya: data.kategoriBiaya,
          totalBiaya: buildDecimal(data.totalBiaya),
          isiTujuan: data.isiTujuan,
          closingText:
            data.closingText || existing.closingText || settings.closingText,
          createdByName: data.createdByName || existing.createdByName,
          approver1Title: firstApprover.title,
          approver1Email: firstApprover.email,
          approver2Title: secondApprover?.title ?? "",
          approver2Email: secondApprover?.email ?? "",
          approver3Title: thirdApprover?.title || null,
          approver3Email: thirdApprover?.email || null,
        },
      });

      if (claim.count !== 1) {
        throw new Error("MEMO_STATUS_CHANGED");
      }

      if (removeAttachment) {
        await tx.memoAttachment.deleteMany({ where: { memoId } });
      } else if (removeAttachmentIds.length > 0) {
        await tx.memoAttachment.deleteMany({
          where: {
            memoId,
            id: { in: removeAttachmentIds },
          },
        });
      }

      const remainingCount = await tx.memoAttachment.count({
        where: { memoId },
      });
      if (remainingCount + attachments.length > 5) {
        throw new Error("TOO_MANY_ATTACHMENTS");
      }

      if (attachments.length > 0) {
        await tx.memoAttachment.createMany({
          data: attachments.map((att) => ({
            memoId,
            fileName: att.fileName,
            mimeType: att.mimeType,
            fileSize: att.fileSize,
            data: new Uint8Array(att.buffer),
          })),
        });
      }

      await tx.memoApprover.deleteMany({ where: { memoId } });
      await tx.memoApprover.createMany({
        data: approvers.map((a) => ({
          memoId,
          step: a.step,
          title: a.title,
          email: a.email,
        })),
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
            "Status memo telah berubah. Hanya memo berstatus Draf atau Perlu Revisi yang dapat diubah.",
        },
        { status: 409 }
      );
    }
    if (err instanceof Error && err.message === "TOO_MANY_ATTACHMENTS") {
      return NextResponse.json(
        { error: "Maksimal 5 berkas lampiran per memo." },
        { status: 400 }
      );
    }
    throw err;
  }

  invalidateMemosCache();

  await recordAuditLog({
    category: "MEMO",
    action: "MEMO_UPDATED",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: updated.nomorSurat,
    summary: `Memperbarui isi memo ${updated.nomorSurat} (${updated.cluster}): ${updated.perihalSurat}`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ memo: serializeMemo(updated) });
}

export async function DELETE(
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

  const { id } = await context.params;
  const memoId = parseBigIntId(id);
  if (!memoId) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }

  const existing = await prisma.memo.findUnique({ where: { id: memoId } });
  if (!existing) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (existing.status !== MemoStatus.DRAFT) {
    return NextResponse.json(
      { error: "Hanya memo berstatus Draf yang dapat dihapus." },
      { status: 409 }
    );
  }

  const deleted = await prisma.memo.deleteMany({
    where: { id: memoId, status: MemoStatus.DRAFT },
  });
  if (deleted.count !== 1) {
    return NextResponse.json(
      { error: "Hanya memo berstatus Draf yang dapat dihapus." },
      { status: 409 }
    );
  }
  invalidateMemosCache();
  await recordAuditLog({
    category: "MEMO",
    action: "MEMO_DELETED",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: existing.nomorSurat,
    summary: `Menghapus draf memo ${existing.nomorSurat}: ${existing.perihalSurat}`,
    ipAddress: getClientIp(request),
  });
  return NextResponse.json({ ok: true });
}
