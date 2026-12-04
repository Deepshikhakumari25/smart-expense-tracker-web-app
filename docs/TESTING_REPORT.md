# Testing Report

## Backend
Jest and Supertest verify health, JWT protection, current-user authentication, transaction CRUD, category CRUD, budget CRUD, CSV duplicate handling, reports and recurring-worker idempotency.

## Frontend
Vitest and React Testing Library verify login, registration, login submission and protected authentication behavior.

## Docker
Docker Compose starts PostgreSQL, API and frontend services. PostgreSQL health checks gate API startup.

## Evidence
The final verification run includes 9 passing backend tests and 4 passing frontend tests, plus live HTTP/API integration checks and Docker startup verification.
