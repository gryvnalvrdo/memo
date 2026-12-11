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
  nextSequenceNumber: initialNextSequenceNumber,
  smtpConfigured,
  gmailUser,
}: SettingsClientProps) {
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
          text: data.error ?? "Gagal memperbarui kata sandi.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMsg({
        type: "success",
        text: "Kata sandi akun HRD berhasil diperbarui.",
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

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#141517]">
          Pengaturan Sistem
        </h1>
        <p className="mt-1 text-sm text-[#575b61]">
          Atur kop surat PDF, format nomor otomatis, daftar Atasan 1 dan 2, serta keamanan akun HRD.
        </p>
      </div>

      {/* Bagian 1: Kop, Penomoran & Atasan Bawaan */}
      <div className="grid grid-cols-1 gap-6 border-t border-[#e5e5e0] pt-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-1.5">
          <h2 className="text-sm font-semibold text-[#141517]">
            Kop PDF dan Atasan Bawaan
          </h2>
          <p className="text-xs leading-relaxed text-[#575b61]">
            Nama perusahaan, nama pembuat surat, dan kalimat penutup akan tercetak langsung pada dokumen PDF Memo Internal.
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

        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-8 rounded-lg border border-[#e5e5e0] bg-white p-6 space-y-5"
        >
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
                Email Gmail Bawaan Atasan 1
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
                Email Gmail Bawaan Atasan 2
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

      {/* Bagian 2: Pengiriman Email Otomatis */}
      <div className="grid grid-cols-1 gap-6 border-t border-[#e5e5e0] pt-6 lg:grid-cols-12">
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

        <div className="lg:col-span-8 rounded-lg border border-[#e5e5e0] bg-white p-6 space-y-4">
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

          <form onSubmit={handleTestEmail} className="flex flex-col gap-2 sm:flex-row">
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

      {/* Bagian 3: Keamanan Akun HRD */}
      <div className="grid grid-cols-1 gap-6 border-t border-[#e5e5e0] pt-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-1.5">
          <div className="flex items-center gap-2">
            <KeyRound aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
            <h2 className="text-sm font-semibold text-[#141517]">
              Keamanan Akun HRD
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[#575b61]">
            Email masuk saat ini:{" "}
            <strong className="font-medium text-[#141517]">
              {profileEmail}
            </strong>
            . Ganti kata sandi secara berkala untuk menjaga keamanan akun.
          </p>
        </div>

        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-8 rounded-lg border border-[#e5e5e0] bg-white p-6 space-y-4"
        >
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
      </div>
    </div>
  );
}
