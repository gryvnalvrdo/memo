import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Email tidak valid.").max(160),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(128),
});

export const memoApproverInputSchema = z.object({
  title: z.string().trim().min(2, "Jabatan atasan minimal 2 karakter.").max(120),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email atasan tidak valid."
    ),
});

export const memoInputSchema = z.object({
  divisi: z.string().trim().min(1, "Divisi wajib diisi.").max(30),
  cluster: z.string().trim().min(1, "Cluster wajib dipilih.").max(80),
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
  ditujukanScope: z
    .string()
    .trim()
    .min(1, "Lingkup tujuan surat wajib dipilih.")
    .max(40),
  dariUnit: z
    .string()
    .trim()
    .min(1, "Pengirim surat wajib diisi (misal: HRD).")
    .max(60),
  dariScope: z
    .string()
    .trim()
    .min(1, "Lingkup pengirim surat wajib dipilih.")
    .max(40),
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
    .max(180),
  totalBiaya: z.coerce
    .number()
    .min(0, "Total biaya tidak boleh negatif.")
    .max(999999999999, "Total biaya melebihi batas."),
  isiTujuan: z
    .string()
    .trim()
    .min(5, "Isi/Tujuan minimal 5 karakter.")
    .max(4000),
  closingText: z.string().trim().max(1500).optional().default(""),
  createdByName: z
    .string()
    .trim()
    .max(120)
    .optional()
    .default("")
    .refine(
      (val) => val === "" || val.length >= 2,
      "Nama pembuat memo minimal 2 karakter."
    ),
  approvers: z
    .array(memoApproverInputSchema)
    .min(1, "Minimal 1 atasan persetujuan wajib diisi.")
    .max(20, "Maksimal 20 tahap persetujuan.")
    .optional(),
  approver1Title: z.string().trim().max(120).optional().default(""),
  approver1Email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default("")
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email Atasan 1 tidak valid."
    ),
  approver2Title: z.string().trim().max(120).optional().default(""),
  approver2Email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default("")
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email Atasan 2 tidak valid."
    ),
  approver3Title: z.string().trim().max(120).optional().default(""),
  approver3Email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default("")
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email Atasan 3 tidak valid."
    ),
}).superRefine((data, ctx) => {
  if (!data.approvers || data.approvers.length === 0) {
    if (data.approver1Title.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["approver1Title"],
        message: "Jabatan Atasan 1 minimal 2 karakter.",
      });
    }
    if (data.approver2Title.length > 0 && data.approver2Title.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["approver2Title"],
        message: "Jabatan Atasan 2 minimal 2 karakter.",
      });
    }
    if (data.approver3Title.length > 0 && data.approver3Title.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["approver3Title"],
        message: "Jabatan Atasan 3 minimal 2 karakter.",
      });
    }
    if (data.approver3Email.length > 0 && data.approver3Title.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["approver3Title"],
        message: "Jabatan Atasan 3 wajib diisi jika email Atasan 3 diisi.",
      });
    }
  }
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
  nextSequenceNumber: z.coerce.number().int().min(1).max(999999).optional(),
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

const RESERVED_EMAIL_DOMAIN_SUFFIXES = [
  ".local",
  ".localhost",
  ".internal",
  ".lan",
  ".home",
  ".test",
  ".example",
  ".invalid",
];

export function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isLocalOrReservedEmailDomain(email: string): boolean {
  const atIndex = email.lastIndexOf("@");
  if (atIndex === -1) return false;
  const domain = email.slice(atIndex + 1).trim().toLowerCase();
  if (!domain) return false;
  if (domain === "localhost") return true;
  return RESERVED_EMAIL_DOMAIN_SUFFIXES.some((suffix) =>
    domain.endsWith(suffix)
  );
}

export const notificationEmailSettingsSchema = z.object({
  hrdNotificationEmail: z
    .string()
    .trim()
    .max(500, "Daftar email terlalu panjang.")
    .superRefine((val, ctx) => {
      if (!val) return;
      const emails = parseEmailList(val);
      if (emails.length > 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Maksimal 5 alamat email penerima notifikasi HRD.",
        });
        return;
      }
      for (const email of emails) {
        if (!z.string().email().safeParse(email).success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Format email tidak valid: ${email}`,
          });
          return;
        }
        if (isLocalOrReservedEmailDomain(email)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Gunakan alamat email aktif (bukan domain lokal seperti .local): ${email}`,
          });
          return;
        }
      }
    }),
});

export const masterClusterSchema = z.object({
  name: z.string().trim().min(2, "Nama cluster minimal 2 karakter.").max(80),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const masterScopeSchema = z.object({
  name: z.string().trim().min(1, "Nama lingkup wajib diisi.").max(40),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const masterCostCategorySchema = z.object({
  code: z.string().trim().max(30).optional().default(""),
  name: z.string().trim().min(2, "Nama kategori biaya minimal 2 karakter.").max(140),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const masterUnitSchema = z.object({
  name: z.string().trim().min(1, "Nama divisi/unit wajib diisi.").max(60),
  kind: z.enum(["ALL", "DIVISION", "UNIT"]).optional().default("ALL"),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const masterApproverSchema = z.object({
  step: z.coerce
    .number()
    .int()
    .min(1, "Tahap atasan minimal 1.")
    .max(20, "Tahap atasan maksimal 20."),
  clusterName: z.string().trim().max(80).optional().default(""),
  title: z.string().trim().min(2, "Jabatan atasan minimal 2 karakter.").max(120),
  name: z.string().trim().max(120).optional().default(""),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default("")
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Format email atasan tidak valid."
    ),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const withdrawMemoSchema = z.object({
  reason: z.string().trim().max(500).optional().default(""),
});

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(120, "Nama terlalu panjang."),
});

export const userCreateSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(160),
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(120, "Nama terlalu panjang."),
  role: z.enum(["ADMIN", "HRD"]),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120).optional(),
  role: z.enum(["ADMIN", "HRD"]).optional(),
  isActive: z.boolean().optional(),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .max(128, "Kata sandi baru terlalu panjang.")
    .optional(),
});
