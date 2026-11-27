# Deployment Architecture — LUXUAR

- **Deployment Topology Diagram:** [`03_DEPLOYMENT_TOPOLOGY.svg`](../04-UML/ARCHITECTURE/03_DEPLOYMENT_TOPOLOGY.svg) ([source](../04-UML/ARCHITECTURE/03_DEPLOYMENT_TOPOLOGY.mmd))

## Runtime Topology

- **Application Tier:** Node.js `24+` (`.nvmrc`) serving compiled Next.js (`next build` Turbopack, port `3000`) and compiled NestJS (`nest build` SWC `node dist/main`, port `3001`).
- **Database Tier:** PostgreSQL `15+` (`luxury_car_rental`) configured with TLS flags (`DB_SSL`), bounded connection pooling (`DB_POOL_MAX=20`), statement timeout (`15s`), and idle-in-transaction timeout (`30s`).
- **CI/CD & Backups:** GitHub Actions workflows [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) and [`.github/workflows/nightly-db-backup.yml`](../../.github/workflows/nightly-db-backup.yml) executing compressed custom-format `pg_dump`, `pg_restore --list` archive TOC checks, and SHA-256 verification.
- **Containerization Note:** This repository does not include a `Dockerfile` or `docker-compose.yml`; deployment targets native Node.js 24+ processes behind a reverse proxy (handling TLS termination and edge HTTP security headers on `:3000`). See [08-DEPLOYMENT](../08-DEPLOYMENT/PRODUCTION_BUILD_AND_RUNTIME.md) for details.
