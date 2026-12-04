import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import multer from "multer";
import csv from "csv-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import fs from "fs";
import { Readable } from "stream";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import cron from "node-cron";
import { env, allowedOrigins } from "./config/env";
import { authenticate, AuthRequest } from "./middleware/auth";
import { convertAmount } from "./services/currency";
import { categorizeDescription } from "./services/categorization";

export const prisma = new PrismaClient();
export const app = express();

app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)), credentials: true }));
app.use(express.json({ limit: "2mb" }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const upload = multer({ dest: "uploads/", limits: { fileSize: 5 * 1024 * 1024 } });

const authSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().email(),
  password: z.string().min(8)
});

app.get("/api/health", (_req, res) => res.json({ status: "ok", mode: env.EXCHANGE_RATE_PROVIDER === "demo" ? "demo-rates" : "live-rates" }));

app.post("/api/auth/register", authLimiter, async (req, res) => {
  const parsed = authSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const { name, email, password } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) return res.status(409).json({ message: "Email already registered" });
  const user = await prisma.user.create({
    data: { name: name || email.split("@")[0], email, password: await bcrypt.hash(password, 12) }
  });
  const defaults = [
    ["Food", "EXPENSE", "utensils"], ["Transport", "EXPENSE", "car"], ["Housing", "EXPENSE", "home"],
    ["Shopping", "EXPENSE", "bag"], ["Healthcare", "EXPENSE", "heart"], ["Entertainment", "EXPENSE", "film"],
    ["Salary", "INCOME", "briefcase"], ["Freelance", "INCOME", "laptop"]
  ] as const;
  await prisma.category.createMany({
    data: defaults.map(([categoryName, type, icon]) => ({ name: categoryName, type, icon, userId: user.id })),
    skipDuplicates: true
  });
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] });
  res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, preferredCurrency: user.preferredCurrency } });
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const parsed = authSchema.pick({ email: true, password: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Invalid credentials" });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password))) return res.status(401).json({ message: "Invalid credentials" });
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, preferredCurrency: user.preferredCurrency } });
});

app.use("/api", authenticate);

app.get("/api/auth/me", async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { id: true, name: true, email: true, preferredCurrency: true, timezone: true } });
  res.json(user);
});

app.patch("/api/auth/me", async (req: AuthRequest, res) => {
  const parsed = z.object({ name: z.string().min(2).optional(), preferredCurrency: z.enum(["INR", "USD", "EUR", "GBP", "AED"]).optional(), timezone: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const user = await prisma.user.update({ where: { id: req.userId }, data: parsed.data, select: { id: true, name: true, email: true, preferredCurrency: true, timezone: true } });
  res.json(user);
});

app.post("/api/auth/logout", (_req, res) => res.json({ message: "Logged out" }));

app.get("/api/categories", async (req: AuthRequest, res) => {
  res.json(await prisma.category.findMany({ where: { userId: req.userId }, orderBy: { name: "asc" } }));
});

const categorySchema = z.object({ name: z.string().trim().min(1), type: z.enum(["INCOME", "EXPENSE"]), icon: z.string().default("tag") });
app.post("/api/categories", async (req: AuthRequest, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  res.status(201).json(await prisma.category.create({ data: { ...parsed.data, userId: req.userId! } }));
});
app.patch("/api/categories/:id", async (req: AuthRequest, res) => {
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const category = await prisma.category.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!category) return res.status(404).json({ message: "Category not found" });
  res.json(await prisma.category.update({ where: { id: category.id }, data: parsed.data }));
});
app.delete("/api/categories/:id", async (req: AuthRequest, res) => {
  const deleted = await prisma.category.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!deleted.count) return res.status(404).json({ message: "Category not found" });
  res.status(204).send();
});

const transactionSchema = z.object({
  amount: z.coerce.number().positive(),
  currency: z.string().length(3).default("INR"),
  transactionType: z.enum(["INCOME", "EXPENSE"]),
  description: z.string().trim().min(1),
  categoryId: z.string().nullable().optional(),
  date: z.coerce.date(),
  source: z.enum(["MANUAL", "CSV", "RECEIPT", "RECURRING"]).default("MANUAL")
});

async function validateCategory(userId: string, categoryId?: string | null) {
  if (!categoryId) return null;
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!category) throw new Error("Category not found or not owned by user");
  return category;
}

