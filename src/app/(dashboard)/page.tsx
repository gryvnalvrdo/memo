import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getDashboardSnapshotCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");

  const [snapshot, masterData] = await Promise.all([
    getDashboardSnapshotCached(),
    getActiveMasterDataCached(),
  ]);

  return (
    <DashboardClient
      initialMemos={snapshot.initialMemos}
      initialCounts={snapshot.initialCounts}
      clusters={masterData.clusters.map((item) => ({ name: item.name }))}
    />
  );
}
