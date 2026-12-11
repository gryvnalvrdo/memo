ALTER TABLE "MasterApprover" ADD COLUMN IF NOT EXISTS "clusterName" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "MasterApprover_clusterName_step_isActive_sortOrder_idx"
  ON "MasterApprover"("clusterName", "step", "isActive", "sortOrder");

CREATE TABLE IF NOT EXISTS "AuditLog" (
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

CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);
CREATE INDEX IF NOT EXISTS "AuditLog_category_createdAt_idx" ON "AuditLog"("category", "createdAt" DESC);
