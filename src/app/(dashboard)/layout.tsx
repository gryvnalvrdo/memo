import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import { getTopNotificationsCached } from "@/lib/master-data";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?expired=1");
  }

  const { notifications, unreadCount } = await getTopNotificationsCached();

  return (
    <AppShell
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      initialNotifications={notifications.slice(0, 15)}
      initialUnreadCount={unreadCount}
    >
      {children}
    </AppShell>
  );
}
