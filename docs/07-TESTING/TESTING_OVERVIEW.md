# Testing Documentation & Observed Verification Status

LUXUAR combines **Vitest backend unit tests**, **Vitest real-PostgreSQL E2E integration suites**, **type-aware static analysis (`oxlint`, `eslint`, `tsc`)**, **live HTTP smoke checks**, and **Playwright headless Chromium end-to-end verification**.

## 1. Executed Test & Quality Summary (Verified Run Results)

| Verification Suite | Scope | Latest Executed Status | Source / Runner |
| :--- | :--- | :--- | :--- |
| **Backend Unit Suite** | `45` spec files across all domain services, guards, PDF generator & outbox | **PASS** — `45/45` files, `457/457` tests (`38.01s`) | `cd backend && npm run test` |
| **Backend E2E Suite** | `11` integration suites against real PostgreSQL 15 & Mailpit | **PASS** — `11/11` files, `106/106` tests (`66.59s`) | `cd backend && npm run test:e2e` |
| **Backend Static & Build** | `oxlint --type-aware`, `tsc --noEmit`, `nest build` (SWC) | **PASS** — `0 warnings, 0 errors` (`266` files), `208` compiled | `npm run lint && npx tsc --noEmit && npm run build` |
| **Frontend Static & Build** | ESLint (`--max-warnings=0`), `tsc --noEmit`, `next build` (Turbopack) | **PASS** — `0 warnings, 0 errors`, `103` build route entries | `npx eslint . --max-warnings=0 && npx tsc --noEmit && npm run build` |
| **Database Audit & Backup** | Foreign-key index check, `ANALYZE`, `pg_dump` + `pg_restore --list` + SHA-256 | **PASS** — `0` unindexed FKs, `945` TOC entries verified | `npm run db:audit && npm run db:backup:verify` |
| **HTTP Stack Smoke** | `/health`, home, catalog (`53/53` vehicles), media assets (`272` PNGs), availability | **PASS** — HTTP `200` on all probed paths | `node scripts/smoke-site.mjs` |
| **Playwright Real Interactions** | Public fleet filters, Customer portal + review modal skip, Admin MFA & 8 modules | **PASS** — `0` console errors | `node scripts/verify-real-browser-interactions.mjs` |
| **Exhaustive 76-Check Live Sweep** | Live API (`12`), security (`4`), Mailpit probe, all `38` pages + mobile `390x844`, Guest/Customer/Admin RBAC, & `ADMIN_READ_ONLY` `GET 200`/`PATCH 403` | **PASS** — `76/76` passed (`0` failures, `0` console errs, `0px` overflow) | Ephemeral Playwright & HTTP verification harness |
| **Responsive Visual Layout Audit** | Multi-viewport Light/Dark full CSS audit across public, customer & admin routes | **INCOMPLETE (Timed Out)** — Passed Phase A (`12` Public/Auth routes) & Customer login; exceeded `120s` subprocess timeout during Phase B | `node scripts/css-layout-audit.mjs --phase=final --quick` |
| **Frontend Unit / Component Tests** | Standalone Jest/Vitest component tests under `frontend/` | **NOT PRESENT** — Frontend relies on `tsc`, `eslint`, `next build` & Playwright E2E scripts | `frontend/package.json` |

## 2. Backend E2E Test Suites (`11` Files under `backend/test/`)

| File | Cases Parsed | Core Scenarios Verified |
| :--- | :---: | :--- |
| [`test/admin-zero-trust-mfa.e2e-spec.ts`](../../backend/test/admin-zero-trust-mfa.e2e-spec.ts) | 6 | LUXURYCARS — Zero-Trust Admin MFA & Step-Up Security E2E Suite |
| [`test/app.e2e-spec.ts`](../../backend/test/app.e2e-spec.ts) | 1 | AppController (e2e) |
| [`test/audit-security.e2e-spec.ts`](../../backend/test/audit-security.e2e-spec.ts) | 7 | Audit: Permissions, Agency Data Isolation, Concurrency & Security; 1. Customer/Admin/Staff permissions; 2. Agency Data Isolation; 3. Auth Security & Rate Limiting |
| [`test/availability.e2e-spec.ts`](../../backend/test/availability.e2e-spec.ts) | 34 | AvailabilityService (PostgreSQL réel) |
| [`test/f18-finance.e2e-spec.ts`](../../backend/test/f18-finance.e2e-spec.ts) | 14 | F18 End-to-End Validation (Disposable Database & Real HTTP APIs); 1. RBAC Security & Access Control; 2. Payment Processing & Ledger Validation; 3. Security Deposit Escrow Hold; 4. Vehicle Return & Inspection Penalties; 5. Deposit Settlement & Automated Refund Ledger; 6. Sequential Invoicing & Legal Documents |
| [`test/finance.e2e-spec.ts`](../../backend/test/finance.e2e-spec.ts) | 3 | FinanceService isolated PostgreSQL workflows |
| [`test/maintenance-audit.e2e-spec.ts`](../../backend/test/maintenance-audit.e2e-spec.ts) | 6 | Issue 08 — journal d’audit de maintenance (PostgreSQL réel) |
| [`test/rate-limit.e2e-spec.ts`](../../backend/test/rate-limit.e2e-spec.ts) | 5 | Limitation de débit (PostgreSQL réel + NestJS) |
| [`test/returns.e2e-spec.ts`](../../backend/test/returns.e2e-spec.ts) | 2 | ReturnsService isolated PostgreSQL lifecycle |
| [`test/security.e2e-spec.ts`](../../backend/test/security.e2e-spec.ts) | 15 | Sécurité HTTP (PostgreSQL réel + NestJS) |
| [`test/stripe-booking-lifecycle.e2e-spec.ts`](../../backend/test/stripe-booking-lifecycle.e2e-spec.ts) | 13 | Stripe Booking Lifecycle & Webhook Verification (HTTP APIs) |

