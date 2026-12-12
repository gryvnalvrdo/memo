import type {
  AppSetting,
  ApprovalLog,
  Memo,
  MemoApprover,
  MemoAttachment,
  Notification,
} from "@prisma/client";

export interface SerializedMemoApprover {
  id?: string;
  step: number;
  title: string;
  name?: string;
  email: string;
  approvedAt: string | null;
}

export interface SerializedAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface SerializedLog {
  id: string;
  step: number | null;
  actorName: string;
  actorEmail: string | null;
  action: string;
  note: string | null;
  createdAt: string;
}

export interface SerializedMemoRow {
  id: string;
  nomorSurat: string;
  cluster: string;
  tanggalSurat: string;
  suratDitujukan: string;
  suratDari: string;
  perihalSurat: string;
  totalBiaya: string;
  status: string;
  currentApprovalStep?: number;
  lastRevisionNote: string | null;
  lastRevisionBy: string | null;
  updatedAt: string;
}

export interface SerializedMemo {
  id: string;
  sequenceNumber: number;
  nomorSurat: string;
  divisi: string;
  cluster: string;
  tanggalSurat: string;
  bulanSurat: number;
  tahunSurat: number;
  ditujukanUnit: string;
  ditujukanScope: string;
  suratDitujukan: string;
  dariUnit: string;
  dariScope: string;
  suratDari: string;
  perihalSurat: string;
  pengantar: string;
  kategoriBiaya: string;
  totalBiaya: string;
  isiTujuan: string;
  closingText: string | null;
  status: string;
  currentApprovalStep: number;
  revisionCount: number;
  lastRevisionNote: string | null;
  lastRevisionBy: string | null;
  approver1Title: string;
  approver1Email: string;
  approver1ApprovedAt: string | null;
  approver2Title: string;
  approver2Email: string;
  approver2ApprovedAt: string | null;
  approver3Title: string | null;
  approver3Email: string | null;
  approver3ApprovedAt: string | null;
  approvers: SerializedMemoApprover[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  attachments: SerializedAttachment[];
  logs?: SerializedLog[];
}

export function serializeMemoRow(memo: {
  id: bigint;
  nomorSurat: string;
  cluster: string;
  tanggalSurat: Date;
  suratDitujukan: string;
  suratDari: string;
  perihalSurat: string;
  totalBiaya: { toString(): string };
  status: string;
  currentApprovalStep?: number;
  lastRevisionNote: string | null;
  lastRevisionBy: string | null;
  updatedAt: Date;
}): SerializedMemoRow {
  return {
    id: memo.id.toString(),
    nomorSurat: memo.nomorSurat,
    cluster: memo.cluster,
    tanggalSurat: memo.tanggalSurat.toISOString().slice(0, 10),
    suratDitujukan: memo.suratDitujukan,
    suratDari: memo.suratDari,
    perihalSurat: memo.perihalSurat,
    totalBiaya: memo.totalBiaya.toString(),
    status: memo.status,
    currentApprovalStep: memo.currentApprovalStep ?? 0,
    lastRevisionNote: memo.lastRevisionNote,
    lastRevisionBy: memo.lastRevisionBy,
    updatedAt: memo.updatedAt.toISOString(),
  };
}

export function serializeAttachment(
  att: Pick<MemoAttachment, "id" | "fileName" | "mimeType" | "fileSize" | "createdAt">
): SerializedAttachment {
  return {
    id: att.id.toString(),
    fileName: att.fileName,
    mimeType: att.mimeType,
    fileSize: att.fileSize,
    createdAt: att.createdAt.toISOString(),
  };
}

export function serializeLog(log: ApprovalLog): SerializedLog {
  return {
    id: log.id.toString(),
    step: log.step,
    actorName: log.actorName,
    actorEmail: log.actorEmail,
    action: log.action,
    note: log.note,
    createdAt: log.createdAt.toISOString(),
  };
}

export function serializeMemo(
  memo: Memo & {
    approvers?: MemoApprover[];
    attachments?: Array<
      Pick<MemoAttachment, "id" | "fileName" | "mimeType" | "fileSize" | "createdAt">
    >;
    logs?: ApprovalLog[];
  }
): SerializedMemo {
  const serializedApprovers: SerializedMemoApprover[] =
    memo.approvers && memo.approvers.length > 0
      ? [...memo.approvers]
          .sort((a, b) => a.step - b.step)
          .map((a) => ({
            id: a.id.toString(),
            step: a.step,
            title: a.title,
            email: a.email,
            approvedAt: a.approvedAt?.toISOString() ?? null,
          }))
      : [
          ...(memo.approver1Title
            ? [
                {
                  step: 1,
                  title: memo.approver1Title,
                  email: memo.approver1Email,
                  approvedAt: memo.approver1ApprovedAt?.toISOString() ?? null,
                },
              ]
            : []),
          ...(memo.approver2Title
            ? [
                {
                  step: 2,
                  title: memo.approver2Title,
                  email: memo.approver2Email,
                  approvedAt: memo.approver2ApprovedAt?.toISOString() ?? null,
                },
              ]
            : []),
          ...(memo.approver3Title?.trim()
            ? [
                {
                  step: 3,
                  title: memo.approver3Title,
                  email: memo.approver3Email ?? "",
                  approvedAt: memo.approver3ApprovedAt?.toISOString() ?? null,
                },
              ]
            : []),
        ];

  return {
    id: memo.id.toString(),
    sequenceNumber: memo.sequenceNumber,
    nomorSurat: memo.nomorSurat,
    divisi: memo.divisi,
    cluster: memo.cluster,
    tanggalSurat: memo.tanggalSurat.toISOString().slice(0, 10),
    bulanSurat: memo.bulanSurat,
    tahunSurat: memo.tahunSurat,
    ditujukanUnit: memo.ditujukanUnit,
    ditujukanScope: memo.ditujukanScope,
    suratDitujukan: memo.suratDitujukan,
    dariUnit: memo.dariUnit,
    dariScope: memo.dariScope,
    suratDari: memo.suratDari,
    perihalSurat: memo.perihalSurat,
    pengantar: memo.pengantar,
    kategoriBiaya: memo.kategoriBiaya,
    totalBiaya: memo.totalBiaya.toString(),
    isiTujuan: memo.isiTujuan,
    closingText: memo.closingText ?? null,
    status: memo.status,
    currentApprovalStep: memo.currentApprovalStep ?? 0,
    revisionCount: memo.revisionCount,
    lastRevisionNote: memo.lastRevisionNote,
    lastRevisionBy: memo.lastRevisionBy,
    approver1Title: memo.approver1Title,
    approver1Email: memo.approver1Email,
    approver1ApprovedAt: memo.approver1ApprovedAt?.toISOString() ?? null,
    approver2Title: memo.approver2Title,
    approver2Email: memo.approver2Email,
    approver2ApprovedAt: memo.approver2ApprovedAt?.toISOString() ?? null,
    approver3Title: memo.approver3Title,
    approver3Email: memo.approver3Email,
    approver3ApprovedAt: memo.approver3ApprovedAt?.toISOString() ?? null,
    approvers: serializedApprovers,
    createdByName: memo.createdByName,
    createdAt: memo.createdAt.toISOString(),
    updatedAt: memo.updatedAt.toISOString(),
    attachments: (memo.attachments ?? []).map(serializeAttachment),
    ...(memo.logs ? { logs: memo.logs.map(serializeLog) } : {}),
  };
}

export function sanitizeMemoForApprover(memo: SerializedMemo): SerializedMemo {
  return {
    ...memo,
    approver1Email: "",
    approver2Email: "",
    approver3Email: null,
    approvers: memo.approvers?.map((a) => ({
      ...a,
      email: "",
    })),
    logs: undefined,
  };
}

export function serializeSettings(setting: AppSetting) {
  return {
    companyName: setting.companyName,
    memoPrefix: setting.memoPrefix,
    defaultDivision: setting.defaultDivision,
    approver1Title: setting.approver1Title,
    approver1Email: setting.approver1Email,
    approver2Title: setting.approver2Title,
    approver2Email: setting.approver2Email,
    hrdNotificationEmail: setting.hrdNotificationEmail,
    closingText: setting.closingText,
  };
}

export function serializeNotification(n: Notification) {
  return {
    id: n.id.toString(),
    memoId: n.memoId.toString(),
    type: n.type,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  };
}
