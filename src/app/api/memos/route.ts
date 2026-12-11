import { after, NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus, Prisma } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { formatMemoNumber, formatSuratParty } from "@/lib/constants";
import { isSmtpConfigured } from "@/lib/email";
import {
  getAppSettingsCached,
  invalidateMemoCounterCache,
  invalidateMemosCache,
} from "@/lib/master-data";
import {
  buildDecimal,
  dispatchStepApprovalEmail,
  issueApprovalToken,
  parseMemoFormData,
  type PreparedStepDispatch,
} from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { serializeMemo, serializeMemoRow } from "@/lib/serializers";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const statusFilter = searchParams.get("status")?.trim() ?? "ALL";
  const clusterFilter = searchParams.get("cluster")?.trim() ?? "ALL";
  const search = (searchParams.get("search")?.trim() ?? "").slice(0, 120);

  const where: Prisma.MemoWhereInput = {};

  if (statusFilter === "NEED_ACTION") {
    where.status = { in: [MemoStatus.REVISION_REQUESTED, MemoStatus.DRAFT] };
  } else if (statusFilter === "IN_PROGRESS") {
    where.status = {
      in: [
        MemoStatus.PENDING_APPROVAL_1,
        MemoStatus.PENDING_APPROVAL_2,
        MemoStatus.PENDING_APPROVAL_3,
        MemoStatus.PENDING_APPROVAL,
      ],
    };
  } else if (statusFilter === "PENDING_APPROVAL_3") {
    where.status = {
      in: [MemoStatus.PENDING_APPROVAL_3, MemoStatus.PENDING_APPROVAL],
    };
  } else if (
    statusFilter !== "ALL" &&
    Object.values(MemoStatus).includes(statusFilter as MemoStatus)
  ) {
    where.status = statusFilter as MemoStatus;
  }

  if (clusterFilter !== "ALL") {
    where.cluster = clusterFilter;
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
      select: {
        id: true,
        nomorSurat: true,
        cluster: true,
        tanggalSurat: true,
        suratDitujukan: true,
        suratDari: true,
        perihalSurat: true,
        totalBiaya: true,
        status: true,
        currentApprovalStep: true,
        lastRevisionNote: true,
        lastRevisionBy: true,
        updatedAt: true,
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 200,
    }),
    prisma.memo.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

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
  const pending3 = countMap.get(MemoStatus.PENDING_APPROVAL_3) ?? 0;
  const pendingMore = countMap.get(MemoStatus.PENDING_APPROVAL) ?? 0;
  const approved = countMap.get(MemoStatus.APPROVED) ?? 0;
  const rejected = countMap.get(MemoStatus.REJECTED) ?? 0;

  return NextResponse.json({
    memos: memos.map(serializeMemoRow),
    counts: {
      total:
        revision +
        draft +
        pending1 +
        pending2 +
        pending3 +
        pendingMore +
        approved +
        rejected,
      needAction: revision + draft,
      revision,
      draft,
      pending1,
      pending2,
      pending3: pending3 + pendingMore,
      approved,
      rejected,
    },
  },
  {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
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
    `memo-create:${user.id.toString()}`,
    30,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak pembuatan memo. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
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

  const { data, approvers, submitNow, attachments } = parsedResult.payload;
  const clientIp = getClientIp(request);

  const settings = await getAppSettingsCached();

  const suratDitujukan = formatSuratParty(data.ditujukanUnit, data.ditujukanScope);
  const suratDari = formatSuratParty(data.dariUnit, data.dariScope);
  const firstApprover = approvers[0];
  const secondApprover = approvers[1];
  const thirdApprover = approvers[2];

  const createdMemo = await prisma.$transaction(async (tx) => {
    const counter = await tx.memoCounter.upsert({
      where: { id: 1 },
      update: { lastNumber: { increment: 1 } },
      create: { id: 1, lastNumber: 1 },
    });

    const agg = await tx.memo.aggregate({
      _max: { sequenceNumber: true },
    });
    const maxExisting = agg._max.sequenceNumber ?? 0;
    let seq = counter.lastNumber;
    if (seq <= maxExisting) {
      seq = maxExisting + 1;
      await tx.memoCounter.update({
        where: { id: 1 },
        data: { lastNumber: seq },
      });
    }
    const nomorSurat = formatMemoNumber(
      seq,
      settings.memoPrefix,
      data.divisi,
      data.bulanSurat,
      data.tahunSurat
    );

    const logsToCreate: Array<{
      step?: number;
      actorName: string;
      actorEmail: string | null;
      action: LogAction;
      note: string;
      ipAddress: string;
    }> = [
      {
        actorName: user.name,
        actorEmail: user.email,
        action: LogAction.CREATED,
        note: `Memo dibuat dengan nomor ${nomorSurat}.`,
        ipAddress: clientIp,
      },
    ];

    if (submitNow) {
      logsToCreate.push({
        step: 1,
        actorName: user.name,
        actorEmail: user.email,
        action: LogAction.SUBMITTED,
        note: `Dikirim untuk persetujuan Atasan 1 (${firstApprover.title}).`,
        ipAddress: clientIp,
      });
    }

    return tx.memo.create({
      data: {
        sequenceNumber: seq,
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
        closingText: data.closingText || settings.closingText,
        status: submitNow ? MemoStatus.PENDING_APPROVAL_1 : MemoStatus.DRAFT,
        currentApprovalStep: submitNow ? 1 : 0,
        approver1Title: firstApprover.title,
        approver1Email: firstApprover.email,
        approver2Title: secondApprover?.title ?? "",
        approver2Email: secondApprover?.email ?? "",
        approver3Title: thirdApprover?.title || null,
        approver3Email: thirdApprover?.email || null,
        createdById: user.id,
        createdByName: data.createdByName || user.name,
        approvers: {
          create: approvers.map((a) => ({
            step: a.step,
            title: a.title,
            email: a.email,
          })),
        },
        ...(attachments.length > 0
          ? {
              attachments: {
                create: attachments.map((att) => ({
                  fileName: att.fileName,
                  mimeType: att.mimeType,
                  fileSize: att.fileSize,
                  data: new Uint8Array(att.buffer),
                })),
              },
            }
          : {}),
        logs: {
          create: logsToCreate,
        },
      },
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
      },
    });
  });

  invalidateMemoCounterCache();
  invalidateMemosCache();

  let preparedDispatch: PreparedStepDispatch | null = null;
  if (submitNow) {
    preparedDispatch = await issueApprovalToken({
      memoId: createdMemo.id,
      step: 1,
      approverEmail: firstApprover.email,
      approverTitle: firstApprover.title,
      companyName: settings.companyName,
    });
  }

  after(async () => {
    await recordAuditLog({
      category: "MEMO",
      action: "MEMO_CREATED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: createdMemo.nomorSurat,
      summary: `Membuat memo (${submitNow ? "langsung diajukan" : "draf"}) untuk cluster ${createdMemo.cluster}: ${createdMemo.perihalSurat}`,
      ipAddress: clientIp,
    });

    if (preparedDispatch) {
      await dispatchStepApprovalEmail(preparedDispatch);
    }
  });

  const smtpReady = isSmtpConfigured();

  return NextResponse.json(
    {
      memo: serializeMemo(createdMemo),
      ...(preparedDispatch
        ? {
            emailResult: smtpReady
              ? { sent: false, skipped: false, queued: true }
              : {
                  sent: false,
                  skipped: true,
                  reason: "SMTP Gmail belum dikonfigurasi di .env.local",
                },
            ...(preparedDispatch.devApprovalUrl
              ? { devApprovalUrl: preparedDispatch.devApprovalUrl }
              : {}),
          }
        : {}),
    },
    { status: 201 }
  );
}
