import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/SettingsClient";
import { getSessionUser } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { serializeSettings } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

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
    <SettingsClient
      initialSettings={serializeSettings(settings)}
      profileName={user.name}
      profileEmail={user.email}
      nextSequenceNumber={counter.lastNumber + 1}
      smtpConfigured={isSmtpConfigured()}
      gmailUser={process.env.GMAIL_USER?.trim() || ""}
    />
  );
}
