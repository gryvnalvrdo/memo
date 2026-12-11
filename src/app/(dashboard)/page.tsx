import { DashboardClient } from "@/components/DashboardClient";
import {
  getActiveMasterDataCached,
  getDashboardSnapshotCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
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
