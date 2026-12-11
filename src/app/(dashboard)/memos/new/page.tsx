import { MemoForm } from "@/components/MemoForm";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getAppSettingsCached,
  getMemoCounterCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

function resolveApproverForCluster(
  step: 1 | 2 | 3,
  clusterName: string,
  approvers: Awaited<ReturnType<typeof getActiveMasterDataCached>>["approvers"],
  fallbackTitle: string,
  fallbackEmail: string
) {
  const clusterDefault = approvers.find(
    (a) => a.step === step && a.clusterName === clusterName && a.isDefault
  );
  if (clusterDefault) {
    return { title: clusterDefault.title, email: clusterDefault.email };
  }
  const clusterAny = approvers.find(
    (a) => a.step === step && a.clusterName === clusterName
  );
  if (clusterAny) {
    return { title: clusterAny.title, email: clusterAny.email };
  }
  if (step === 3) {
    return { title: "", email: "" };
  }
  const globalDefault = approvers.find(
    (a) => a.step === step && a.clusterName === "" && a.isDefault
  );
  if (globalDefault) {
    return { title: globalDefault.title, email: globalDefault.email };
  }
  return { title: fallbackTitle, email: fallbackEmail };
}

export default async function NewMemoPage() {
  const [user, settings, lastNumber, masterData] = await Promise.all([
    getSessionUser(),
    getAppSettingsCached(),
    getMemoCounterCached(),
    getActiveMasterDataCached(),
  ]);

  const initialCluster = masterData.clusters[0]?.name ?? "Head Office";
  const app1 = resolveApproverForCluster(
    1,
    initialCluster,
    masterData.approvers,
    settings.approver1Title,
    settings.approver1Email
  );
  const app2 = resolveApproverForCluster(
    2,
    initialCluster,
    masterData.approvers,
    settings.approver2Title,
    settings.approver2Email
  );
  const app3 = resolveApproverForCluster(
    3,
    initialCluster,
    masterData.approvers,
    "",
    ""
  );

  return (
    <MemoForm
      mode="create"
      nextSequenceNumber={lastNumber + 1}
      memoPrefix={settings.memoPrefix}
      defaultDivision={settings.defaultDivision}
      companyName={settings.companyName}
      closingText={settings.closingText}
      creatorName={user?.name ?? "Admin HRD"}
      defaultApprovers={{
        approver1Title: app1.title,
        approver1Email: app1.email,
        approver2Title: app2.title,
        approver2Email: app2.email,
        approver3Title: app3.title,
        approver3Email: app3.email,
      }}
      masterData={masterData}
    />
  );
}