app.get("/api/transactions", async (req: AuthRequest, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const where: Prisma.TransactionWhereInput = { userId: req.userId };
  if (req.query.search) where.description = { contains: String(req.query.search), mode: "insensitive" };
  if (req.query.categoryId) where.categoryId = String(req.query.categoryId);
  if (req.query.transactionType) where.transactionType = req.query.transactionType as "INCOME" | "EXPENSE";
  if (req.query.currency) where.currency = String(req.query.currency).toUpperCase();
  if (req.query.source) where.source = req.query.source as "MANUAL" | "CSV" | "RECEIPT" | "RECURRING";
  if (req.query.from || req.query.to) where.date = {
    ...(req.query.from ? { gte: new Date(String(req.query.from)) } : {}),
    ...(req.query.to ? { lte: new Date(String(req.query.to)) } : {})
  };
  const [items, total] = await Promise.all([
    prisma.transaction.findMany({ where, include: { category: true }, orderBy: { date: (req.query.sort === "asc" ? "asc" : "desc") }, skip: (page - 1) * limit, take: limit }),
    prisma.transaction.count({ where })
  ]);
  res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
});

app.post("/api/transactions", async (req: AuthRequest, res) => {
  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  try {
    await validateCategory(req.userId!, parsed.data.categoryId);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
  let categoryId = parsed.data.categoryId || null;
  if (!categoryId) {
    const categoryName = categorizeDescription(parsed.data.description);
    if (categoryName) {
      const category = await prisma.category.findFirst({ where: { userId: req.userId, name: categoryName } });
      categoryId = category?.id || null;
    }
  }
  const amountBase = await convertAmount(prisma, parsed.data.amount, parsed.data.currency.toUpperCase(), user.preferredCurrency);
  res.status(201).json(await prisma.transaction.create({
    data: { ...parsed.data, amount: new Prisma.Decimal(parsed.data.amount), amountBase: new Prisma.Decimal(amountBase.toFixed(2)), baseCurrency: user.preferredCurrency, currency: parsed.data.currency.toUpperCase(), categoryId, userId: req.userId! },
    include: { category: true }
  }));
});

app.patch("/api/transactions/:id", async (req: AuthRequest, res) => {
  const parsed = transactionSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const existing = await prisma.transaction.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!existing) return res.status(404).json({ message: "Transaction not found" });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  const currency = (parsed.data.currency || existing.currency).toUpperCase();
  const amount = parsed.data.amount ?? Number(existing.amount);
  await validateCategory(req.userId!, parsed.data.categoryId);
  const amountBase = await convertAmount(prisma, amount, currency, user.preferredCurrency);
  res.json(await prisma.transaction.update({
    where: { id: existing.id },
    data: { ...parsed.data, amount: parsed.data.amount ? new Prisma.Decimal(parsed.data.amount) : undefined, amountBase: new Prisma.Decimal(amountBase.toFixed(2)), baseCurrency: user.preferredCurrency, currency },
    include: { category: true }
  }));
});

app.delete("/api/transactions/:id", async (req: AuthRequest, res) => {
  const deleted = await prisma.transaction.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!deleted.count) return res.status(404).json({ message: "Transaction not found" });
  res.status(204).send();
});

const budgetSchema = z.object({
  categoryId: z.string().nullable().optional(),
  period: z.enum(["WEEKLY", "MONTHLY"]),
  amount: z.coerce.number().positive(),
  currency: z.string().length(3).default("INR"),
  startOn: z.coerce.date()
});

app.get("/api/budgets", async (req: AuthRequest, res) => {
  res.json(await prisma.budget.findMany({ where: { userId: req.userId }, include: { category: true }, orderBy: { startOn: "desc" } }));
});
app.post("/api/budgets", async (req: AuthRequest, res) => {
  const parsed = budgetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  if (parsed.data.categoryId) await validateCategory(req.userId!, parsed.data.categoryId);
  res.status(201).json(await prisma.budget.create({
    data: { ...parsed.data, amount: new Prisma.Decimal(parsed.data.amount), currency: parsed.data.currency.toUpperCase(), userId: req.userId! },
    include: { category: true }
  }));
});
app.patch("/api/budgets/:id", async (req: AuthRequest, res) => {
  const parsed = budgetSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const existing = await prisma.budget.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!existing) return res.status(404).json({ message: "Budget not found" });
  if (parsed.data.categoryId) await validateCategory(req.userId!, parsed.data.categoryId);
  res.json(await prisma.budget.update({
    where: { id: existing.id },
    data: { ...parsed.data, amount: parsed.data.amount ? new Prisma.Decimal(parsed.data.amount) : undefined },
    include: { category: true }
  }));
});
app.delete("/api/budgets/:id", async (req: AuthRequest, res) => {
  const deleted = await prisma.budget.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!deleted.count) return res.status(404).json({ message: "Budget not found" });
  res.status(204).send();
});

