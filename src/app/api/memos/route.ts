import { NextResponse, type NextRequest } from "next/server";
import { Cluster, LogAction, MemoScope, MemoStatus, Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { formatMemoNumber, formatSuratParty } from "@/lib/constants";
import {
  buildDecimal,
  issueStepTokenAndDispatchEmail,
  parseMemoFormData,
} from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { getClientIp, verifySameOrigin } from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const statusFilter = searchParams.get("status")?.trim() ?? "ALL";
  const clusterFilter = searchParams.get("cluster")?.trim() ?? "ALL";
  const search = searchParams.get("search")?.trim() ?? "";

  const where: Prisma.MemoWhereInput = {};

  if (statusFilter === "NEED_ACTION") {
    where.status = { in: [MemoStatus.REVISION_REQUESTED, MemoStatus.DRAFT] };
  } else if (statusFilter === "IN_PROGRESS") {
    where.status = {
      in: [MemoStatus.PENDING_APPROVAL_1, MemoStatus.PENDING_APPROVAL_2],
    };
  } else if (
    statusFilter !== "ALL" &&
    Object.values(MemoStatus).includes(statusFilter as MemoStatus)
  ) {
    where.status = statusFilter as MemoStatus;
  }

  if (
    clusterFilter !== "ALL" &&
    Object.values(Cluster).includes(clusterFilter as Cluster)
  ) {
    where.cluster = clusterFilter as Cluster;
  }

  if (search) {
    where.OR = [
      { nomorSurat: { contains: search, mode: "insensitive" } },
      { perihalSurat: { contains: search, mode: "insensitive" } },
      { suratDitujukan: { contains: search, mode: "insensitive" } },
      { kategoriBiaya: { contains: search, mode: "insensitive" } },
    ];
  }

  const [memos, groupedCounts] = await Promise.all([
    prisma.memo.findMany({
      where,
      include: {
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
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 200,
    }),
    prisma.memo.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  // Prioritize REVISION_REQUESTED memos at the top of the list
  memos.sort((a, b) => {
    const aRev = a.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
    const bRev = b.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
    if (aRev !== bRev) return aRev - bRev;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  const countMap = new Map<MemoStatus, number>();
  for (const row of groupedCounts) {
    countMap.set(row.status, row._count._all);
  }

  const revision = countMap.get(MemoStatus.REVISION_REQUESTED) ?? 0;
  const draft = countMap.get(MemoStatus.DRAFT) ?? 0;
  const pending1 = countMap.get(MemoStatus.PENDING_APPROVAL_1) ?? 0;
  const pending2 = countMap.get(MemoStatus.PENDING_APPROVAL_2) ?? 0;
  const approved = countMap.get(MemoStatus.APPROVED) ?? 0;
  const rejected = countMap.get(MemoStatus.REJECTED) ?? 0;

  return NextResponse.json({
    memos: memos.map((memo) => serializeMemo(memo)),
    counts: {
      total: revision + draft + pending1 + pending2 + approved + rejected,
      needAction: revision + draft,
      revision,
      draft,
      pending1,
      pending2,
      approved,
      rejected,
    },
  });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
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

  const { data, submitNow, attachment } = parsedResult.payload;
  const clientIp = getClientIp(request);

  const settings = await prisma.appSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  const suratDitujukan = formatSuratParty(data.ditujukanUnit, data.ditujukanScope);
  const suratDari = formatSuratParty(data.dariUnit, data.dariScope);

  const createdMemo = await prisma.$transaction(async (tx) => {
    const counter = await tx.memoCounter.upsert({
      where: { id: 1 },
      update: { lastNumber: { increment: 1 } },
      create: { id: 1, lastNumber: 1 },
    });

    const seq = counter.lastNumber;
    const nomorSurat = formatMemoNumber(
      seq,
      settings.memoPrefix,
      data.divisi,
      data.bulanSurat,
      data.tahunSurat
    );

    const memo = await tx.memo.create({
      data: {
        sequenceNumber: seq,
        nomorSurat,
        divisi: data.divisi.trim().toUpperCase(),
        cluster: data.cluster as Cluster,
        tanggalSurat: new Date(`${data.tanggalSurat}T00:00:00.000Z`),
        bulanSurat: data.bulanSurat,
        tahunSurat: data.tahunSurat,
        ditujukanUnit: data.ditujukanUnit.trim(),
        ditujukanScope: data.ditujukanScope as MemoScope,
        suratDitujukan,
        dariUnit: data.dariUnit.trim(),
        dariScope: data.dariScope as MemoScope,
        suratDari,
        perihalSurat: data.perihalSurat,
        pengantar: data.pengantar,
        kategoriBiaya: data.kategoriBiaya,
        totalBiaya: buildDecimal(data.totalBiaya),
        isiTujuan: data.isiTujuan,
        status: submitNow ? MemoStatus.PENDING_APPROVAL_1 : MemoStatus.DRAFT,
        approver1Title: data.approver1Title,
        approver1Email: data.approver1Email,
        approver2Title: data.approver2Title,
        approver2Email: data.approver2Email,
        createdById: user.id,
        createdByName: user.name,
      },
      include: {
        attachments: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            fileSize: true,
            createdAt: true,
          },
        },
      },
    });

    if (attachment) {
      await tx.memoAttachment.create({
        data: {
          memoId: memo.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          fileSize: attachment.fileSize,
          data: new Uint8Array(attachment.buffer),
        },
      });
    }

    await tx.approvalLog.create({
      data: {
        memoId: memo.id,
        actorName: user.name,
        actorEmail: user.email,
        action: LogAction.CREATED,
        note: `Memo dibuat dengan nomor ${nomorSurat}.`,
        ipAddress: clientIp,
      },
    });

    if (submitNow) {
      await tx.approvalLog.create({
        data: {
          memoId: memo.id,
          step: 1,
          actorName: user.name,
          actorEmail: user.email,
          action: LogAction.SUBMITTED,
          note: `Dikirim untuk persetujuan Atasan 1 (${data.approver1Title}).`,
          ipAddress: clientIp,
        },
      });
    }

    return tx.memo.findUniqueOrThrow({
      where: { id: memo.id },
      include: {
        attachments: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            fileSize: true,
            createdAt: true,
          },
        },
      },
    });
  });

  let dispatchInfo: Awaited<ReturnType<typeof issueStepTokenAndDispatchEmail>> | null =
    null;

  if (submitNow) {
    dispatchInfo = await issueStepTokenAndDispatchEmail({
      memoId: createdMemo.id,
      step: 1,
      approverEmail: createdMemo.approver1Email,
      approverTitle: createdMemo.approver1Title,
      companyName: settings.companyName,
    });
  }

  return NextResponse.json(
    {
      memo: serializeMemo(createdMemo),
      ...(dispatchInfo
        ? {
            emailResult: dispatchInfo.emailResult,
            ...(dispatchInfo.devApprovalUrl
              ? { devApprovalUrl: dispatchInfo.devApprovalUrl }
              : {}),
          }
        : {}),
    },
    { status: 201 }
  );
}
