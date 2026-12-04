import { PrismaClient } from "@prisma/client";
import { env } from "../config/env";

const demoRates: Record<string, number> = {
  INR: 1,
  USD: 83,
  EUR: 90,
  GBP: 105,
  AED: 22.6
};

export async function convertAmount(
  prisma: PrismaClient,
  amount: number,
  currency: string,
  baseCurrency: string
) {
  const from = currency.toUpperCase();
  const to = baseCurrency.toUpperCase();
  if (from === to) return amount;

  let rate: number | undefined;
  if (env.EXCHANGE_RATE_PROVIDER !== "demo") {
    try {
      const response = await fetch(`${env.EXCHANGE_RATE_API_URL}/latest?from=${from}&to=${to}`);
      if (response.ok) {
        const data = await response.json() as { rates?: Record<string, number> };
        rate = data.rates?.[to];
      }
    } catch {
      rate = undefined;
    }
  }

  if (rate === undefined) {
    const fromToInr = demoRates[from];
    const toToInr = demoRates[to];
    if (!fromToInr || !toToInr) throw new Error(`Unsupported currency: ${from} or ${to}`);
    rate = fromToInr / toToInr;
  }

  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  await prisma.exchangeRate.upsert({
    where: { base_quote_date: { base: from, quote: to, date } },
    update: { rate },
    create: { base: from, quote: to, rate, date, provider: env.EXCHANGE_RATE_PROVIDER }
  });
  return amount * rate;
}
