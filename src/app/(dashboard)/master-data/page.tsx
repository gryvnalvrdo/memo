import { MasterDataClient } from "@/components/MasterDataClient";
import { getMasterDataCached } from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function MasterDataPage() {
  const initialData = await getMasterDataCached();
  return <MasterDataClient initialData={initialData} />;
}
