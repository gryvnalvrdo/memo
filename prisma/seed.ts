import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.appSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: "PT. GMM",
      memoPrefix: "MI-GMM",
      defaultDivision: "HRD",
      approver1Title: "SPV HRGA HO",
      approver1Email: "",
      approver2Title: "Manager HRGA",
      approver2Email: "",
      closingText:
        "Apabila di kemudian hari ternyata terdapat kekeliruan dalam Memo Internal ini, maka akan diadakan pembetulan sebagaimana mestinya. Demikian yang dapat saya sampaikan, akan persetujuannya diucapkan terima kasih.",
    },
  });

  await prisma.memoCounter.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      lastNumber: 0,
    },
  });

  const passwordHash = await bcrypt.hash("HrdMemo2026!", 12);

  await prisma.user.upsert({
    where: { email: "hrd@gmm.local" },
    update: {},
    create: {
      email: "hrd@gmm.local",
      name: "Admin HRD",
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  console.log("Seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
