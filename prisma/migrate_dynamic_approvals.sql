ALTER TYPE "MemoStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'APPROVED_STEP';
ALTER TABLE "Memo" ADD COLUMN IF NOT EXISTS "closingText" TEXT;
ALTER TABLE "Memo" ADD COLUMN IF NOT EXISTS "currentApprovalStep" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS "MemoApprover" (
  "id" BIGSERIAL PRIMARY KEY,
  "memoId" BIGINT NOT NULL REFERENCES "Memo"("id") ON DELETE CASCADE,
  "step" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "approvedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "MemoApprover_memoId_step_key" UNIQUE ("memoId", "step")
);
CREATE INDEX IF NOT EXISTS "MemoApprover_memoId_step_idx" ON "MemoApprover" ("memoId", "step");
UPDATE "Memo" SET "currentApprovalStep" = CASE "status" WHEN 'PENDING_APPROVAL_1' THEN 1 WHEN 'PENDING_APPROVAL_2' THEN 2 WHEN 'PENDING_APPROVAL_3' THEN 3 ELSE 0 END WHERE "currentApprovalStep" = 0 AND "status" IN ('PENDING_APPROVAL_1', 'PENDING_APPROVAL_2', 'PENDING_APPROVAL_3');
INSERT INTO "MemoApprover" ("memoId", "step", "title", "email", "approvedAt")
SELECT "id", 1, "approver1Title", "approver1Email", "approver1ApprovedAt" FROM "Memo"
WHERE "approver1Title" <> ''
ON CONFLICT ("memoId", "step") DO NOTHING;
INSERT INTO "MemoApprover" ("memoId", "step", "title", "email", "approvedAt")
SELECT "id", 2, "approver2Title", "approver2Email", "approver2ApprovedAt" FROM "Memo"
WHERE "approver2Title" <> ''
ON CONFLICT ("memoId", "step") DO NOTHING;
INSERT INTO "MemoApprover" ("memoId", "step", "title", "email", "approvedAt")
SELECT "id", 3, "approver3Title", COALESCE("approver3Email", ''), "approver3ApprovedAt" FROM "Memo"
WHERE "approver3Title" IS NOT NULL AND TRIM("approver3Title") <> ''
ON CONFLICT ("memoId", "step") DO NOTHING;
