"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, KeyRound, Mail, Save, Send } from "lucide-react";

interface SettingsClientProps {
  initialSettings: {
    companyName: string;
    memoPrefix: string;
    defaultDivision: string;
    approver1Title: string;
    approver1Email: string;
    approver2Title: string;
    approver2Email: string;
    closingText: string;
  };
  profileName: string;
  profileEmail: string;
  nextSequenceNumber: number;
  smtpConfigured: boolean;
  gmailUser: string;
}

export function SettingsClient({
  initialSettings,
  profileName: initialProfileName,
  profileEmail,
  nextSequenceNumber,
  smtpConfigured,
  gmailUser,
}: SettingsClientProps) {
  const [companyName, setCompanyName] = useState(initialSettings.companyName);
  const [memoPrefix, setMemoPrefix] = useState(initialSettings.memoPrefix);
  const [defaultDivision, setDefaultDivision] = useState(
    initialSettings.defaultDivision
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

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [testRecipient, setTestRecipient] = useState(
    initialSettings.approver1Email || ""
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [testMsg, setTestMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);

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
          text: data.error ?? "Gagal memperbarui password.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMsg({
        type: "success",
        text: "Password akun HRD berhasil diperbarui.",
      });
    } catch {
      setPasswordMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSavingPassword(false);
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
          text: data.error ?? "Gagal mengirim email tes.",
        });
        return;
      }
      setTestMsg({
        type: "success",
        text: `Email tes berhasil dikirim ke ${testRecipient}.`,
      });
    } catch {
      setTestMsg({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Pengaturan Sistem</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Atur kop surat PDF, format penomoran, default Atasan 1 & 2, dan koneksi email Gmail.
        </p>
      </div>

      <form
        onSubmit={handleSaveSettings}
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Kop PDF, Penomoran & Default Approver
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Nomor urut berikutnya:{" "}
            <strong className="text-slate-800">
              {String(nextSequenceNumber).padStart(4, "0")}
            </strong>
          </span>
        </div>

        {settingsMsg && (
          <div
            role="status"
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              settingsMsg.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {settingsMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="companyName"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Nama Perusahaan (Kop PDF)
            </label>
            <input
              id="companyName"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="profileName"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Nama Pembuat Memo (Tercetak di PDF)
            </label>
            <input
              id="profileName"
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="memoPrefix"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Prefix Kode Nomor Surat
            </label>
            <input
              id="memoPrefix"
              type="text"
              required
              value={memoPrefix}
              onChange={(e) => setMemoPrefix(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="defaultDivision"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Divisi Default
            </label>
            <input
              id="defaultDivision"
              type="text"
              required
              value={defaultDivision}
              onChange={(e) => setDefaultDivision(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-100 pt-5">
          <div>
            <label
              htmlFor="approver1Title"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Jabatan Default Atasan 1
            </label>
            <input
              id="approver1Title"
              type="text"
              required
              value={approver1Title}
              onChange={(e) => setApprover1Title(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="approver1Email"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Email Gmail Default Atasan 1
            </label>
            <input
              id="approver1Email"
              type="email"
              value={approver1Email}
              onChange={(e) => setApprover1Email(e.target.value)}
              placeholder="atasan1@gmail.com"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="approver2Title"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Jabatan Default Atasan 2
            </label>
            <input
              id="approver2Title"
              type="text"
              required
              value={approver2Title}
              onChange={(e) => setApprover2Title(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="approver2Email"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Email Gmail Default Atasan 2
            </label>
            <input
              id="approver2Email"
              type="email"
              value={approver2Email}
              onChange={(e) => setApprover2Email(e.target.value)}
              placeholder="atasan2@gmail.com"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="closingText"
            className="mb-1.5 block text-xs font-medium text-slate-700"
          >
            Kalimat Penutup Standar di PDF
          </label>
          <textarea
            id="closingText"
            rows={3}
            required
            value={closingText}
            onChange={(e) => setClosingText(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </div>
      </form>

      {/* Gmail SMTP Verification */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Status Pengiriman Email (Gmail SMTP)
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              smtpConfigured
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            {smtpConfigured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Terhubung ({gmailUser})
              </>
            ) : (
              "Belum Dikonfigurasi"
            )}
          </span>
        </div>

        {!smtpConfigured && (
          <p className="text-xs text-slate-600 leading-relaxed">
            Isi <code className="rounded bg-slate-100 px-1 py-0.5">GMAIL_USER</code> dan{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">GMAIL_APP_PASSWORD</code> pada file{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">.env.local</code> (dan Environment Variables di Vercel) untuk mengaktifkan pengiriman email otomatis ke Atasan 1 & 2.
          </p>
        )}

        {testMsg && (
          <div
            role="status"
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              testMsg.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {testMsg.text}
          </div>
        )}

        <form onSubmit={handleTestEmail} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder="Masukkan email penerima tes..."
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingTest}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {sendingTest ? "Mengirim..." : "Kirim Email Tes"}
          </button>
        </form>
      </div>

      {/* Password Change */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Keamanan Akun ({profileEmail})
          </h2>
        </div>

        {passwordMsg && (
          <div
            role="status"
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              passwordMsg.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {passwordMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="currentPassword"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Password Saat Ini
            </label>
            <input
              id="currentPassword"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="newPassword"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Password Baru (min. 8 karakter)
            </label>
            <input
              id="newPassword"
              type="password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {savingPassword ? "Memperbarui..." : "Ubah Password"}
          </button>
        </div>
      </form>
    </div>
  );
}
