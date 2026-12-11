import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/SettingsClient";
import { getSessionUser } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import {
  getAppSettingsCached,
  getMemoCounterCached,
  getUsersListCached,
} from "@/lib/master-data";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");

  const [settings, lastNumber, users] = await Promise.all([
    getAppSettingsCached(),
    getMemoCounterCached(),
    user.role === "ADMIN" ? getUsersListCached() : Promise.resolve([]),
  ]);

  return (
    <SettingsClient
      initialSettings={settings}
      profileName={user.name}
      profileEmail={user.email}
      userRole={user.role}
      currentUserId={user.id.toString()}
      initialUsers={users}
      nextSequenceNumber={lastNumber + 1}
      smtpConfigured={isSmtpConfigured()}
      gmailUser={
        user.role === "ADMIN" ? process.env.GMAIL_USER?.trim() || "" : ""
      }
    />
  );
}