async function budgetUtilizations(userId: string) {
  const budgets = await prisma.budget.findMany({ where: { userId }, include: { category: true } });
  const result = [];
  for (const budget of budgets) {
    const now = new Date();
    const start = budget.period === "WEEKLY"
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay())
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const spentRows = await prisma.transaction.aggregate({
      where: { userId, transactionType: "EXPENSE", ...(budget.categoryId ? { categoryId: budget.categoryId } : {}), date: { gte: start, lte: now } },
      _sum: { amountBase: true }
    });
    const spent = Number(spentRows._sum.amountBase || 0);
    const limit = Number(budget.amount);
    const percentage = limit ? Math.round((spent / limit) * 10000) / 100 : 0;
    result.push({ ...budget, spent, remaining: Math.max(limit - spent, 0), percentage });
    if (percentage >= 100) {
      await prisma.notification.upsert({
        where: { userId_type_title_message: { userId, type: "BUDGET_100", title: "Budget reached", message: `${budget.category?.name || "Overall"} budget has reached 100%.` } },
        update: {},
        create: { userId, type: "BUDGET_100", title: "Budget reached", message: `${budget.category?.name || "Overall"} budget has reached 100%.` }
      });
    } else if (percentage >= 80) {
      await prisma.notification.upsert({
        where: { userId_type_title_message: { userId, type: "BUDGET_80", title: "Budget warning", message: `${budget.category?.name || "Overall"} budget has reached 80%.` } },
        update: {},
        create: { userId, type: "BUDGET_80", title: "Budget warning", message: `${budget.category?.name || "Overall"} budget has reached 80%.` }
      });
    }
  }
  return result;
}

const recurringSchema = z.object({
  amount: z.coerce.number().positive(),
  currency: z.string().length(3).default("INR"),
  categoryId: z.string().nullable().optional(),
  description: z.string().trim().min(1),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]),
  nextRun: z.coerce.date(),
  active: z.boolean().optional()
});
app.get("/api/recurring", async (req: AuthRequest, res) => {
  res.json(await prisma.recurringRule.findMany({ where: { userId: req.userId }, include: { category: true }, orderBy: { nextRun: "asc" } }));
});
app.post("/api/recurring", async (req: AuthRequest, res) => {
  const parsed = recurringSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  if (parsed.data.categoryId) await validateCategory(req.userId!, parsed.data.categoryId);
  res.status(201).json(await prisma.recurringRule.create({
    data: { ...parsed.data, amount: new Prisma.Decimal(parsed.data.amount), currency: parsed.data.currency.toUpperCase(), userId: req.userId! },
    include: { category: true }
  }));
});
app.patch("/api/recurring/:id", async (req: AuthRequest, res) => {
  const parsed = recurringSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten() });
  const existing = await prisma.recurringRule.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!existing) return res.status(404).json({ message: "Recurring rule not found" });
  res.json(await prisma.recurringRule.update({
    where: { id: existing.id },
    data: { ...parsed.data, amount: parsed.data.amount ? new Prisma.Decimal(parsed.data.amount) : undefined },
    include: { category: true }
  }));
});
app.delete("/api/recurring/:id", async (req: AuthRequest, res) => {
  const deleted = await prisma.recurringRule.deleteMany({ where: { id: String(req.params.id), userId: req.userId } });
  if (!deleted.count) return res.status(404).json({ message: "Recurring rule not found" });
  res.status(204).send();
});

