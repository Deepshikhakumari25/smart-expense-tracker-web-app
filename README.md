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

### Dashboard

<p align="center"><img src="screenshots/final/dashboard.png" width="900" alt="Full desktop dashboard with income and expense summaries, cashflow trend, category chart, recent transactions, and budget utilization"></p>

### Transactions

<p align="center"><img src="screenshots/final/transactions.png" width="900" alt="Desktop transaction management page with add-transaction form and transaction list"></p>

### Categories

<p align="center"><img src="screenshots/final/categories.png" width="900" alt="Desktop category management page"></p>

### Budgets

<p align="center"><img src="screenshots/final/budgets.png" width="900" alt="Desktop budget creation and budget list"></p>

### Reports and Analytics

<p align="center"><img src="screenshots/final/reports.png" width="900" alt="Desktop reports page with income versus expense, category distribution, and budget utilization charts"></p>

### CSV Import

<p align="center"><img src="screenshots/final/csv-import.png" width="900" alt="Desktop CSV import form with file selection and field mapping"></p>

### Recurring Expenses

<p align="center"><img src="screenshots/final/recurring-expenses.png" width="900" alt="Desktop recurring expense rule form and existing recurring rules"></p>

### Mobile Dashboard

<p align="center"><img src="screenshots/final/mobile-dashboard.png" width="390" alt="Full-height responsive mobile dashboard captured at a 390-pixel viewport width"></p>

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
