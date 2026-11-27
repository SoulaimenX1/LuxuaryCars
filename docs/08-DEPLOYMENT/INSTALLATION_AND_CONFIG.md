# Installation & Environment Configuration

## 1. Prerequisites

- **Node.js:** `24+` (pinned in [`.nvmrc`](../../.nvmrc))
- **PostgreSQL:** `15+` (with `psql`, `pg_dump`, `pg_restore` on `PATH` or standard Windows PostgreSQL 15 install path)
- **npm:** `10+`

## 2. Backend Environment (`backend/.env.example`, Zod-Validated)

Copy `backend/.env.example` to `backend/.env`. Critical groups validated on startup by `backend/src/config/env.schema.ts`:
- **Server:** `NODE_ENV`, `PORT` (`3001`)
- **PostgreSQL:** `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`, `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED`, `DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT_MS`, `DB_POOL_CONNECTION_TIMEOUT_MS`, `DB_STATEMENT_TIMEOUT_MS`, `DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS`
- **Operations & Schedulers:** `DEFAULT_RENTAL_AGENCY_CODE`, `NO_SHOW_GRACE_PERIOD_MINUTES`, `NO_SHOW_SCAN_INTERVAL_MS`, `AUTO_ARCHIVE_SCAN_INTERVAL_MS`, `DISABLE_AUTO_ARCHIVE_SCHEDULER`
- **Mailpit / SMTP & Outbox:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_TIMEOUT_MS`, `MAILPIT_ENABLED`, `MAILPIT_SMTP_HOST` (restricted to localhost), `MAILPIT_SMTP_PORT`, `MAILPIT_HTTP_URL`, `EMAIL_OUTBOX_MAX_ATTEMPTS`, `EMAIL_OUTBOX_BASE_DELAY_MS`, `EMAIL_OUTBOX_SCAN_INTERVAL_MS`, `EMAIL_OUTBOX_ENCRYPTION_KEY` (`>=32` chars)
- **Auth, JWT, WebAuthn & MFA:** `JWT_SECRET` (`>=32` chars), `JWT_ACCESS_EXPIRES_IN_SECONDS`, `JWT_REFRESH_EXPIRES_IN_SECONDS`, `PASSWORD_RESET_EXPIRES_IN_SECONDS`, `EMAIL_VERIFICATION_EXPIRES_IN_SECONDS` (`<=300`), `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN`, `ENABLE_MANDATORY_ADMIN_MFA`, `ADMIN_ELEVATION_IDLE_SECONDS`
- **Stripe & Feature Flags:** `STRIPE_TEST_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`, `ENABLE_DYNAMIC_PRICING`, `ENABLE_PREDICTIVE_ANALYTICS`, `ALLOW_DESTRUCTIVE_DEMO_SEED`

## 3. Frontend Environment (`frontend/.env.example`)

- `NEXT_PUBLIC_API_URL=http://localhost:3001`
- `NEXT_PUBLIC_SITE_URL=http://localhost:3000`

## 4. First-Time Setup Sequence

```bash
cd backend
npm ci
cp .env.example .env
npm run migration:run
node scripts/create-admin.mjs

cd ../frontend
npm ci
cp .env.example .env.local
```