export async function runRecurringJob() {
  const dueRules = await prisma.recurringRule.findMany({ where: { active: true, nextRun: { lte: new Date() } } });
  for (const rule of dueRules) {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({ where: { recurringId: rule.id, date: { gte: rule.nextRun } } });
      if (existing) return;
      const user = await tx.user.findUniqueOrThrow({ where: { id: rule.userId } });
      const amount = Number(rule.amount);
      const amountBase = await convertAmount(tx as unknown as PrismaClient, amount, rule.currency, user.preferredCurrency);
      await tx.transaction.create({
        data: {
          userId: rule.userId, amount: rule.amount, amountBase: new Prisma.Decimal(amountBase.toFixed(2)),
          baseCurrency: user.preferredCurrency, currency: rule.currency, transactionType: "EXPENSE",
          description: rule.description, categoryId: rule.categoryId, date: rule.nextRun,
          source: "RECURRING", recurringId: rule.id
        }
      });
      const next = new Date(rule.nextRun);
      if (rule.frequency === "DAILY") next.setDate(next.getDate() + 1);
      if (rule.frequency === "WEEKLY") next.setDate(next.getDate() + 7);
      if (rule.frequency === "MONTHLY") next.setMonth(next.getMonth() + 1);
      if (rule.frequency === "YEARLY") next.setFullYear(next.getFullYear() + 1);
      await tx.recurringRule.update({ where: { id: rule.id }, data: { nextRun: next } });
    });
  }
}
if (process.env.NODE_ENV !== "test") {
  cron.schedule("*/30 * * * *", () => runRecurringJob().catch(console.error));
}

app.get("/api/notifications", async (req: AuthRequest, res) => {
  res.json(await prisma.notification.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" } }));
});
app.patch("/api/notifications/:id/read", async (req: AuthRequest, res) => {
  const notification = await prisma.notification.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!notification) return res.status(404).json({ message: "Notification not found" });
  res.json(await prisma.notification.update({ where: { id: notification.id }, data: { read: true } }));
});
app.post("/api/notifications/read-all", async (req: AuthRequest, res) => {
  await prisma.notification.updateMany({ where: { userId: req.userId, read: false }, data: { read: true } });
  res.json({ message: "All notifications marked read" });
});

app.post("/api/import/csv", upload.single("file"), async (req: AuthRequest, res) => {
  if (!req.file) return res.status(400).json({ message: "CSV file is required" });
  let mappingInput: unknown;
  try {
    mappingInput = req.body.mapping ? JSON.parse(req.body.mapping) : {
      date: "date", description: "description", amount: "amount", transactionType: "type", currency: "currency"
    };
  } catch {
    fs.unlink(req.file.path, () => undefined);
    return res.status(400).json({ message: "Invalid column mapping JSON" });
  }
  const mappingResult = z.object({
    date: z.string(),
    description: z.string(),
    amount: z.string(),
    transactionType: z.string(),
    currency: z.string().optional()
  }).safeParse(mappingInput);
  if (!mappingResult.success) {
    fs.unlink(req.file.path, () => undefined);
    return res.status(400).json({ message: "Invalid column mapping", errors: mappingResult.error.flatten() });
  }
  const mapping = mappingResult.data;
  const rows: Record<string, string>[] = [];
  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(req.file!.path).pipe(csv()).on("data", (row) => rows.push(row)).on("end", resolve).on("error", reject);
  });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  const batch = await prisma.importBatch.create({
    data: { userId: req.userId!, fileName: req.file.originalname, status: "PROCESSING", totalRows: rows.length }
  });
  let imported = 0, failed = 0, duplicates = 0;
  const errors: Array<{ row: number; error: string }> = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    try {
      const amount = Number(row[mapping.amount]);
      const date = new Date(row[mapping.date]);
      const transactionType = String(row[mapping.transactionType]).toUpperCase();
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Amount must be positive");
      if (Number.isNaN(date.getTime())) throw new Error("Invalid date");
      if (!["INCOME", "EXPENSE"].includes(transactionType)) throw new Error("Transaction type must be INCOME or EXPENSE");
      const currency = (row[mapping.currency || ""] || user.preferredCurrency).toUpperCase();
      const description = row[mapping.description] || "";
      if (!description) throw new Error("Description is required");
      const hash = crypto.createHash("sha256").update(`${date.toISOString()}|${amount}|${currency}|${description}|${transactionType}`).digest("hex");
      if (await prisma.transaction.findUnique({ where: { userId_importHash: { userId: req.userId!, importHash: hash } } })) {
        duplicates++;
        continue;
      }
      const amountBase = await convertAmount(prisma, amount, currency, user.preferredCurrency);
      await prisma.transaction.create({
        data: {
          userId: req.userId!, amount: new Prisma.Decimal(amount), amountBase: new Prisma.Decimal(amountBase.toFixed(2)),
          baseCurrency: user.preferredCurrency, currency, transactionType: transactionType as "INCOME" | "EXPENSE",
          description, date, source: "CSV", importBatchId: batch.id, importHash: hash
        }
      });
      imported++;
    } catch (error) {
      failed++;
      errors.push({ row: index + 2, error: (error as Error).message });
    }
  }
  fs.unlink(req.file.path, () => undefined);
  await prisma.importBatch.update({ where: { id: batch.id }, data: { status: "COMPLETED", importedRows: imported, failedRows: failed, duplicateRows: duplicates } });
  res.json({ totalRows: rows.length, successfullyImported: imported, failedRows: failed, duplicateRows: duplicates, validationErrors: errors, batchId: batch.id });
});

