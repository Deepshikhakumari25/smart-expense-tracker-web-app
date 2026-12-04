# Portfolio Presentation

## LinkedIn post
I’m happy to share my Smart Expense Tracker, a full-stack personal finance application built to make income, expense, budget and cashflow management easier.

The project uses React 19 and Vite on the frontend, Express and TypeScript on the backend, Prisma with PostgreSQL for persistence, and Docker for reproducible deployment. It includes JWT authentication, transaction and category CRUD, weekly and monthly budgets, recurring rules, CSV imports, reports and charts, notification handling, PWA support, and a clearly labeled simulated receipt-OCR flow.

Phase 1 verification included 9 passing backend tests and 4 passing frontend tests, with live database, API, Docker, CSV import and recurring-idempotency checks.

This project was a valuable opportunity to work across database design, API security, background-style automation, financial calculations and responsive portfolio presentation.

#React #NodeJS #Express #PostgreSQL #Prisma #Docker #PWA #FinTech #FullStackDevelopment

## Instagram caption
Built a full-stack Smart Expense Tracker with React, Express, Prisma and PostgreSQL. Track spending, create budgets, import CSVs, schedule recurring expenses and visualize financial trends.

#SmartExpenseTracker #FinTech #React #NodeJS #PostgreSQL #FullStack #Docker #PWA

## Resume project description
Developed and deployed a full-stack Smart Expense Tracker using React, Express, TypeScript, Prisma and PostgreSQL. Implemented JWT authentication, transaction/category/budget CRUD, recurring rules, CSV import with duplicate detection, base-currency reporting, notification management, PWA assets and Docker Compose deployment. Added Jest/Supertest and Vitest/React Testing Library coverage.

## Interview explanation
The application separates the React client from a typed Express API and stores all financial records in PostgreSQL through Prisma. JWT middleware protects user-scoped resources, Zod validates inputs and all monetary transactions use explicit income/expense types with positive amounts and historical base-currency conversion fields. The CSV importer validates and deduplicates rows, the recurring worker creates due transactions in database transactions and the reports calculate from actual records.

## Technical highlights
- User-isolated database relationships and financial decimal precision
- JWT authentication and invalid-token handling
- Rule-based categorization with a future ML integration boundary
- Duplicate-safe CSV import
- Idempotent recurring transaction generation
- Historical exchange-rate storage
- Docker health checks and migration startup
- Responsive PWA shell

## Challenges and solutions
- PostgreSQL port conflicts were resolved by publishing the project database on host port `5433` while retaining internal port `5432`.
- Windows host test environments were stabilized with explicit test setup and jsdom/localStorage handling.
- Multer CSV mapping JSON is now validated safely with temporary upload cleanup.
- Frontend login state was changed from a hard reload to an auth-change event.
