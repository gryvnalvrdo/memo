-- Enable Row-Level Security on all 16 public tables so Supabase Data API (anon/authenticated)
-- cannot expose internal HRD memo, audit log, rate limit, or master data records without explicit policies.
-- Server-side Prisma connects via the privileged postgres role.

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MemoCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MasterCluster" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MasterScope" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MasterCostCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MasterUnit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MasterApprover" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Memo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MemoAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RateLimitBucket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MemoApprover" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "User" FROM anon, authenticated;
REVOKE ALL ON TABLE "AppSetting" FROM anon, authenticated;
REVOKE ALL ON TABLE "MemoCounter" FROM anon, authenticated;
REVOKE ALL ON TABLE "MasterCluster" FROM anon, authenticated;
REVOKE ALL ON TABLE "MasterScope" FROM anon, authenticated;
REVOKE ALL ON TABLE "MasterCostCategory" FROM anon, authenticated;
REVOKE ALL ON TABLE "MasterUnit" FROM anon, authenticated;
REVOKE ALL ON TABLE "MasterApprover" FROM anon, authenticated;
REVOKE ALL ON TABLE "Memo" FROM anon, authenticated;
REVOKE ALL ON TABLE "MemoAttachment" FROM anon, authenticated;
REVOKE ALL ON TABLE "ApprovalToken" FROM anon, authenticated;
REVOKE ALL ON TABLE "ApprovalLog" FROM anon, authenticated;
REVOKE ALL ON TABLE "Notification" FROM anon, authenticated;
REVOKE ALL ON TABLE "RateLimitBucket" FROM anon, authenticated;
REVOKE ALL ON TABLE "AuditLog" FROM anon, authenticated;
REVOKE ALL ON TABLE "MemoApprover" FROM anon, authenticated;
