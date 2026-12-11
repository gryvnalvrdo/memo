import { redirect } from "next/navigation";
import { AuditLogsClient } from "@/components/AuditLogsClient";
import { getRecentAuditLogsCached } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");
  if (user.role !== "ADMIN") redirect("/");

  const initialBundle = await getRecentAuditLogsCached();
  return <AuditLogsClient initialBundle={initialBundle} />;
}
