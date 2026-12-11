import { redirect } from "next/navigation";
import { MasterDataClient } from "@/components/MasterDataClient";
import { getSessionUser } from "@/lib/auth";
import { getMasterDataCached } from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function MasterDataPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");
  if (user.role !== "ADMIN") redirect("/");

  const initialData = await getMasterDataCached();

  return (
    <MasterDataClient
      initialData={initialData}
      userRole={user.role}
    />
  );
}
