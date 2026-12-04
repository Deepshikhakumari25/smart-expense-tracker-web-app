# System Architecture

## Runtime
- React 19 and Vite provide the browser application.
- Express exposes JSON REST endpoints.
- Prisma provides PostgreSQL persistence.
- JWT authenticates API requests.
- Zod validates important API inputs.
- Multer handles CSV and receipt uploads.
- Recharts renders dashboard and report charts.
- Docker Compose runs PostgreSQL, API and frontend services.

## Data Flow
The browser calls the API through a reusable Axios client. Protected requests include a JWT bearer token. Controllers and route handlers validate ownership, use Prisma for database operations and return normalized JSON. Browser state is stored only for presentation and authentication; financial records remain in PostgreSQL.
