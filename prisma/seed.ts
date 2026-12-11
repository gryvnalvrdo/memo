import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";
import { COST_CATEGORIES } from "../src/lib/cost-categories";

const prisma = new PrismaClient();

async function main() {
  await prisma.appSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: "PT Global Megaputra Mandiri",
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

  const defaultClusters = ["Head Office", "Kotamobagu", "Bolang Mongondow"];
  for (let i = 0; i < defaultClusters.length; i += 1) {
    const name = defaultClusters[i];
    await prisma.masterCluster.upsert({
      where: { name },
      update: {},
      create: { name, isActive: true, sortOrder: i + 1 },
    });
  }

  const defaultScopes = ["HO", "Cluster"];
  for (let i = 0; i < defaultScopes.length; i += 1) {
    const name = defaultScopes[i];
    await prisma.masterScope.upsert({
      where: { name },
      update: {},
      create: { name, isActive: true, sortOrder: i + 1 },
    });
  }

  for (let i = 0; i < COST_CATEGORIES.length; i += 1) {
    const cat = COST_CATEGORIES[i];
    await prisma.masterCostCategory.upsert({
      where: { value: cat.value },
      update: {},
      create: {
        code: cat.code,
        name: cat.name,
        value: cat.value,
        isActive: true,
        sortOrder: i + 1,
      },
    });
  }

  const defaultUnits = ["HRD", "FA", "GA", "Keuangan", "Operasional"];
  for (let i = 0; i < defaultUnits.length; i += 1) {
    const name = defaultUnits[i];
    await prisma.masterUnit.upsert({
      where: { name },
      update: {},
      create: { name, kind: "ALL", isActive: true, sortOrder: i + 1 },
    });
  }

  const defaultClusterApprovers = [
    {
      step: 1,
      clusterName: "Head Office",
      title: "SPV HRGA HO",
      sortOrder: 1,
    },
    {
      step: 2,
      clusterName: "Head Office",
      title: "Manager HRGA",
      sortOrder: 2,
    },
    {
      step: 1,
      clusterName: "Kotamobagu",
      title: "SPV HRGA Kotamobagu",
      sortOrder: 3,
    },
    {
      step: 2,
      clusterName: "Kotamobagu",
      title: "Manager HRGA",
      sortOrder: 4,
    },
    {
      step: 1,
      clusterName: "Bolang Mongondow",
      title: "SPV HRGA Bolang Mongondow",
      sortOrder: 5,
    },
    {
      step: 2,
      clusterName: "Bolang Mongondow",
      title: "Manager HRGA",
      sortOrder: 6,
    },
  ];

  for (const preset of defaultClusterApprovers) {
    const exists = await prisma.masterApprover.findFirst({
      where: { step: preset.step, clusterName: preset.clusterName },
    });
    if (!exists) {
      await prisma.masterApprover.create({
        data: {
          step: preset.step,
          clusterName: preset.clusterName,
          title: preset.title,
          name: "",
          email: "",
          isDefault: true,
          isActive: true,
          sortOrder: preset.sortOrder,
        },
      });
    }
  }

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