## 3. Backend Unit Test Suites (`45` Files under `backend/src/`)

| Unit Spec File | `describe` Blocks | Explicit `it` Cases |
| :--- | :--- | :---: |
| [`admin-customers/admin-customers.service.spec.ts`](../../backend/src/admin-customers/admin-customers.service.spec.ts) | AdminCustomersService — account status | 6 |
| [`admin-security/admin-security.service.spec.ts`](../../backend/src/admin-security/admin-security.service.spec.ts) | AdminSecurityService; sanitizeAuditValues | 5 |
| [`app.controller.spec.ts`](../../backend/src/app.controller.spec.ts) | AppController; root | 1 |
| [`auth/auth.service.spec.ts`](../../backend/src/auth/auth.service.spec.ts) | AuthService | 13 |
| [`auth/guards/jwt-auth.guard.spec.ts`](../../backend/src/auth/guards/jwt-auth.guard.spec.ts) | JwtAuthGuard | 5 |
| [`auth/guards/roles.guard.spec.ts`](../../backend/src/auth/guards/roles.guard.spec.ts) | RolesGuard | 4 |
| [`auth/mfa/admin-step-up.service.spec.ts`](../../backend/src/auth/mfa/admin-step-up.service.spec.ts) | AdminStepUpService & Zero-Trust MFA Enforcement Unit Tests | 12 |
| [`auth/mfa/mfa-e2e-readiness.spec.ts`](../../backend/src/auth/mfa/mfa-e2e-readiness.spec.ts) | LUXURYCARS — Comprehensive MFA Readiness Validation; 1. Pre-Auth & Flow: Password -> Pre-Auth -> MFA Session | 7 |
| [`auth/mfa/mfa.service.spec.ts`](../../backend/src/auth/mfa/mfa.service.spec.ts) | MFA & Assurance Foundation Unit Tests; 1. Pre-Auth Tokens & Claims | 9 |
| [`auth/passkeys/passkeys.service.spec.ts`](../../backend/src/auth/passkeys/passkeys.service.spec.ts) | PasskeysService & PasskeyStorageService (Hardened Fail-Closed); AAGUID Normalization | 9 |
| [`auth/rate-limit/auth-rate-limit.guard.spec.ts`](../../backend/src/auth/rate-limit/auth-rate-limit.guard.spec.ts) | AuthRateLimitGuard | 7 |
| [`auth/rate-limit/auth-rate-limiter.service.spec.ts`](../../backend/src/auth/rate-limit/auth-rate-limiter.service.spec.ts) | AuthRateLimiter | 4 |
| [`availability/realtime-availability.spec.ts`](../../backend/src/availability/realtime-availability.spec.ts) | P6 Real-Time Vehicle Availability & Concurrency Guard; 1. Authoritative Real-Time Block Resolution | 7 |
| [`dashboard/dashboard-intelligence.spec.ts`](../../backend/src/dashboard/dashboard-intelligence.spec.ts) | Phase 2: Business Intelligence & Reporting | 7 |
| [`dashboard/fleet-maintenance-intelligence.spec.ts`](../../backend/src/dashboard/fleet-maintenance-intelligence.spec.ts) | Phase 3 — Fleet Health & Predictive Maintenance Intelligence | 8 |
| [`dashboard/operations-risk-monitor.spec.ts`](../../backend/src/dashboard/operations-risk-monitor.spec.ts) | OperationsRiskMonitorService; 1. Risk Detection Engine | 15 |
| [`dashboard/predictive-analytics-security.spec.ts`](../../backend/src/dashboard/predictive-analytics-security.spec.ts) | P7 Predictive Analytics & Security Guardrails; 1. Feature Flag & Standby State (OFF by Default) | 12 |
| [`dashboard/pricing-demand-intelligence.spec.ts`](../../backend/src/dashboard/pricing-demand-intelligence.spec.ts) | PricingDemandIntelligenceService | 7 |
| [`delivery/delivery.queries.spec.ts`](../../backend/src/delivery/delivery.queries.spec.ts) | buildSideFingerprint; validateQuoteForBooking | 11 |
| [`finance/finance.service.spec.ts`](../../backend/src/finance/finance.service.spec.ts) | FinanceService state changes | 14 |
| [`finance/luxury-pdf.spec.ts`](../../backend/src/finance/luxury-pdf.spec.ts) | LUXUAR Luxury PDF Generator; Official Rental Contract (Strictly 2 Pages A4) | 7 |
| [`finance/stripe-auto-activate.spec.ts`](../../backend/src/finance/stripe-auto-activate.spec.ts) | StripePaymentService: autoActivateConfirmedRentals (BUG-001 Regression) | 3 |
| [`notifications/email-outbox.service.spec.ts`](../../backend/src/notifications/email-outbox.service.spec.ts) | EmailOutboxService & SMTP security configuration | 11 |
| [`notifications/inbox.service.spec.ts`](../../backend/src/notifications/inbox.service.spec.ts) | InboxService — permissions et notifications | 6 |
| [`notifications/luxuar-email-template.spec.ts`](../../backend/src/notifications/luxuar-email-template.spec.ts) | LuxuarEmailTemplate | 5 |
| [`premium/premium-delivery.spec.ts`](../../backend/src/premium/premium-delivery.spec.ts) | PremiumService agency-only pickup and return | 2 |
| [`premium/premium.locations.spec.ts`](../../backend/src/premium/premium.locations.spec.ts) | PremiumService agency-only rental quotations | 5 |
| [`premium/premium.service.spec.ts`](../../backend/src/premium/premium.service.spec.ts) | PremiumService secure quotation; PremiumService admin extras and promotions | 20 |
| [`pricing/admin-pricing.spec.ts`](../../backend/src/pricing/admin-pricing.spec.ts) | Admin Dynamic Pricing Control & Security; 1. RBAC & Mandatory MFA Guard Enforcement | 16 |
| [`pricing/dynamic-pricing.service.spec.ts`](../../backend/src/pricing/dynamic-pricing.service.spec.ts) | DynamicPricingService; Feature Flag | 20 |
| [`pricing/pricing-access-security.spec.ts`](../../backend/src/pricing/pricing-access-security.spec.ts) | Pricing & Intelligence Access Control (RBAC + MFA); 1. Unauthenticated & Non-Admin Access Denial (401 / 403) | 4 |
| [`rentals/rentals.service.spec.ts`](../../backend/src/rentals/rentals.service.spec.ts) | RentalsService.startRental; RentalsService — consultation des locations | 38 |
| [`reservations/auto-archive.spec.ts`](../../backend/src/reservations/auto-archive.spec.ts) | Automatic Reservation Archiving (Disposable DB Integration) | 11 |
| [`reservations/no-show.service.spec.ts`](../../backend/src/reservations/no-show.service.spec.ts) | NoShowService | 5 |
| [`reservations/reservations-admin.service.spec.ts`](../../backend/src/reservations/reservations-admin.service.spec.ts) | ReservationsAdminService | 37 |
| [`reservations/reservations.service.spec.ts`](../../backend/src/reservations/reservations.service.spec.ts) | ReservationsService; ReservationsService.issueMyCheckInCode | 18 |
| [`returns/returns.service.spec.ts`](../../backend/src/returns/returns.service.spec.ts) | ReturnsService.registerReturn | 4 |
| [`settings/settings.service.spec.ts`](../../backend/src/settings/settings.service.spec.ts) | SettingsService; getSettings | 5 |
| [`users/users.profile.spec.ts`](../../backend/src/users/users.profile.spec.ts) | UsersService - Profile Management | 4 |
| [`users/users.service.spec.ts`](../../backend/src/users/users.service.spec.ts) | UsersService | 3 |
| [`vehicle-movements/vehicle-location.spec.ts`](../../backend/src/vehicle-movements/vehicle-location.spec.ts) | recordVehicleLocation; requireDestination | 5 |
| [`vehicles/brand-logos.spec.ts`](../../backend/src/vehicles/brand-logos.spec.ts) | Brand Logo Storage & Security Validation | 8 |
| [`vehicles/vehicle-maintenance.spec.ts`](../../backend/src/vehicles/vehicle-maintenance.spec.ts) | Mini Maintenance Management — Manual Vehicle Maintenance | 6 |
| [`vehicles/vehicle-media.spec.ts`](../../backend/src/vehicles/vehicle-media.spec.ts) | vehicle photo media | 3 |
| [`zones/zones.queries.spec.ts`](../../backend/src/zones/zones.queries.spec.ts) | helpers géographiques purs; findEligibleZone | 22 |
