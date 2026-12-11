import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/SettingsClient";
import { getSessionUser } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import { getAppSettingsCached, getMemoCounterCached } from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [settings, lastNumber] = await Promise.all([
    getAppSettingsCached(),
    getMemoCounterCached(),
  ]);

  return (
    <SettingsClient
      initialSettings={settings}
      profileName={user.name}
      profileEmail={user.email}
      nextSequenceNumber={lastNumber + 1}
      smtpConfigured={isSmtpConfigured()}
      gmailUser={process.env.GMAIL_USER?.trim() || ""}
    />
  );
}
