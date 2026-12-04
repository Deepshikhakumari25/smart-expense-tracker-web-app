# Smart Expense Tracker

![License](https://img.shields.io/badge/license-MIT-green)
![Frontend](https://img.shields.io/badge/frontend-React%2019-61DAFB)
![Backend](https://img.shields.io/badge/backend-Express%20%2B%20TypeScript-3178C6)
![Database](https://img.shields.io/badge/database-PostgreSQL%2016-336791)
![Docker](https://img.shields.io/badge/container-Docker-2496ED)

A full-stack FinTech personal and SMB expense management application built with React, Express, Prisma, and PostgreSQL.

## Features
- JWT registration/login and protected, user-isolated APIs
- Transaction CRUD, filtering, pagination, search, and sorting
- Categories, weekly/monthly budgets, utilization, and budget notifications
- Multiple currencies with historical exchange-rate records
- CSV import with mapping, preview, duplicate detection, and validation summaries
- Clearly labeled simulated receipt OCR
- Rule-based automatic categorization and future ML stub boundary
- Daily, weekly, monthly, and yearly recurring rules with a cron worker
- Dashboard and report analytics
- Responsive PWA with offline app-shell messaging
- Docker Compose deployment

## Screenshots

### Dashboard Overview

<p align="center"><img src="screenshots/03_dashboard_overview.png" width="850" alt="Dashboard overview with income, expense, cashflow and category charts"></p>

### Transaction Management

<p align="center"><img src="screenshots/05_transaction_management.png" width="850" alt="Transaction management page"></p>

### Budget Management

<p align="center"><img src="screenshots/08_budget_management.png" width="850" alt="Budget management page"></p>

### Expense Analytics and Reports

<p align="center"><img src="screenshots/10_cashflow_analytics.png" width="850" alt="Cashflow and category expense analytics"></p>

### CSV Import

<p align="center"><img src="screenshots/14_csv_import.png" width="850" alt="CSV import page"></p>

### Recurring Expenses

<p align="center"><img src="screenshots/13_recurring_expenses.png" width="850" alt="Recurring expense rules page"></p>

### Mobile Responsive View

<p align="center"><img src="screenshots/19_mobile_responsive.png" width="320" alt="Full-height mobile responsive dashboard"></p>

See [screenshots/README.md](screenshots/README.md) for all 20 screenshots.

## Documentation
- [Project overview](docs/PROJECT_OVERVIEW.md)
- [System architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API documentation](docs/API_DOCUMENTATION.md)
- [Installation guide](docs/INSTALLATION_GUIDE.md)
- [Testing report](docs/TESTING_REPORT.md)
- [Future enhancements](docs/FUTURE_ENHANCEMENTS.md)

## Stack
React 19, Vite, Recharts, Tailwind-compatible utility styling, Express, TypeScript, Prisma, PostgreSQL 16, JWT, Zod, Jest, Supertest, Vitest, Docker.

## Architecture
The monorepo separates `apps/api`, `apps/web`, and shared package locations. API services are modularized for authentication, currency conversion, categorization, recurring jobs, imports, and reports.

## Database
Prisma models include User, Category, Transaction, Budget, RecurringRule, Notification, ExchangeRate, and ImportBatch. Financial values use `Decimal(18,2)`; transaction types are explicit and amounts are positive.

## API
Authentication:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PATCH /api/auth/me`

Main resources:
- `/api/categories`
- `/api/transactions`
- `/api/budgets`
- `/api/recurring`
- `/api/notifications`
- `/api/import/csv`
- `/api/receipts`
- `/api/reports/summary`
- `/api/reports/cashflow`
- `/api/reports/categories`
- `/api/reports/budgets`

All resource routes require `Authorization: Bearer <token>`.

## Local setup
```powershell
copy .env.example .env
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Frontend: `http://localhost:5173`
API: `http://localhost:4000`
Health: `http://localhost:4000/api/health`

Demo account: `demo@expense.local` / `Demo@123`

## Docker
```powershell
docker compose up --build
docker compose down
```

PostgreSQL is published on host port `5433`; containers communicate internally over port `5432`. This avoids conflicts with shared local PostgreSQL services.

PostgreSQL health checks and Prisma migrations run as part of the Compose setup.

## Testing
```powershell
npm test
npm run build
```

API tests use Jest/Supertest. Frontend tests use Vitest/React Testing Library.

## Currency mode
Set `EXCHANGE_RATE_PROVIDER=demo` for built-in demo rates, or configure a provider URL through `EXCHANGE_RATE_API_URL`. Live provider calls fall back to demo rates when unavailable. Demo mode is explicitly returned by the health endpoint.

## Limitations
- Receipt OCR is simulated; it does not use a trained OCR model.
- ML categorization is not implemented.
- CSV imports run synchronously and are suitable for local/small imports.
- API responses and auth state must not be considered an audit-grade financial ledger.