app.post("/api/receipts", upload.single("receipt"), async (req: AuthRequest, res) => {
  if (!req.file) return res.status(400).json({ message: "Receipt image is required" });
  if (!/^image\/(jpeg|png|webp)$/.test(req.file.mimetype)) {
    fs.unlink(req.file.path, () => undefined);
    return res.status(400).json({ message: "Only JPEG, PNG and WebP images are accepted" });
  }
  const suggestedText = "SIMULATED OCR\nStore: Demo Market\nAmount: 1250.00\nDate: " + new Date().toISOString().slice(0, 10);
  const amountMatch = suggestedText.match(/Amount:\s*([\d.]+)/);
  const dateMatch = suggestedText.match(/Date:\s*(\d{4}-\d{2}-\d{2})/);
  fs.unlink(req.file.path, () => undefined);
  res.json({
    simulated: true,
    extractedText: suggestedText,
    suggestion: {
      amount: amountMatch ? Number(amountMatch[1]) : null,
      date: dateMatch ? dateMatch[1] : null,
      description: "Demo Market receipt",
      transactionType: "EXPENSE"
    }
  });
});

app.get("/api/reports/summary", async (req: AuthRequest, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const totals = await prisma.transaction.groupBy({
    by: ["transactionType"],
    where: { userId: req.userId, date: { gte: from, lte: to } },
    _sum: { amountBase: true }
  });
  const income = Number(totals.find((item) => item.transactionType === "INCOME")?._sum.amountBase || 0);
  const expenses = Number(totals.find((item) => item.transactionType === "EXPENSE")?._sum.amountBase || 0);
  res.json({ income, expenses, netCashflow: income - expenses, savings: income - expenses, baseCurrency: (await prisma.user.findUniqueOrThrow({ where: { id: req.userId } })).preferredCurrency });
});

app.get("/api/reports/cashflow", async (req: AuthRequest, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(new Date().getFullYear(), 0, 1);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const transactions = await prisma.transaction.findMany({ where: { userId: req.userId, date: { gte: from, lte: to } }, select: { date: true, transactionType: true, amountBase: true } });
  const map = new Map<string, { date: string; income: number; expenses: number }>();
  for (const transaction of transactions) {
    const date = transaction.date.toISOString().slice(0, 10);
    const entry = map.get(date) || { date, income: 0, expenses: 0 };
    if (transaction.transactionType === "INCOME") entry.income += Number(transaction.amountBase);
    else entry.expenses += Number(transaction.amountBase);
    map.set(date, entry);
  }
  res.json(Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date)));
});

app.get("/api/reports/categories", async (req: AuthRequest, res) => {
  const rows = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: { userId: req.userId, transactionType: "EXPENSE" },
    _sum: { amountBase: true }
  });
  const categoryIds = rows.map((row) => row.categoryId).filter((id): id is string => !!id);
  const categories = await prisma.category.findMany({ where: { id: { in: categoryIds } } });
  res.json(rows.map((row) => ({ name: categories.find((category) => category.id === row.categoryId)?.name || "Uncategorized", value: Number(row._sum.amountBase || 0) })));
});

app.get("/api/reports/budgets", async (req: AuthRequest, res) => {
  res.json(await budgetUtilizations(req.userId!));
});
