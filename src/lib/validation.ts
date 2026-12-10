import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Email tidak valid.").max(160),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(128),
});

export const memoInputSchema = z.object({
  divisi: z.string().trim().min(1, "Divisi wajib diisi.").max(30),
  cluster: z.enum(["HEAD_OFFICE", "KOTAMOBAGU", "BOLANG_MONGONDOW"], {
    message: "Cluster tidak valid.",
  }),
  tanggalSurat: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal surat tidak valid (YYYY-MM-DD)."),
  bulanSurat: z.coerce
    .number()
    .int()
    .min(1, "Bulan surat harus antara 1 sampai 12.")
    .max(12, "Bulan surat harus antara 1 sampai 12."),
  tahunSurat: z.coerce
    .number()
    .int()
    .min(2020, "Tahun surat minimal 2020.")
    .max(2100, "Tahun surat maksimal 2100."),
  ditujukanUnit: z
    .string()
    .trim()
    .min(1, "Tujuan surat wajib diisi (misal: FA).")
    .max(60),
  ditujukanScope: z.enum(["HO", "CLUSTER"], {
    message: "Pilih HO atau Cluster untuk tujuan surat.",
  }),
  dariUnit: z
    .string()
    .trim()
    .min(1, "Pengirim surat wajib diisi (misal: HRD).")
    .max(60),
  dariScope: z.enum(["HO", "CLUSTER"], {
    message: "Pilih HO atau Cluster untuk pengirim surat.",
  }),
  perihalSurat: z
    .string()
    .trim()
    .min(3, "Perihal surat minimal 3 karakter.")
    .max(300),
  pengantar: z
    .string()
    .trim()
    .min(5, "Pengantar minimal 5 karakter.")
    .max(2000),
  kategoriBiaya: z
    .string()
    .trim()
    .min(2, "Kategori biaya wajib diisi.")
    .max(160),
  totalBiaya: z.coerce
    .number()
    .min(0, "Total biaya tidak boleh negatif.")
    .max(999999999999, "Total biaya melebihi batas."),
  isiTujuan: z
    .string()
    .trim()
    .min(5, "Isi/Tujuan minimal 5 karakter.")
    .max(4000),
  approver1Title: z
    .string()
    .trim()
    .min(2, "Jabatan Atasan 1 wajib diisi.")
    .max(120),
  approver1Email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email Atasan 1 tidak valid."
    ),
  approver2Title: z
    .string()
    .trim()
    .min(2, "Jabatan Atasan 2 wajib diisi.")
    .max(120),
  approver2Email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email Atasan 2 tidak valid."
    ),
});

export const approvalActionSchema = z
  .object({
    action: z.enum(["APPROVE", "REVISION", "REJECT"]),
    note: z.string().trim().max(1500).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (
      (data.action === "REVISION" || data.action === "REJECT") &&
      data.note.trim().length < 5
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Alasan/catatan wajib diisi minimal 5 karakter untuk Revisi atau Tolak.",
      });
    }
  });

export const settingsSchema = z.object({
  companyName: z.string().trim().min(2, "Nama perusahaan wajib diisi.").max(160),
  memoPrefix: z.string().trim().min(2, "Kode awalan nomor surat wajib diisi.").max(40),
  defaultDivision: z.string().trim().min(1, "Divisi bawaan wajib diisi.").max(30),
  approver1Title: z.string().trim().min(2, "Jabatan Atasan 1 wajib diisi.").max(120),
  approver1Email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Email Atasan 1 tidak valid."
    ),
  approver2Title: z.string().trim().min(2, "Jabatan Atasan 2 wajib diisi.").max(120),
  approver2Email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Email Atasan 2 tidak valid."
    ),
  closingText: z.string().trim().min(10, "Kalimat penutup minimal 10 karakter.").max(1000),
  profileName: z.string().trim().min(2, "Nama pembuat surat minimal 2 karakter.").max(120).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .max(128, "Kata sandi baru terlalu panjang."),
});

export const testEmailSchema = z.object({
  to: z.string().trim().email("Alamat email tujuan tidak valid.").max(160),
});
