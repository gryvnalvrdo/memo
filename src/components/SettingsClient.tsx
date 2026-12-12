"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LogOut,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  SegmentedTabs,
  type SegmentedTabItem,
} from "@/components/SegmentedTabs";
import { SelectDropdown } from "@/components/SelectDropdown";

export interface ManagedUserItem {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "HRD";
  isActive: boolean;
  createdAt: string;
}

interface SettingsClientProps {
  initialSettings: {
    companyName: string;
    memoPrefix: string;
    defaultDivision: string;
    approver1Title: string;
    approver1Email: string;
    approver2Title: string;
    approver2Email: string;
    hrdNotificationEmail: string;
    closingText: string;
  };
  profileName: string;
  profileEmail: string;
  userRole: "ADMIN" | "HRD";
  currentUserId: string;
  initialUsers: ManagedUserItem[];
  nextSequenceNumber: number;
  smtpConfigured: boolean;
  gmailUser: string;
}

type SettingsTabKey = "profile" | "pdf" | "email" | "users";

const ROLE_OPTIONS = [
  { value: "HRD", label: "Staf HRD", badge: "Buat & Pantau Memo" },
  { value: "ADMIN", label: "Admin HRD", badge: "Akses Penuh" },
] as const;

function generateStrongPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(Math.max(length, 8) * 2);
  window.crypto.getRandomValues(bytes);

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = chars.length; i < Math.max(length, 8); i++) {
    chars.push(all[bytes[i] % all.length]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[chars.length + i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "HR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function SettingsClient({
  initialSettings,
  profileName: initialProfileName,
  profileEmail,
  userRole,
  currentUserId,
  initialUsers,
  nextSequenceNumber: initialNextSequenceNumber,
  smtpConfigured,
  gmailUser,
}: SettingsClientProps) {
  const isAdmin = userRole === "ADMIN";
  const [activeTab, setActiveTab] = useState<SettingsTabKey>("profile");

  // Kop PDF & Penomoran
  const [companyName, setCompanyName] = useState(initialSettings.companyName);
  const [memoPrefix, setMemoPrefix] = useState(initialSettings.memoPrefix);
  const [defaultDivision, setDefaultDivision] = useState(
    initialSettings.defaultDivision
  );
  const [nextSequenceNumber, setNextSequenceNumber] = useState(
    String(initialNextSequenceNumber)
  );
  const [approver1Title, setApprover1Title] = useState(
    initialSettings.approver1Title
  );
  const [approver1Email, setApprover1Email] = useState(
    initialSettings.approver1Email
  );
  const [approver2Title, setApprover2Title] = useState(
    initialSettings.approver2Title
  );
  const [approver2Email, setApprover2Email] = useState(
    initialSettings.approver2Email
  );
  const [closingText, setClosingText] = useState(initialSettings.closingText);
  const [profileName, setProfileName] = useState(initialProfileName);

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Profil, Sandi & Sesi
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [revokeMsg, setRevokeMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Email SMTP & Notifikasi HRD
  const [hrdNotificationEmail, setHrdNotificationEmail] = useState(
    initialSettings.hrdNotificationEmail
  );
  const [savingNotifEmail, setSavingNotifEmail] = useState(false);
  const [notifEmailMsg, setNotifEmailMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [testRecipient, setTestRecipient] = useState(
    initialSettings.hrdNotificationEmail.split(",")[0]?.trim() ||
      initialSettings.approver1Email ||
      ""
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [testMsg, setTestMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Manajemen Akun Pengguna (ADMIN only)
  const [users, setUsers] = useState<ManagedUserItem[]>(initialUsers);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<"ADMIN" | "HRD">("HRD");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [copiedNewPassword, setCopiedNewPassword] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createdAccountInfo, setCreatedAccountInfo] = useState<{
    name: string;
    email: string;
    password: string;
    role: "ADMIN" | "HRD";
  } | null>(null);
  const [copiedHandover, setCopiedHandover] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userActionBusyId, setUserActionBusyId] = useState<string | null>(null);
  const [openMenuUserId, setOpenMenuUserId] = useState<string | null>(null);
  const [resetModalUser, setResetModalUser] = useState<ManagedUserItem | null>(
    null
  );
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [copiedResetPassword, setCopiedResetPassword] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    user: ManagedUserItem;
    type: "toggleActive" | "toggleRole";
  } | null>(null);
  const [usersMsg, setUsersMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuUserId(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenuUserId(null);
        setResetModalUser(null);
        setConfirmModal(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const userSummary = useMemo(() => {
    let adminCount = 0;
    let staffCount = 0;
    for (const u of users) {
      if (u.role === "ADMIN") adminCount++;
      else staffCount++;
    }
    return { total: users.length, adminCount, staffCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const tabItems = useMemo<Array<SegmentedTabItem<SettingsTabKey>>>(() => {
    const base: Array<SegmentedTabItem<SettingsTabKey>> = [
      { key: "profile", label: "Profil & Keamanan", icon: KeyRound },
    ];
    if (isAdmin) {
      base.push(
        { key: "pdf", label: "Kop PDF & Penomoran", icon: FileText },
        { key: "email", label: "Email SMTP", icon: Mail },
        {
          key: "users",
          label: "Akun Pengguna",
          icon: Users,
          badge: users.length,
        }
      );
    }
    return base;
  }, [isAdmin, users.length]);

  async function refreshUsers() {
    const res = await fetch("/api/users", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setUsers(json.users ?? []);
    }
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);

    const parsedNextSeq = Number.parseInt(nextSequenceNumber, 10);
    if (!Number.isFinite(parsedNextSeq) || parsedNextSeq < 1) {
      setSettingsMsg({
        type: "error",
        text: "Nomor urut berikutnya minimal bernilai 1.",
      });
      setSavingSettings(false);
      return;
    }

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          memoPrefix,
          defaultDivision,
          approver1Title,
          approver1Email,
          approver2Title,
          approver2Email,
          closingText,
          profileName,
          nextSequenceNumber: parsedNextSeq,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsMsg({
          type: "error",
          text: data.error ?? "Gagal menyimpan pengaturan.",
        });
        return;
      }
      if (typeof data.nextSequenceNumber === "number") {
        setNextSequenceNumber(String(data.nextSequenceNumber));
      }
      setSettingsMsg({
        type: "success",
        text: "Pengaturan perusahaan, penomoran, dan atasan berhasil disimpan.",
      });
    } catch {
      setSettingsMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveProfileName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "profile", name: profileName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileMsg({
          type: "error",
          text: data.error ?? "Gagal memperbarui nama profil.",
        });
        return;
      }
      if (data.profileName) setProfileName(data.profileName);
      setProfileMsg({
        type: "success",
        text: "Nama pembuat surat berhasil diperbarui.",
      });
    } catch {
      setProfileMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordMsg(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "password",
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordMsg({
          type: "error",
          text: data.error ?? "Gagal mengubah kata sandi.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMsg({
        type: "success",
        text: "Kata sandi berhasil diperbarui dan sesi perangkat lain telah dicabut.",
      });
    } catch {
      setPasswordMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeOtherSessions() {
    setRevokingSessions(true);
    setRevokeMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "revoke-sessions" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRevokeMsg({
          type: "error",
          text: data.error ?? "Gagal mencabut sesi perangkat lain.",
        });
        return;
      }
      setRevokeMsg({
        type: "success",
        text: "Semua sesi login di perangkat/browser lain berhasil dicabut.",
      });
    } catch {
      setRevokeMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setRevokingSessions(false);
    }
  }

  async function handleSaveNotificationEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingNotifEmail(true);
    setNotifEmailMsg(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "notification-email",
          hrdNotificationEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotifEmailMsg({
          type: "error",
          text: data.error ?? "Gagal menyimpan email notifikasi HRD.",
        });
        return;
      }
      if (typeof data.hrdNotificationEmail === "string") {
        setHrdNotificationEmail(data.hrdNotificationEmail);
      }
      setNotifEmailMsg({
        type: "success",
        text: data.hrdNotificationEmail
          ? `Email notifikasi HRD disimpan: ${data.hrdNotificationEmail}`
          : "Email notifikasi HRD dikosongkan. Sistem akan mengirim ke email pembuat memo (atau fallback email pengirim SMTP).",
      });
    } catch {
      setNotifEmailMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSavingNotifEmail(false);
    }
  }

  async function handleTestEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSendingTest(true);
    setTestMsg(null);

    try {
      const res = await fetch("/api/settings/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testRecipient }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestMsg({
          type: "error",
          text: data.error ?? "Gagal mengirim email uji coba.",
        });
        return;
      }
      setTestMsg({
        type: "success",
        text: `Email uji coba berhasil dikirim ke ${testRecipient}.`,
      });
    } catch {
      setTestMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingUser(true);
    setUsersMsg(null);
    const submittedName = newUserName.trim();
    const submittedEmail = newUserEmail.trim();
    const submittedRole = newUserRole;
    const submittedPassword = newUserPassword;
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: submittedName,
          email: submittedEmail,
          role: submittedRole,
          password: submittedPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUsersMsg({
          type: "error",
          text: data.error ?? "Gagal membuat akun pengguna.",
        });
        return;
      }
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserRole("HRD");
      setShowNewPassword(false);
      setCopiedNewPassword(false);
      setCreatedAccountInfo({
        name: submittedName,
        email: data.user.email,
        password: submittedPassword,
        role: submittedRole,
      });
      setCopiedHandover(false);
      await refreshUsers();
      setUsersMsg({
        type: "success",
        text: `Akun ${data.user.email} berhasil dibuat dan siap digunakan.`,
      });
    } catch {
      setUsersMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setCreatingUser(false);
    }
  }

  async function handlePatchUser(
    id: string,
    payload: Record<string, unknown>,
    successText: string
  ) {
    setUserActionBusyId(id);
    setUsersMsg(null);
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setUsersMsg({
          type: "error",
          text: data.error ?? "Gagal memperbarui akun pengguna.",
        });
        return;
      }
      setResetModalUser(null);
      setResetPasswordValue("");
      setShowResetPassword(false);
      setCopiedResetPassword(false);
      setConfirmModal(null);
      setOpenMenuUserId(null);
      await refreshUsers();
      setUsersMsg({ type: "success", text: successText });
    } catch {
      setUsersMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setUserActionBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#141517]">
          Pengaturan Sistem
        </h1>
        <p className="mt-1 text-sm text-[#575b61]">
          {isAdmin
            ? "Atur profil akun, kop surat PDF, format nomor otomatis, SMTP email, serta hak akses pengguna HRD."
            : "Perbarui nama pembuat memo, kata sandi, dan keamanan sesi akun HRD Anda."}
        </p>
      </div>

      <SegmentedTabs
        items={tabItems}
        value={activeTab}
        onChange={(nextTab) => {
          setActiveTab(nextTab);
          if (nextTab !== "users") {
            setCreatedAccountInfo(null);
            setOpenMenuUserId(null);
            setResetModalUser(null);
            setConfirmModal(null);
          }
        }}
        ariaLabel="Bagian Pengaturan Sistem"
      />

      {/* TAB: Profil & Keamanan */}
      {activeTab === "profile" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 rounded-lg border border-[#e5e5e0] bg-white p-6 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <UserCheck aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                <h2 className="text-sm font-semibold text-[#141517]">
                  Identitas Akun
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#575b61]">
                Masuk sebagai{" "}
                <strong className="font-medium text-[#141517]">
                  {profileEmail}
                </strong>{" "}
                ({isAdmin ? "Admin HRD" : "Staf HRD"}). Nama ini tercetak di bagian tanda tangan memo yang Anda buat.
              </p>
            </div>

            <form
              onSubmit={handleSaveProfileName}
              className="lg:col-span-8 space-y-4"
            >
              {profileMsg && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    profileMsg.type === "success"
                      ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                      : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                  }`}
                >
                  {profileMsg.text}
                </div>
              )}

              <div>
                <label
                  htmlFor="profileOnlyName"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Nama Pembuat Memo (Tercetak di PDF)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="profileOnlyName"
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="flex-1 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                  >
                    <Save aria-hidden="true" className="h-4 w-4" />
                    {savingProfile ? "Menyimpan…" : "Simpan Nama"}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-6 rounded-lg border border-[#e5e5e0] bg-white p-6 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <KeyRound aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                <h2 className="text-sm font-semibold text-[#141517]">
                  Ubah Kata Sandi & Sesi
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#575b61]">
                Mengubah kata sandi atau mencabut sesi akan langsung memutuskan token akses di perangkat lain secara seketika.
              </p>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <form onSubmit={handleChangePassword} className="space-y-4">
                {passwordMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      passwordMsg.type === "success"
                        ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                        : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                    }`}
                  >
                    {passwordMsg.text}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="currentPassword"
                      className="mb-1.5 block text-xs font-medium text-[#575b61]"
                    >
                      Kata Sandi Saat Ini
                    </label>
                    <input
                      id="currentPassword"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="newPassword"
                      className="mb-1.5 block text-xs font-medium text-[#575b61]"
                    >
                      Kata Sandi Baru (minimal 8 karakter)
                    </label>
                    <input
                      id="newPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#d6d6d0] bg-white px-4 py-2 text-sm font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-60"
                  >
                    {savingPassword ? "Memperbarui…" : "Ubah Kata Sandi"}
                  </button>
                </div>
              </form>

              <div className="border-t border-[#efefec] pt-5 space-y-3">
                {revokeMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      revokeMsg.type === "success"
                        ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                        : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                    }`}
                  >
                    {revokeMsg.text}
                  </div>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[#141517]">
                      Keluar dari Semua Perangkat Lain
                    </div>
                    <p className="text-[11px] text-[#787d85]">
                      Cabut paksa sesi di browser atau komputer lain yang masih masuk ke akun ini.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={revokingSessions}
                    onClick={handleRevokeOtherSessions}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#f2d0d0] bg-[#fdf0f0] px-3 py-2 text-xs font-medium text-[#8f2d2d] hover:bg-[#fae3e3] disabled:opacity-60"
                  >
                    <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                    {revokingSessions
                      ? "Memproses…"
                      : "Keluar dari Perangkat Lain"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Kop PDF & Penomoran (ADMIN only) */}
      {activeTab === "pdf" && isAdmin && (
        <div className="grid grid-cols-1 gap-6 rounded-lg border border-[#e5e5e0] bg-white p-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-1.5">
            <h2 className="text-sm font-semibold text-[#141517]">
              Kop PDF dan Atasan Bawaan
            </h2>
            <p className="text-xs leading-relaxed text-[#575b61]">
              Nama perusahaan, nama pembuat surat, dan kalimat penutup akan tercetak langsung pada dokumen PDF dan Cetak Langsung.
            </p>
            <p className="pt-1 text-xs text-[#787d85] tabular-nums">
              Nomor urut berikutnya:{" "}
              <strong className="font-semibold text-[#141517]">
                {String(
                  Math.max(1, Number.parseInt(nextSequenceNumber || "1", 10) || 1)
                ).padStart(4, "0")}
              </strong>
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="lg:col-span-8 space-y-5">
            {settingsMsg && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  settingsMsg.type === "success"
                    ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                    : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                }`}
              >
                {settingsMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="companyName"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Nama Perusahaan (Kop PDF)
                </label>
                <input
                  id="companyName"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profileName"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Nama Pembuat Memo (Tercetak di PDF)
                </label>
                <input
                  id="profileName"
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="memoPrefix"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Kode Awalan Nomor Surat
                </label>
                <input
                  id="memoPrefix"
                  type="text"
                  required
                  value={memoPrefix}
                  onChange={(e) => setMemoPrefix(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="defaultDivision"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Divisi Bawaan
                </label>
                <input
                  id="defaultDivision"
                  type="text"
                  required
                  value={defaultDivision}
                  onChange={(e) => setDefaultDivision(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="nextSequenceNumber"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Nomor Urut Memo Berikutnya
                </label>
                <input
                  id="nextSequenceNumber"
                  type="number"
                  min={1}
                  max={999999}
                  required
                  value={nextSequenceNumber}
                  onChange={(e) => setNextSequenceNumber(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none sm:max-w-xs"
                />
                <p className="mt-1 text-[11px] text-[#787d85]">
                  Berguna saat memulai urutan baru atau menyesuaikan nomor setelah memo lama diarsipkan. Nilai tidak boleh lebih rendah dari nomor urut memo yang sudah tersimpan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#efefec] pt-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="approver1Title"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Jabatan Bawaan Atasan 1
                </label>
                <input
                  id="approver1Title"
                  type="text"
                  required
                  value={approver1Title}
                  onChange={(e) => setApprover1Title(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="approver1Email"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Email Bawaan Atasan 1
                </label>
                <input
                  id="approver1Email"
                  type="email"
                  spellCheck={false}
                  value={approver1Email}
                  onChange={(e) => setApprover1Email(e.target.value)}
                  placeholder="atasan1@gmail.com…"
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="approver2Title"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Jabatan Bawaan Atasan 2
                </label>
                <input
                  id="approver2Title"
                  type="text"
                  required
                  value={approver2Title}
                  onChange={(e) => setApprover2Title(e.target.value)}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="approver2Email"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Email Bawaan Atasan 2
                </label>
                <input
                  id="approver2Email"
                  type="email"
                  spellCheck={false}
                  value={approver2Email}
                  onChange={(e) => setApprover2Email(e.target.value)}
                  placeholder="atasan2@gmail.com…"
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="closingText"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Kalimat Penutup Standar di PDF
              </label>
              <textarea
                id="closingText"
                rows={3}
                required
                value={closingText}
                onChange={(e) => setClosingText(e.target.value)}
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
              >
                <Save aria-hidden="true" className="h-4 w-4" />
                {savingSettings ? "Menyimpan…" : "Simpan Pengaturan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: Email SMTP (ADMIN only) */}
      {activeTab === "email" && isAdmin && (
        <div className="space-y-6">
          {/* Card 1: Email Notifikasi HRD */}
          <div className="grid grid-cols-1 gap-6 rounded-lg border border-[#e5e5e0] bg-white p-6 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <Mail aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                <h2 className="text-sm font-semibold text-[#141517]">
                  Email Notifikasi HRD
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#575b61]">
                Penerima email otomatis saat memo mencapai{" "}
                <strong className="font-medium text-[#141517]">
                  Disetujui Penuh
                </strong>{" "}
                (beserta lampiran PDF resmi) maupun ketika ada{" "}
                <strong className="font-medium text-[#141517]">
                  Permintaan Revisi / Penolakan
                </strong>{" "}
                dari atasan.
              </p>
            </div>

            <form
              onSubmit={handleSaveNotificationEmail}
              className="lg:col-span-8 space-y-4"
            >
              {notifEmailMsg && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    notifEmailMsg.type === "success"
                      ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                      : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                  }`}
                >
                  {notifEmailMsg.text}
                </div>
              )}

              <div>
                <label
                  htmlFor="hrdNotificationEmail"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Alamat Email Notifikasi HRD (opsional, pisahkan koma jika lebih dari satu)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="hrdNotificationEmail"
                    type="text"
                    spellCheck={false}
                    value={hrdNotificationEmail}
                    onChange={(e) => setHrdNotificationEmail(e.target.value)}
                    placeholder="Contoh: hrd@perusahaan.com, admin@perusahaan.com"
                    className="flex-1 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingNotifEmail}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                  >
                    <Save aria-hidden="true" className="h-4 w-4" />
                    {savingNotifEmail ? "Menyimpan…" : "Simpan Email Notifikasi"}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#787d85]">
                  Sistem juga otomatis mengirim ke email akun pembuat memo (jika menggunakan email aktif, bukan domain lokal seperti <code className="rounded bg-[#efefec] px-1 py-0.5">.local</code>). Jika keduanya kosong atau lokal, notifikasi akan diteruskan ke email pengirim SMTP{gmailUser ? ` (${gmailUser})` : ""}. Maksimal 5 alamat email.
                </p>
              </div>
            </form>
          </div>

          {/* Card 2: Pengiriman Email Otomatis */}
          <div className="grid grid-cols-1 gap-6 rounded-lg border border-[#e5e5e0] bg-white p-6 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <Mail aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                <h2 className="text-sm font-semibold text-[#141517]">
                  Pengiriman Email Otomatis
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#575b61]">
                Pastikan <code className="rounded bg-[#efefec] px-1 py-0.5">GMAIL_USER</code> dan{" "}
                <code className="rounded bg-[#efefec] px-1 py-0.5">GMAIL_APP_PASSWORD</code> terisi agar email persetujuan terkirim otomatis ke atasan.
              </p>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#575b61]">
                  Status Koneksi SMTP Gmail
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    smtpConfigured
                      ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                      : "border-[#f2dec0] bg-[#fdf6ea] text-[#8f5109]"
                  }`}
                >
                  {smtpConfigured ? (
                    <>
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                      Terhubung ({gmailUser})
                    </>
                  ) : (
                    "Belum Dikonfigurasi"
                  )}
                </span>
              </div>

              {testMsg && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    testMsg.type === "success"
                      ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                      : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
                  }`}
                >
                  {testMsg.text}
                </div>
              )}

              <form
                onSubmit={handleTestEmail}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="email"
                  spellCheck={false}
                  required
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="Masukkan email penerima uji coba…"
                  aria-label="Email penerima uji coba"
                  className="flex-1 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingTest}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-4 py-2 text-sm font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-60"
                >
                  <Send aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                  {sendingTest ? "Mengirim…" : "Kirim Email Uji Coba"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Akun Pengguna (ADMIN only) */}
      {activeTab === "users" && isAdmin && (
        <div className="space-y-6">
          {usersMsg && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-lg border px-4 py-3 text-xs ${
                usersMsg.type === "success"
                  ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                  : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
              }`}
            >
              {usersMsg.text}
            </div>
          )}

          {/* Card 1: Tambah Akun Baru */}
          <div className="rounded-lg border border-[#e5e5e0] bg-white">
            <div className="rounded-t-lg border-b border-[#e5e5e0] bg-[#fafaf8] px-5 py-4">
              <div className="flex items-center gap-2">
                <UserPlus aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
                <h2 className="text-sm font-semibold text-[#141517]">
                  Tambah Akun Staf / Admin HRD
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#575b61]">
                Buat akun baru untuk tim HRD tanpa saling tumpang tindih. Setiap pengguna memiliki nama pembuat surat dan kata sandi masing-masing.
              </p>
            </div>

            <form
              onSubmit={handleCreateUser}
              autoComplete="off"
              className="space-y-4 p-5"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="newUserName"
                    className="mb-1.5 block text-xs font-medium text-[#575b61]"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="newUserName"
                    name="create_staff_name"
                    type="text"
                    autoComplete="off"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Contoh: Dyan Nizaqra Aditama"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="newUserEmail"
                    className="mb-1.5 block text-xs font-medium text-[#575b61]"
                  >
                    Email Masuk
                  </label>
                  <input
                    id="newUserEmail"
                    name="create_staff_email"
                    type="email"
                    autoComplete="off"
                    spellCheck={false}
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="Contoh: staf.hrd@gmm.local"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="newUserRole"
                    className="mb-1.5 block text-xs font-medium text-[#575b61]"
                  >
                    Peran Akses
                  </label>
                  <SelectDropdown
                    id="newUserRole"
                    value={newUserRole}
                    onChange={(val) =>
                      setNewUserRole(val === "ADMIN" ? "ADMIN" : "HRD")
                    }
                    options={ROLE_OPTIONS}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="newUserPassword"
                      className="text-xs font-medium text-[#575b61]"
                    >
                      Kata Sandi Awal
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const generated = generateStrongPassword(12);
                        setNewUserPassword(generated);
                        setShowNewPassword(true);
                        setCopiedNewPassword(false);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#141517] transition-colors hover:border-[#b5b5ac] hover:bg-white"
                    >
                      <RefreshCw aria-hidden="true" className="h-3 w-3 text-[#575b61]" />
                      Buat Otomatis
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="newUserPassword"
                      name="create_staff_password"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className={`w-full rounded-lg border border-[#d6d6d0] bg-white py-2 pl-3 pr-20 text-sm text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none ${
                        showNewPassword ? "font-mono" : ""
                      }`}
                    />
                    <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                      {newUserPassword && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (await copyToClipboard(newUserPassword)) {
                              setCopiedNewPassword(true);
                              setTimeout(() => setCopiedNewPassword(false), 2000);
                            }
                          }}
                          title="Salin kata sandi"
                          aria-label="Salin kata sandi"
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517]"
                        >
                          {copiedNewPassword ? (
                            <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#17573e]" />
                          ) : (
                            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        title={
                          showNewPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        aria-label={
                          showNewPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517]"
                      >
                        {showNewPassword ? (
                          <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                        ) : (
                          <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-[#787d85]">
                    Pengguna dapat langsung mengganti sandi sendiri setelah login melalui menu Profil &amp; Keamanan.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-[#efefec] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#575b61]">
                  {newUserRole === "ADMIN"
                    ? "Admin HRD memiliki akses penuh ke Memo, Data Master, Log Aktivitas, Kop PDF, dan Akun Pengguna."
                    : "Staf HRD dapat membuat, mengedit, dan mencetak memo; menu Data Master dan Log Aktivitas disembunyikan."}
                </p>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                >
                  <UserPlus aria-hidden="true" className="h-4 w-4" />
                  {creatingUser ? "Menyimpan…" : "Buat Akun"}
                </button>
              </div>
            </form>

            {createdAccountInfo && (
              <div className="rounded-b-lg border-t border-[#cce6d9] bg-[#f4faf7] px-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17573e]">
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                      Kredensial Login Akun Baru (Bagikan ke Pemilik Akun)
                    </div>
                    <p className="text-xs text-[#141517]">
                      <strong>{createdAccountInfo.name}</strong> (
                      {createdAccountInfo.role === "ADMIN"
                        ? "Admin HRD"
                        : "Staf HRD"}
                      ) &middot; Email:{" "}
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-[#cce6d9]">
                        {createdAccountInfo.email}
                      </code>{" "}
                      &middot; Sandi Awal:{" "}
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-[#cce6d9]">
                        {createdAccountInfo.password}
                      </code>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const text = `Akun Memo GMM (${
                          createdAccountInfo.role === "ADMIN"
                            ? "Admin HRD"
                            : "Staf HRD"
                        })\nNama: ${createdAccountInfo.name}\nEmail: ${
                          createdAccountInfo.email
                        }\nKata Sandi Awal: ${createdAccountInfo.password}`;
                        if (await copyToClipboard(text)) {
                          setCopiedHandover(true);
                          setTimeout(() => setCopiedHandover(false), 2000);
                        }
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#b4dcc8] bg-white px-3 py-1.5 text-xs font-medium text-[#17573e] hover:bg-[#edf7f2]"
                    >
                      {copiedHandover ? (
                        <>
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          Salin Info Login
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatedAccountInfo(null)}
                      aria-label="Tutup ringkasan kredensial"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#575b61] hover:text-[#141517]"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Daftar Akun Pengguna (Jakob's Law + Miller's Law) */}
          <div
            ref={menuContainerRef}
            className="rounded-lg border border-[#e5e5e0] bg-white"
          >
            <div className="flex flex-col gap-3 rounded-t-lg border-b border-[#e5e5e0] bg-[#fafaf8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#141517]">
                  Daftar Akun Pengguna
                </h2>
                <p className="mt-0.5 text-xs text-[#575b61] tabular-nums">
                  {userSummary.total} Akun &middot; {userSummary.adminCount} Admin HRD &middot; {userSummary.staffCount} Staf HRD
                </p>
              </div>

              {users.length >= 4 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#787d85]"
                  />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Cari nama atau email…"
                    aria-label="Cari nama atau email pengguna"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="overflow-x-auto md:overflow-visible">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3">Pengguna</th>
                    <th className="px-4 py-3">Peran</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-8 text-center text-xs text-[#575b61]"
                      >
                        Tidak ada akun yang cocok dengan kata kunci &ldquo;{userSearch}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === currentUserId;
                      const busy = userActionBusyId === u.id;
                      const menuOpen = openMenuUserId === u.id;
                      return (
                        <tr key={u.id} className="hover:bg-[#fafaf8]">
                          <td className="px-5 py-3.5 align-middle">
                            <div className="flex items-center gap-3">
                              <span
                                aria-hidden="true"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5e5e0] bg-[#f6f6f4] text-xs font-semibold text-[#141517]"
                              >
                                {getInitials(u.name)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-medium text-[#141517]">
                                    {u.name}
                                  </span>
                                  {isSelf && (
                                    <span className="rounded border border-[#e5e5e0] bg-[#f6f6f4] px-1.5 py-0.5 text-[10px] font-medium text-[#575b61]">
                                      Akun Anda
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-xs text-[#575b61]">
                                  {u.email}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-middle">
                            {u.role === "ADMIN" ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#d6d6d0] bg-[#f1f1ed] px-2.5 py-1 text-xs font-medium text-[#141517]">
                                <ShieldCheck
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#575b61]"
                                />
                                Admin HRD
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61]">
                                Staf HRD
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-middle">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                u.isActive
                                  ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
                                  : "border-[#e2e2dc] bg-[#f1f1ed] text-[#575b61]"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${
                                  u.isActive ? "bg-[#1e6f50]" : "bg-[#787d85]"
                                }`}
                              />
                              {u.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>

                          <td className="px-5 py-3.5 align-middle text-right">
                            {isSelf ? (
                              <button
                                type="button"
                                onClick={() => setActiveTab("profile")}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e5e5e0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
                              >
                                <KeyRound
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#575b61]"
                                />
                                Kelola di Profil
                              </button>
                            ) : (
                              <div className="relative inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setOpenMenuUserId(null);
                                    setResetModalUser(u);
                                    setResetPasswordValue("");
                                    setShowResetPassword(false);
                                    setCopiedResetPassword(false);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e5e5e0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-50"
                                >
                                  <KeyRound
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5 text-[#575b61]"
                                  />
                                  Reset Sandi
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`Menu aksi lainnya untuk ${u.name}`}
                                  aria-expanded={menuOpen}
                                  aria-haspopup="menu"
                                  onClick={() =>
                                    setOpenMenuUserId(menuOpen ? null : u.id)
                                  }
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#fafaf8] hover:text-[#141517] disabled:opacity-50"
                                >
                                  <MoreHorizontal
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                  />
                                </button>

                                {menuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-lg border border-[#dcdcd6] bg-white p-1 text-left shadow-[0_10px_30px_-10px_rgba(20,21,23,0.16)]"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuUserId(null);
                                        setConfirmModal({
                                          user: u,
                                          type: "toggleRole",
                                        });
                                      }}
                                      className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-[#141517] hover:bg-[#f6f6f4]"
                                    >
                                      <UserCog
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 text-[#575b61]"
                                      />
                                      {u.role === "ADMIN"
                                        ? "Ubah ke Staf HRD"
                                        : "Ubah ke Admin HRD"}
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuUserId(null);
                                        setConfirmModal({
                                          user: u,
                                          type: "toggleActive",
                                        });
                                      }}
                                      className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium ${
                                        u.isActive
                                          ? "text-[#8f2d2d] hover:bg-[#fdf0f0]"
                                          : "text-[#17573e] hover:bg-[#edf7f2]"
                                      }`}
                                    >
                                      {u.isActive ? (
                                        <>
                                          <UserMinus
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                          />
                                          Nonaktifkan Akun
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                          />
                                          Aktifkan Kembali
                                        </>
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reset Kata Sandi Pengguna */}
      {resetModalUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141517]/40 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (userActionBusyId !== resetModalUser.id) {
              setResetModalUser(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#e5e5e0] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e5e5e0] px-5 py-4">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5e5e0] bg-[#f6f6f4] text-xs font-semibold text-[#141517]"
                >
                  {getInitials(resetModalUser.name)}
                </span>
                <div>
                  <h3
                    id="reset-password-modal-title"
                    className="text-sm font-semibold text-[#141517]"
                  >
                    Reset Kata Sandi
                  </h3>
                  <p className="text-xs text-[#575b61]">
                    {resetModalUser.name} &middot; {resetModalUser.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup modal reset sandi"
                onClick={() => setResetModalUser(null)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#575b61] hover:bg-[#f6f6f4] hover:text-[#141517]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (resetPasswordValue.length < 8) return;
                handlePatchUser(
                  resetModalUser.id,
                  { newPassword: resetPasswordValue },
                  `Kata sandi ${resetModalUser.email} berhasil direset dan semua sesi lamanya telah dicabut.`
                );
              }}
              className="space-y-4 p-5"
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="modalResetPasswordInput"
                    className="text-xs font-medium text-[#575b61]"
                  >
                    Kata Sandi Baru (Minimal 8 Karakter)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const generated = generateStrongPassword(12);
                      setResetPasswordValue(generated);
                      setShowResetPassword(true);
                      setCopiedResetPassword(false);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#141517] hover:border-[#b5b5ac] hover:bg-white"
                  >
                    <RefreshCw aria-hidden="true" className="h-3 w-3 text-[#575b61]" />
                    Buat Otomatis
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="modalResetPasswordInput"
                    type={showResetPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    placeholder="Masukkan atau buat sandi baru…"
                    className={`w-full rounded-lg border border-[#d6d6d0] bg-white py-2 pl-3 pr-20 text-sm text-[#141517] placeholder:text-[#9ca0a6] focus:border-[#18191c] focus:outline-none ${
                      showResetPassword ? "font-mono" : ""
                    }`}
                  />
                  <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                    {resetPasswordValue && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (await copyToClipboard(resetPasswordValue)) {
                            setCopiedResetPassword(true);
                            setTimeout(
                              () => setCopiedResetPassword(false),
                              2000
                            );
                          }
                        }}
                        title="Salin kata sandi baru"
                        aria-label="Salin kata sandi baru"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517]"
                      >
                        {copiedResetPassword ? (
                          <Check
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-[#17573e]"
                          />
                        ) : (
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      title={
                        showResetPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      aria-label={
                        showResetPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517]"
                    >
                      {showResetPassword ? (
                        <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                      ) : (
                        <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-[#787d85]">
                  Menyimpan kata sandi baru akan otomatis mengeluarkan semua sesi login milik {resetModalUser.name}. Pengguna tetap dapat mengganti sandi secara mandiri nanti di Profil &amp; Keamanan.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#efefec] pt-4">
                <button
                  type="button"
                  onClick={() => setResetModalUser(null)}
                  className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    userActionBusyId === resetModalUser.id ||
                    resetPasswordValue.length < 8
                  }
                  className="cursor-pointer rounded-lg bg-[#18191c] px-4 py-2 text-xs font-medium text-white hover:bg-[#2b2d33] disabled:opacity-50"
                >
                  {userActionBusyId === resetModalUser.id
                    ? "Menyimpan…"
                    : "Simpan Sandi Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Ubah Peran / Status Akun */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-user-action-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141517]/40 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (userActionBusyId !== confirmModal.user.id) {
              setConfirmModal(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#e5e5e0] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e5e5e0] px-5 py-4">
              <div>
                <h3
                  id="confirm-user-action-title"
                  className="text-sm font-semibold text-[#141517]"
                >
                  {confirmModal.type === "toggleRole"
                    ? "Konfirmasi Perubahan Peran"
                    : confirmModal.user.isActive
                      ? "Nonaktifkan Akun Pengguna"
                      : "Aktifkan Kembali Akun"}
                </h3>
                <p className="mt-0.5 text-xs text-[#575b61]">
                  {confirmModal.user.name} &middot; {confirmModal.user.email}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup konfirmasi"
                onClick={() => setConfirmModal(null)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#575b61] hover:bg-[#f6f6f4] hover:text-[#141517]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-[#575b61]">
                {confirmModal.type === "toggleRole"
                  ? confirmModal.user.role === "ADMIN"
                    ? `Akun ${confirmModal.user.name} akan diubah menjadi Staf HRD (hanya dapat membuat, mengedit, dan mencetak memo; tanpa akses Data Master, Log Aktivitas, dan Pengaturan Sistem).`
                    : `Akun ${confirmModal.user.name} akan dinaikkan menjadi Admin HRD dengan akses penuh ke seluruh sistem termasuk Data Master dan Akun Pengguna.`
                  : confirmModal.user.isActive
                    ? `Akun ${confirmModal.user.name} akan dinonaktifkan dan sesi aktifnya langsung dikeluarkan sehingga tidak dapat masuk ke portal Memo GMM.`
                    : `Akun ${confirmModal.user.name} akan diaktifkan kembali sehingga dapat masuk menggunakan kata sandi yang tersimpan.`}
              </p>

              <div className="flex items-center justify-end gap-2 border-t border-[#efefec] pt-4">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={userActionBusyId === confirmModal.user.id}
                  onClick={() => {
                    const target = confirmModal.user;
                    if (confirmModal.type === "toggleRole") {
                      const nextRole =
                        target.role === "ADMIN" ? "HRD" : "ADMIN";
                      handlePatchUser(
                        target.id,
                        { role: nextRole },
                        `Peran ${target.email} diubah menjadi ${
                          nextRole === "ADMIN" ? "Admin HRD" : "Staf HRD"
                        }.`
                      );
                    } else {
                      const nextActive = !target.isActive;
                      handlePatchUser(
                        target.id,
                        { isActive: nextActive },
                        nextActive
                          ? `Akun ${target.email} diaktifkan kembali.`
                          : `Akun ${target.email} dinonaktifkan.`
                      );
                    }
                  }}
                  className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50 ${
                    confirmModal.type === "toggleActive" &&
                    confirmModal.user.isActive
                      ? "bg-[#8f2d2d] hover:bg-[#752323]"
                      : "bg-[#18191c] hover:bg-[#2b2d33]"
                  }`}
                >
                  {userActionBusyId === confirmModal.user.id
                    ? "Memproses…"
                    : confirmModal.type === "toggleRole"
                      ? "Ya, Ubah Peran"
                      : confirmModal.user.isActive
                        ? "Ya, Nonaktifkan"
                        : "Ya, Aktifkan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
