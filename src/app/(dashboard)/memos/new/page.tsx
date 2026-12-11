import { MemoForm } from "@/components/MemoForm";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getAppSettingsCached,
  getMemoCounterCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function NewMemoPage() {
  const [user, settings, lastNumber, masterData] = await Promise.all([
    getSessionUser(),
    getAppSettingsCached(),
    getMemoCounterCached(),
    getActiveMasterDataCached(),
  ]);

  const defaultApp1 = masterData.approvers.find(
    (a) => a.step === 1 && a.isDefault
  );
  const defaultApp2 = masterData.approvers.find(
    (a) => a.step === 2 && a.isDefault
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
        approver1Title: defaultApp1?.title || settings.approver1Title,
        approver1Email: defaultApp1?.email || settings.approver1Email,
        approver2Title: defaultApp2?.title || settings.approver2Title,
        approver2Email: defaultApp2?.email || settings.approver2Email,
      }}
      masterData={masterData}
    />
  );
}
