import { MemoForm } from "@/components/MemoForm";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewMemoPage() {
  const [settings, counter] = await Promise.all([
    prisma.appSetting.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    }),
    prisma.memoCounter.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, lastNumber: 0 },
    }),
  ]);

  return (
    <MemoForm
      mode="create"
      nextSequenceNumber={counter.lastNumber + 1}
      memoPrefix={settings.memoPrefix}
      defaultDivision={settings.defaultDivision}
      defaultApprovers={{
        approver1Title: settings.approver1Title,
        approver1Email: settings.approver1Email,
        approver2Title: settings.approver2Title,
        approver2Email: settings.approver2Email,
      }}
    />
  );
}
