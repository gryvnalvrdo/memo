"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  ClipboardList,
  Database,
  FilePlus2,
  Home,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";

interface NotificationItem {
  id: string;
  memoId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface AppShellProps {
  userName: string;
  userEmail: string;
  userRole: "ADMIN" | "HRD";
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
  children: React.ReactNode;
}

const BASE_NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: Home, adminOnly: false },
  { href: "/memos/new", label: "Buat Memo", icon: FilePlus2, adminOnly: false },
  { href: "/master-data", label: "Data Master", icon: Database, adminOnly: true },
  { href: "/audit-logs", label: "Log Aktivitas", icon: ClipboardList, adminOnly: true },
  { href: "/settings", label: "Pengaturan", icon: Settings, adminOnly: false },
];

function getSectionTitle(pathname: string): string {
  if (pathname === "/") return "Beranda";
  if (pathname === "/memos/new") return "Buat Memo Internal";
  if (pathname.endsWith("/edit")) return "Ubah Memo Internal";
  if (pathname.startsWith("/memos/")) return "Detail Memo Internal";
  if (pathname.startsWith("/master-data")) return "Data Master";
  if (pathname.startsWith("/audit-logs")) return "Log Aktivitas";
  if (pathname.startsWith("/settings")) return "Pengaturan";
  return "Memo Internal";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

export function AppShell({
  userName,
  userEmail,
  userRole,
  initialNotifications,
  initialUnreadCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [loggingOut, setLoggingOut] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const sectionTitle = getSectionTitle(pathname);
  const initials = getInitials(userName);

  const fetchNotifications = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Abaikan gangguan jaringan sementara saat pembaruan berkala
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(fetchNotifications, 45000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchNotifications();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function markNotificationRead(item: NotificationItem) {
    setNotifOpen(false);
    if (!item.isRead) {
      try {
        const res = await fetch("/api/notifications/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
        if (res.ok) {
          const data = await res.json();
          setUnreadCount(data.unreadCount ?? 0);
          setNotifications((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
          );
        }
      } catch {
        // Tetap arahkan ke halaman memo
      }
    }
    router.push(`/memos/${item.memoId}`);
  }

  async function markAllRead() {
    try {
      const res = await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (res.ok) {
        setUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch {
      // Abaikan
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f6f4] text-[#141517] print:min-h-0 print:bg-white">
      <a
        href="#main-content"
        className="sr-only print:hidden focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#18191c] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Langsung ke konten utama
      </a>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#141517]/20 print:hidden lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar terkunci penuh tinggi layar tanpa scroll */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-60 flex-col overflow-hidden overscroll-none border-r border-[#e5e5e0] bg-white transition-transform duration-150 print:hidden lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#e5e5e0] px-5">
          <Link
            href="/"
            className="min-w-0 rounded text-[#141517] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c]"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">
                Memo Internal
              </span>
              <span className="rounded border border-[#e5e5e0] bg-[#fafaf8] px-1.5 py-0.5 text-[10px] font-medium text-[#575b61]">
                HRD
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-[#787d85]">
              PT Global Megaputra Mandiri
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="cursor-pointer rounded-lg p-1.5 text-[#575b61] hover:bg-[#f6f6f4] lg:hidden"
            aria-label="Tutup menu navigasi"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <nav
          className="flex-1 space-y-0.5 overflow-hidden p-3"
          aria-label="Navigasi utama"
        >
          {BASE_NAV_ITEMS.filter(
            (item) => !item.adminOnly || userRole === "ADMIN"
          ).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/" ||
                  (pathname.startsWith("/memos/") && pathname !== "/memos/new")
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c] ${
                  active
                    ? "border-[#e5e5e0] bg-[#f1f1ed] font-semibold text-[#141517] shadow-[0_1px_2px_rgba(20,21,23,0.04)]"
                    : "border-transparent font-medium text-[#575b61] hover:bg-[#fafaf8] hover:text-[#141517]"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#141517]" : "text-[#787d85]"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[#e5e5e0] p-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#e5e5e0] bg-[#fafaf8] text-xs font-semibold text-[#575b61]"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <div className="truncate text-xs font-medium text-[#141517]">
                  {userName}
                </div>
                <span className="shrink-0 rounded border border-[#e5e5e0] bg-[#fafaf8] px-1.5 py-0.5 text-[9px] font-semibold text-[#575b61]">
                  {userRole === "ADMIN" ? "Admin" : "HRD"}
                </span>
              </div>
              <div className="truncate text-[11px] text-[#787d85]">
                {userEmail}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col print:min-h-0 print:pl-0 lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#e5e5e0] bg-white px-4 print:hidden sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="cursor-pointer rounded-lg p-1.5 text-[#575b61] hover:bg-[#f6f6f4] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[#575b61]">
              {sectionTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#575b61] transition-colors hover:bg-[#fafaf8] hover:text-[#141517] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c]"
                aria-label="Notifikasi memo"
                aria-expanded={notifOpen}
              >
                <Bell aria-hidden="true" className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#b4690e] px-1 text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 overflow-hidden rounded-lg border border-[#dcdcd6] bg-white shadow-[0_10px_30px_-10px_rgba(20,21,23,0.14)]">
                  <div className="flex items-center justify-between border-b border-[#e5e5e0] bg-[#fafaf8] px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#141517]">
                      Notifikasi Aktivitas
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#141517] underline-offset-2 hover:underline"
                      >
                        <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-[#f0f0eb]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[#787d85]">
                        Belum ada notifikasi aktivitas.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => markNotificationRead(item)}
                          className={`w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-[#f5f5f2] ${
                            item.isRead ? "bg-white" : "bg-[#fafaf8]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#141517]">
                              {!item.isRead && (
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#18191c]"
                                />
                              )}
                              <span>{item.title}</span>
                            </span>
                            <span className="shrink-0 text-[11px] text-[#787d85]">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-[#575b61]">
                            {item.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e5e5e0] bg-white px-3 py-1.5 text-xs font-medium text-[#575b61] transition-colors hover:bg-[#fafaf8] hover:text-[#141517] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c]"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{loggingOut ? "Keluar…" : "Keluar"}</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 print:p-0 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
