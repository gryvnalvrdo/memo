import { redirect } from "next/navigation";
import { MemoForm } from "@/components/MemoForm";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getAppSettingsCached,
  getMemoCounterCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

function resolveClusterApproverChain(
  clusterName: string,
  approvers: Awaited<ReturnType<typeof getActiveMasterDataCached>>["approvers"],
  settings: Awaited<ReturnType<typeof getAppSettingsCached>>
): Array<{ title: string; email: string }> {
  const clusterSteps = Array.from(
    new Set(
      approvers
        .filter((a) => a.clusterName === clusterName)
        .map((a) => a.step)
    )
  ).sort((a, b) => a - b);

  const steps = clusterSteps.length > 0 ? clusterSteps : [1, 2];

  return steps.map((step) => {
    const exactDefault = approvers.find(
      (a) => a.step === step && a.clusterName === clusterName && a.isDefault
    );
    if (exactDefault) {
      return { title: exactDefault.title, email: exactDefault.email };
    }
    const exactAny = approvers.find(
      (a) => a.step === step && a.clusterName === clusterName
    );
    if (exactAny) {
      return { title: exactAny.title, email: exactAny.email };
    }
    const globalDefault = approvers.find(
      (a) => a.step === step && a.clusterName === "" && a.isDefault
    );
    if (globalDefault) {
      return { title: globalDefault.title, email: globalDefault.email };
    }
    if (step === 1) {
      return { title: settings.approver1Title, email: settings.approver1Email };
    }
    if (step === 2) {
      return { title: settings.approver2Title, email: settings.approver2Email };
    }
    return { title: "", email: "" };
  });
}

export default async function NewMemoPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");

  const [settings, lastNumber, masterData] = await Promise.all([
    getAppSettingsCached(),
    getMemoCounterCached(),
    getActiveMasterDataCached(),
  ]);

  const initialCluster = masterData.clusters[0]?.name ?? "Head Office";
  const defaultApproversList = resolveClusterApproverChain(
    initialCluster,
    masterData.approvers,
    settings
  );

  return (
    <MemoForm
      mode="create"
      userRole={user?.role ?? "HRD"}
      nextSequenceNumber={lastNumber + 1}
      memoPrefix={settings.memoPrefix}
      defaultDivision={settings.defaultDivision}
      companyName={settings.companyName}
      closingText={settings.closingText}
      creatorName={user?.name ?? "Admin HRD"}
      defaultApproversList={defaultApproversList}
      defaultApprovers={{
        approver1Title: defaultApproversList[0]?.title ?? settings.approver1Title,
        approver1Email: defaultApproversList[0]?.email ?? settings.approver1Email,
        approver2Title: defaultApproversList[1]?.title ?? settings.approver2Title,
        approver2Email: defaultApproversList[1]?.email ?? settings.approver2Email,
        approver3Title: defaultApproversList[2]?.title ?? "",
        approver3Email: defaultApproversList[2]?.email ?? "",
      }}
      masterData={masterData}
    />
  );
}
