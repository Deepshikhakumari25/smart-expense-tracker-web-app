# Installation Guide

## Local Development
```powershell
npm install
copy .env.example .env
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Frontend: http://localhost:5173
API: http://localhost:4000

## Docker
The Compose stack publishes PostgreSQL on host port `5433` to avoid conflict with services that already use `5432`.

```powershell
docker compose up --build
docker compose down
```

The API container applies migrations and seeds data before starting.
