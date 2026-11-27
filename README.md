# LUXUAR — Luxury Car Rental Platform

Full-stack luxury automotive rental, showroom booking, financial settlement, Zero-Trust security, and fleet operations platform built with **Next.js `16.3.8`**, **NestJS `12`**, **TypeScript**, and **PostgreSQL `15+`**.

## Documentation Entry Point

Start with **[docs/START_HERE.md](docs/START_HERE.md)** for the complete technical architecture, functional specifications, UML diagrams, full 92-table PostgreSQL documentation, OpenAPI 3.1 specification, Zero-Trust security model, testing evidence, and deployment guides:

- [Project Overview & Architecture](docs/01-SYSTEM/PROJECT_OVERVIEW.md)
- [16 Functional Modules](docs/02-FUNCTIONALITIES/README.md)
- [Database Overview & Full Data Dictionary](docs/03-DATABASE/DATABASE_OVERVIEW.md)
- [UML Diagrams (Use Case, Class, Sequence, Activity, State, Architecture)](docs/04-UML/ARCHITECTURE/01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.md)
- [API Reference & OpenAPI 3.1](docs/05-API/API_REFERENCE.md) · [openapi.yaml](docs/05-API/openapi.yaml)
- [Zero-Trust Security & Break-Glass MFA Recovery](docs/06-SECURITY/ZERO_TRUST_MFA_AND_PASSKEYS.md)
- [Testing Report](docs/07-TESTING/TESTING_OVERVIEW.md)
- [Deployment, Backups & Troubleshooting](docs/08-DEPLOYMENT/INSTALLATION_AND_CONFIG.md)
- [Audit & Documentation Rebuild Report](docs/AUDIT_AND_DOCUMENTATION_REPORT.md)

## Repository Structure

```text
.
├── .github/workflows/       # CI quality gates & nightly PostgreSQL backup workflows
├── backend/                 # NestJS 12 REST/SSE API, TypeORM migrations, Stripe, MFA & PDF engine
│   ├── database/            # Baseline SQL schema & historical numbered SQL patches
│   ├── public/              # Static brand storage
│   ├── scripts/             # Backup/verify, admin MFA break-glass recovery, seeding & ops CLIs
│   ├── src/                 # Modular domain services, TypeORM entities, guards & 45 unit test suites
│   └── test/                # 11 Vitest end-to-end suites against live PostgreSQL & Mailpit
├── docs/                    # Rebuilt documentation portal (START_HERE.md through 08-DEPLOYMENT)
├── frontend/                # Next.js 16.3.8 App Router UI (38 pages) & BFF layer (95 /api routes)
├── scripts/                 # Live HTTP smoke & Playwright E2E/layout verification scripts
├── CONTRIBUTING.md
├── SECURITY.md
├── .editorconfig
└── .nvmrc
```

## Quick Start

```bash
# 1. Backend API (http://localhost:3001)
cd backend
npm ci
cp .env.example .env
npm run migration:run
node scripts/create-admin.mjs
npm run start:dev

# 2. Frontend Web App (http://localhost:3000)
cd ../frontend
npm ci
cp .env.example .env.local
npm run dev
```

## License

Private — All rights reserved.
