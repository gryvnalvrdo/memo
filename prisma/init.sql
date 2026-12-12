-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'HRD');

-- CreateEnum
CREATE TYPE "MemoStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL_1', 'PENDING_APPROVAL_2', 'PENDING_APPROVAL_3', 'PENDING_APPROVAL', 'REVISION_REQUESTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LogAction" AS ENUM ('CREATED', 'SUBMITTED', 'RESUBMITTED', 'APPROVED', 'REVISION_REQUESTED', 'REJECTED', 'WITHDRAWN', 'REMINDER_SENT', 'EMAIL_SENT', 'EMAIL_FAILED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('APPROVED_STEP_1', 'APPROVED_STEP_2', 'APPROVED_STEP', 'APPROVED_FINAL', 'REVISION_REQUESTED', 'REJECTED');

-- CreateTable
CREATE TABLE "User" (
    "id" BIGSERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'HRD',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "resetAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "companyName" TEXT NOT NULL DEFAULT 'PT Global Megaputra Mandiri',
    "memoPrefix" TEXT NOT NULL DEFAULT 'MI-GMM',
    "defaultDivision" TEXT NOT NULL DEFAULT 'HRD',
    "approver1Title" TEXT NOT NULL DEFAULT 'SPV HRGA HO',
    "approver1Email" TEXT NOT NULL DEFAULT '',
    "approver2Title" TEXT NOT NULL DEFAULT 'Manager HRGA',
    "approver2Email" TEXT NOT NULL DEFAULT '',
    "hrdNotificationEmail" TEXT NOT NULL DEFAULT '',
    "closingText" TEXT NOT NULL DEFAULT 'Apabila di kemudian hari ternyata terdapat kekeliruan dalam Memo Internal ini, maka akan diadakan pembetulan sebagaimana mestinya. Demikian yang dapat saya sampaikan, akan persetujuannya diucapkan terima kasih.',
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoCounter" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MemoCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterCluster" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MasterCluster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterScope" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MasterScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterCostCategory" (
    "id" BIGSERIAL NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MasterCostCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterUnit" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'ALL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MasterUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterApprover" (
    "id" BIGSERIAL NOT NULL,
    "step" INTEGER NOT NULL,
    "clusterName" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MasterApprover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Memo" (
    "id" BIGSERIAL NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "nomorSurat" TEXT NOT NULL,
    "divisi" TEXT NOT NULL,
    "cluster" TEXT NOT NULL,
    "tanggalSurat" DATE NOT NULL,
    "bulanSurat" INTEGER NOT NULL,
    "tahunSurat" INTEGER NOT NULL,
    "ditujukanUnit" TEXT NOT NULL,
    "ditujukanScope" TEXT NOT NULL,
    "suratDitujukan" TEXT NOT NULL,
    "dariUnit" TEXT NOT NULL,
    "dariScope" TEXT NOT NULL,
    "suratDari" TEXT NOT NULL,
    "perihalSurat" TEXT NOT NULL,
    "pengantar" TEXT NOT NULL,
    "kategoriBiaya" TEXT NOT NULL,
    "totalBiaya" DECIMAL(14,2) NOT NULL,
    "isiTujuan" TEXT NOT NULL,
    "closingText" TEXT,
    "status" "MemoStatus" NOT NULL DEFAULT 'DRAFT',
    "currentApprovalStep" INTEGER NOT NULL DEFAULT 0,
    "revisionCount" INTEGER NOT NULL DEFAULT 0,
    "lastRevisionNote" TEXT,
    "lastRevisionBy" TEXT,
    "approver1Title" TEXT NOT NULL,
    "approver1Email" TEXT NOT NULL,
    "approver1ApprovedAt" TIMESTAMPTZ(6),
    "approver2Title" TEXT NOT NULL,
    "approver2Email" TEXT NOT NULL,
    "approver2ApprovedAt" TIMESTAMPTZ(6),
    "approver3Title" TEXT,
    "approver3Email" TEXT,
    "approver3ApprovedAt" TIMESTAMPTZ(6),
    "createdById" BIGINT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Memo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoAttachment" (
    "id" BIGSERIAL NOT NULL,
    "memoId" BIGINT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemoAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalToken" (
    "id" BIGSERIAL NOT NULL,
    "memoId" BIGINT NOT NULL,
    "step" INTEGER NOT NULL,
    "approverEmail" TEXT NOT NULL,
    "approverTitle" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalLog" (
    "id" BIGSERIAL NOT NULL,
    "memoId" BIGINT NOT NULL,
    "step" INTEGER,
    "actorName" TEXT NOT NULL,
    "actorEmail" TEXT,
    "action" "LogAction" NOT NULL,
    "note" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" BIGSERIAL NOT NULL,
    "memoId" BIGINT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "category" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" BIGINT,
    "actorName" TEXT NOT NULL,
    "actorEmail" TEXT,
    "actorRole" TEXT,
    "targetLabel" TEXT,
    "summary" TEXT NOT NULL,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoApprover" (
    "id" BIGSERIAL NOT NULL,
    "memoId" BIGINT NOT NULL,
    "step" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "approvedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemoApprover_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");

-- CreateIndex
CREATE UNIQUE INDEX "MasterCluster_name_key" ON "MasterCluster"("name");

-- CreateIndex
CREATE INDEX "MasterCluster_isActive_sortOrder_idx" ON "MasterCluster"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "MasterScope_name_key" ON "MasterScope"("name");

-- CreateIndex
CREATE INDEX "MasterScope_isActive_sortOrder_idx" ON "MasterScope"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "MasterCostCategory_value_key" ON "MasterCostCategory"("value");

-- CreateIndex
CREATE INDEX "MasterCostCategory_isActive_sortOrder_idx" ON "MasterCostCategory"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "MasterUnit_name_key" ON "MasterUnit"("name");

-- CreateIndex
CREATE INDEX "MasterUnit_isActive_sortOrder_idx" ON "MasterUnit"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "MasterApprover_clusterName_step_isActive_sortOrder_idx" ON "MasterApprover"("clusterName", "step", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Memo_sequenceNumber_key" ON "Memo"("sequenceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Memo_nomorSurat_key" ON "Memo"("nomorSurat");

-- CreateIndex
CREATE INDEX "Memo_status_updatedAt_idx" ON "Memo"("status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "Memo_cluster_idx" ON "Memo"("cluster");

-- CreateIndex
CREATE INDEX "Memo_createdById_idx" ON "Memo"("createdById");

-- CreateIndex
CREATE INDEX "Memo_createdAt_idx" ON "Memo"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "MemoAttachment_memoId_idx" ON "MemoAttachment"("memoId");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalToken_tokenHash_key" ON "ApprovalToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ApprovalToken_memoId_step_idx" ON "ApprovalToken"("memoId", "step");

-- CreateIndex
CREATE INDEX "ApprovalLog_memoId_createdAt_idx" ON "ApprovalLog"("memoId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_isRead_createdAt_idx" ON "Notification"("isRead", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_category_createdAt_idx" ON "AuditLog"("category", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "MemoApprover_memoId_step_idx" ON "MemoApprover"("memoId", "step");

-- CreateIndex
CREATE UNIQUE INDEX "MemoApprover_memoId_step_key" ON "MemoApprover"("memoId", "step");

-- AddForeignKey
ALTER TABLE "Memo" ADD CONSTRAINT "Memo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoAttachment" ADD CONSTRAINT "MemoAttachment_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalToken" ADD CONSTRAINT "ApprovalToken_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalLog" ADD CONSTRAINT "ApprovalLog_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoApprover" ADD CONSTRAINT "MemoApprover_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

