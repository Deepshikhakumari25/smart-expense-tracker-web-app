# API Documentation

## Authentication
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PATCH /api/auth/me`
- `POST /api/auth/logout`

## Protected Resources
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

Protected requests use `Authorization: Bearer <JWT>`.

## Reporting and Import
Transaction filters include date range, category, transaction type, currency, source, search and pagination. CSV import accepts a `file` multipart field and optional JSON `mapping` field. The receipt endpoint accepts an image and returns labeled simulation data.
