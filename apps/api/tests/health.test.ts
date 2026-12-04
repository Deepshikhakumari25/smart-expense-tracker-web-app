import request from "supertest";
import { app, prisma, runRecurringJob } from "../src/app";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env";

const testEmail = `phase1-${Date.now()}@expense.test`;
let userId = "";
let token = "";
let categoryId = "";
let transactionId = "";
let budgetId = "";

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      name: "Phase One Test",
      email: testEmail,
      password: await bcrypt.hash("Test@12345", 4),
      preferredCurrency: "INR"
    }
  });
  userId = user.id;
  token = jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: "1h" });
  const category = await prisma.category.create({
    data: { name: "Test Food", type: "EXPENSE", icon: "utensils", userId }
  });
  categoryId = category.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: testEmail } });
  await prisma.$disconnect();
});

describe("API health", () => {
  it("returns service status and exchange-rate mode", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(["demo-rates", "live-rates"]).toContain(response.body.mode);
  });

  it("rejects protected transaction access without a token", async () => {
    const response = await request(app).get("/api/transactions");
    expect(response.status).toBe(401);
  });

  it("authenticates and returns the current test user", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.email).toBe(testEmail);
  });

  it("performs transaction create, update, list and delete", async () => {
    const created = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${token}`)
      .send({ amount: 450, currency: "INR", transactionType: "EXPENSE", description: "Zomato test", categoryId, date: new Date().toISOString(), source: "MANUAL" });
    expect(created.status).toBe(201);
    transactionId = created.body.id;

    const updated = await request(app)
      .patch(`/api/transactions/${transactionId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ amount: 475 });
    expect(updated.status).toBe(200);
    expect(Number(updated.body.amount)).toBe(475);

    const listed = await request(app)
      .get("/api/transactions?page=1&limit=10")
      .set("Authorization", `Bearer ${token}`);
    expect(listed.status).toBe(200);
    expect(listed.body.items.some((item: { id: string }) => item.id === transactionId)).toBe(true);

    const removed = await request(app)
      .delete(`/api/transactions/${transactionId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(removed.status).toBe(204);
  });

  it("creates, updates, lists and deletes categories", async () => {
    const created = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Test Category", type: "EXPENSE", icon: "tag" });
    expect(created.status).toBe(201);

    const updated = await request(app)
      .patch(`/api/categories/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Category" });
    expect(updated.status).toBe(200);

    const list = await request(app).get("/api/categories").set("Authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.some((item: { id: string }) => item.id === created.body.id)).toBe(true);

    expect((await request(app).delete(`/api/categories/${created.body.id}`).set("Authorization", `Bearer ${token}`)).status).toBe(204);
  });

  it("creates, updates and deletes a budget", async () => {
    const created = await request(app)
      .post("/api/budgets")
      .set("Authorization", `Bearer ${token}`)
      .send({ categoryId, period: "MONTHLY", amount: 1000, currency: "INR", startOn: new Date().toISOString() });
    expect(created.status).toBe(201);
    budgetId = created.body.id;

    const updated = await request(app)
      .patch(`/api/budgets/${budgetId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ amount: 1250 });
    expect(updated.status).toBe(200);
    expect(Number(updated.body.amount)).toBe(1250);

    expect((await request(app).delete(`/api/budgets/${budgetId}`).set("Authorization", `Bearer ${token}`)).status).toBe(204);
  });

  it("imports a valid CSV and detects the duplicate", async () => {
    const csv = "date,description,amount,type,currency\n2026-12-04,Phase One Import,321,EXPENSE,INR";
    const first = await request(app)
      .post("/api/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from(csv), { filename: "phase-one.csv", contentType: "text/csv" });
    expect(first.status).toBe(200);
    expect(first.body.successfullyImported).toBe(1);

    const second = await request(app)
      .post("/api/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from(csv), { filename: "phase-one-repeat.csv", contentType: "text/csv" });
    expect(second.status).toBe(200);
    expect(second.body.duplicateRows).toBe(1);
  });

  it("returns summary, category and budget reports", async () => {
    const summary = await request(app).get("/api/reports/summary").set("Authorization", `Bearer ${token}`);
    const categories = await request(app).get("/api/reports/categories").set("Authorization", `Bearer ${token}`);
    const budgets = await request(app).get("/api/reports/budgets").set("Authorization", `Bearer ${token}`);
    expect(summary.status).toBe(200);
    expect(summary.body).toEqual(expect.objectContaining({ income: expect.any(Number), expenses: expect.any(Number), netCashflow: expect.any(Number) }));
    expect(categories.status).toBe(200);
    expect(budgets.status).toBe(200);
  });

  it("runs recurring test data once and prevents a duplicate rerun", async () => {
    const rule = await prisma.recurringRule.create({
      data: {
        userId,
        amount: 111,
        currency: "INR",
        categoryId,
        description: "Phase One Recurring Test",
        frequency: "DAILY",
        nextRun: new Date(Date.now() - 60_000),
        active: true
      }
    });
    await runRecurringJob();
    await runRecurringJob();

    const transactions = await prisma.transaction.count({
      where: { userId, recurringId: rule.id, source: "RECURRING" }
    });
    expect(transactions).toBe(1);
  });
});
