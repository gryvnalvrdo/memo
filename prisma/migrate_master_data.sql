-- Idempotent migration converting hardcoded Cluster & MemoScope enums on Memo to dynamic TEXT
-- and creating MasterCluster, MasterScope, MasterCostCategory, MasterUnit, and MasterApprover tables.

ALTER TABLE "Memo"
  ALTER COLUMN "cluster" TYPE TEXT USING (
    CASE "cluster"::text
      WHEN 'HEAD_OFFICE' THEN 'Head Office'
      WHEN 'KOTAMOBAGU' THEN 'Kotamobagu'
      WHEN 'BOLANG_MONGONDOW' THEN 'Bolang Mongondow'
      ELSE "cluster"::text
    END
  );

ALTER TABLE "Memo"
  ALTER COLUMN "ditujukanScope" TYPE TEXT USING (
    CASE "ditujukanScope"::text
      WHEN 'CLUSTER' THEN 'Cluster'
      ELSE "ditujukanScope"::text
    END
  );

ALTER TABLE "Memo"
  ALTER COLUMN "dariScope" TYPE TEXT USING (
    CASE "dariScope"::text
      WHEN 'CLUSTER' THEN 'Cluster'
      ELSE "dariScope"::text
    END
  );

DROP TYPE IF EXISTS "Cluster";
DROP TYPE IF EXISTS "MemoScope";

CREATE INDEX IF NOT EXISTS "Memo_cluster_idx" ON "Memo"("cluster");

CREATE TABLE IF NOT EXISTS "MasterCluster" (
  "id" BIGSERIAL NOT NULL,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MasterCluster_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MasterCluster_name_key" ON "MasterCluster"("name");
CREATE INDEX IF NOT EXISTS "MasterCluster_isActive_sortOrder_idx" ON "MasterCluster"("isActive", "sortOrder");

CREATE TABLE IF NOT EXISTS "MasterScope" (
  "id" BIGSERIAL NOT NULL,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MasterScope_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MasterScope_name_key" ON "MasterScope"("name");
CREATE INDEX IF NOT EXISTS "MasterScope_isActive_sortOrder_idx" ON "MasterScope"("isActive", "sortOrder");

CREATE TABLE IF NOT EXISTS "MasterCostCategory" (
  "id" BIGSERIAL NOT NULL,
  "code" TEXT NOT NULL DEFAULT '',
  "name" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MasterCostCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MasterCostCategory_value_key" ON "MasterCostCategory"("value");
CREATE INDEX IF NOT EXISTS "MasterCostCategory_isActive_sortOrder_idx" ON "MasterCostCategory"("isActive", "sortOrder");

CREATE TABLE IF NOT EXISTS "MasterUnit" (
  "id" BIGSERIAL NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'ALL',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MasterUnit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MasterUnit_name_key" ON "MasterUnit"("name");
CREATE INDEX IF NOT EXISTS "MasterUnit_isActive_sortOrder_idx" ON "MasterUnit"("isActive", "sortOrder");

CREATE TABLE IF NOT EXISTS "MasterApprover" (
  "id" BIGSERIAL NOT NULL,
  "step" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "name" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL DEFAULT '',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MasterApprover_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "MasterApprover_step_isActive_sortOrder_idx" ON "MasterApprover"("step", "isActive", "sortOrder");
