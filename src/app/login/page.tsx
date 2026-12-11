"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("expired") === "1"
    ) {
      setSessionExpired(true);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Email atau kata sandi belum sesuai.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Koneksi terputus. Silakan periksa jaringan dan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f6f6f4] px-4 py-12">
      <div className="mx-auto w-full max-w-[400px]">
        <div className="mb-6">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold tracking-tight text-[#141517]">
              Memo Internal
            </span>
            <span className="rounded border border-[#e5e5e0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#575b61]">
              HRD
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#787d85]">
            PT Global Megaputra Mandiri
          </p>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[#141517]">
            Masuk ke Portal HRD
          </h1>
          <p className="mt-1 text-sm text-[#575b61]">
            Kelola pengajuan memo, pantau persetujuan atasan, dan cetak dokumen PDF resmi.
          </p>
        </div>

        <div className="rounded-lg border border-[#e5e5e0] bg-white p-6 sm:p-7">
          {sessionExpired && !error && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-3.5 py-2.5 text-xs text-[#575b61]"
            >
              Sesi Anda telah berakhir atau diperbarui. Silakan masuk kembali.
            </div>
          )}

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="mb-5 rounded-lg border border-[#f2d0d0] bg-[#fdf0f0] px-3.5 py-2.5 text-xs text-[#8f2d2d]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-medium text-[#141517]"
              >
                Alamat Email HRD
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hrd@gmm.local…"
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] placeholder:text-[#787d85] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-medium text-[#141517]"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi…"
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white py-2 pl-3 pr-10 text-sm text-[#141517] placeholder:text-[#787d85] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className="absolute right-2 top-1.5 cursor-pointer rounded-md p-1 text-[#787d85] hover:text-[#141517] focus-visible:outline-2 focus-visible:outline-[#18191c]"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full cursor-pointer rounded-lg bg-[#18191c] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2b2d33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Memverifikasi…" : "Masuk"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
