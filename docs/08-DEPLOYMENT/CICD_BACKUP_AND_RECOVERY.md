# CI/CD, PostgreSQL Backups, Break-Glass Recovery & Troubleshooting

## 1. GitHub Actions Pipelines

- **CI Pipeline ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)):** Triggers on push/PR to `main`/`master`. Runs `backend` (`oxlint`, `tsc --noEmit`, syntax checks on `database-audit.mjs` & `backup-db.mjs`, `vitest run`, `nest build`) and `frontend` (`eslint --max-warnings=0`, `tsc --noEmit`, `next build`).
- **Nightly DB Backup ([`.github/workflows/nightly-db-backup.yml`](../../.github/workflows/nightly-db-backup.yml)):** Runs at `02:30 UTC` when `ENABLE_SCHEDULED_DB_BACKUP == 'true'`. Installs PostgreSQL 15 client tools, creates compressed custom-format archive (`npm run db:backup`), verifies archive TOC & SHA-256 (`npm run db:backup:verify`), and uploads artifacts for `7` days.

## 2. Manual Backup, Audit & Operational Scripts

- **Backup & Verify:** `cd backend && npm run db:backup && npm run db:backup:verify` (`scripts/backup-db.mjs`)
- **Database Integrity Audit:** `cd backend && npm run db:audit` (`database-audit.mjs`)
- **Seeding / Media Utilities (`backend/scripts/`):** `create-admin.mjs`, `issue-admin-enrollment.mjs`, `recover-admin-mfa.mjs`, `inspect-db.mjs`, `seed-luxury-catalog.mjs`, `seed-vehicle-images.mjs`, `apply-local-photos.mjs`, `repair-missing-vehicle-photos.mjs`, `seed-four-demo-reservations.mjs`, `seed-demo-data.mjs`, `apply-patch.mjs`, `verify-full-workflow.mjs`.

## 3. Troubleshooting Common Operational Issues

| Symptom | Root Cause | Verified Resolution |
| :--- | :--- | :--- |
| `403 ADMIN_MFA_STEP_UP_REQUIRED` on admin mutation | Session is `ADMIN_READ_ONLY` or 30m elevation expired | Complete Passkey or Recovery Code challenge via `/mfa/verify` |
| `403 FRESH_PASSKEY_REQUIRED` on `PATCH /admin/settings` | Elevation older than `120s` | Re-verify Passkey/Step-Up within 120s before saving settings |
| Admin lost all Passkeys & Recovery Codes | Locked out of step-up elevation | Run host break-glass CLI: `node backend/scripts/recover-admin-mfa.mjs --email=<admin>` |
| `400 Bad Request` on `GET /vehicles/available` | Sent ISO datetimes or `pickupAt` instead of `from`/`to` | Pass `?from=YYYY-MM-DD&to=YYYY-MM-DD` (`CheckAvailabilityDto`) |
| Overdue unpaid reservation blocking vehicle | `awaiting_payment` hold still active before 30s expiry sweep | Trigger `POST /finance/stripe/admin/check-expired` or wait for 30s sweep |
