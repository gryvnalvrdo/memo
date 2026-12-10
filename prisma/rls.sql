-- Enable Row-Level Security on all public tables so Supabase Data API (anon/authenticated)
-- cannot expose internal HRD memo records without explicit policies.
-- Server-side Prisma connects via the privileged postgres role.

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MemoCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Memo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MemoAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "User" FROM anon, authenticated;
REVOKE ALL ON TABLE "AppSetting" FROM anon, authenticated;
REVOKE ALL ON TABLE "MemoCounter" FROM anon, authenticated;
REVOKE ALL ON TABLE "Memo" FROM anon, authenticated;
REVOKE ALL ON TABLE "MemoAttachment" FROM anon, authenticated;
REVOKE ALL ON TABLE "ApprovalToken" FROM anon, authenticated;
REVOKE ALL ON TABLE "ApprovalLog" FROM anon, authenticated;
REVOKE ALL ON TABLE "Notification" FROM anon, authenticated;
