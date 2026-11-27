# LUXUAR Backend API

NestJS TypeScript backend powering fleet catalog management, real-time vehicle availability, reservations, active rentals, inspection returns, Stripe & agency finance ledger/PDF documents, WebAuthn Passkeys, Zero-Trust Admin MFA step-up, transactional email outbox, and predictive maintenance/pricing analytics.

## Setup & Configuration

```bash
npm ci
cp .env.example .env
```

All required variables and safe production defaults (PostgreSQL pool sizing, statement/idle-in-tx timeouts, optional TLS, JWT lifetimes, WebAuthn relying party, Mailpit/SMTP outbox, and Stripe keys) are validated at startup via Zod (`src/config/env.schema.ts`).

## Database Provisioning & Migrations

TypeORM runs with `synchronize: false` and `migrationsRun: false`. All schema evolution lives in `src/database/migrations/`.

```bash
# Inspect pending vs applied migrations
npm run migration:show

# Apply pending migrations against the configured database
npm run migration:run

# Revert the most recently applied migration
npm run migration:revert
```

Legacy baseline provisioning (`database/schema.sql` + ordered patches under `database/patches/`) is verified from scratch in `test/maintenance-audit.e2e-spec.ts`.

## Backup & Health Operations

```bash
# Create compressed custom-format backup in backend/backups/ with SHA-256 + pg_restore TOC verification (retains 7)
npm run db:backup

# Re-verify the latest snapshot header, SHA-256 checksum, and pg_restore archive TOC
npm run db:backup:verify

# Inspect table counts, unindexed foreign keys, and never-analyzed tables
npm run db:audit
```

## Running & Testing

```bash
# Development server (watch mode on http://localhost:3001)
npm run start:dev

# Compile production build (dist/)
npm run build
npm run start:prod

# Quality gates & test suites
npm run lint          # oxlint --type-aware src/ test/
npx tsc --noEmit      # strict TypeScript check
npm run test          # Vitest unit suites
npm run test:cov      # Unit suite coverage report
npm run test:e2e      # E2E suites against PostgreSQL (+ Mailpit where configured)
```

For the complete system architecture, API reference (`openapi.yaml`), and Zero-Trust MFA documentation, start at [docs/START_HERE.md](../docs/START_HERE.md) and [docs/05-API/API_REFERENCE.md](../docs/05-API/API_REFERENCE.md).
