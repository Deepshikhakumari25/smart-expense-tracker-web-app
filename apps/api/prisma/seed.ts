import { PrismaClient, CategoryType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = "demo@expense.local";
  const password = await bcrypt.hash("Demo@123", 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { name: "Demo User", email, password, preferredCurrency: "INR" }
  });

  const categories = [
    ["Food", CategoryType.EXPENSE, "utensils"],
    ["Transport", CategoryType.EXPENSE, "car"],
    ["Housing", CategoryType.EXPENSE, "home"],
    ["Shopping", CategoryType.EXPENSE, "bag"],
    ["Healthcare", CategoryType.EXPENSE, "heart"],
    ["Entertainment", CategoryType.EXPENSE, "film"],
    ["Salary", CategoryType.INCOME, "briefcase"],
    ["Freelance", CategoryType.INCOME, "laptop"]
  ] as const;

  for (const [name, type, icon] of categories) {
    await prisma.category.upsert({
      where: { userId_name_type: { userId: user.id, name, type } },
      update: {},
      create: { name, type, icon, userId: user.id }
    });
  }
}

main().finally(() => prisma.$disconnect());
