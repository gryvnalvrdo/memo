import { MasterDataClient } from "@/components/MasterDataClient";
import { getSessionUser } from "@/lib/auth";
import { getMasterDataCached } from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function MasterDataPage() {
  const [user, initialData] = await Promise.all([
    getSessionUser(),
    getMasterDataCached(),
  ]);

  return (
    <MasterDataClient
      initialData={initialData}
      userRole={user?.role ?? "HRD"}
    />
  );
}
