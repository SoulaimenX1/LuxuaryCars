# Project Overview — LUXUAR

## 1. Introduction

**LUXUAR** is a full-stack luxury automotive rental, showroom showcase, online/agency booking, financial ledger, and fleet operations platform built with **Next.js 16.3.8**, **NestJS 12**, **TypeScript**, and **PostgreSQL 15+**.

## 2. Project Objectives

- Provide an editorial showroom experience across **Porcelaine** (light) and **Obsidienne** (dark) visual themes on desktop and mobile viewports (`320px–1920px`).
- Prevent booking race conditions and vehicle double-booking mathematically inside PostgreSQL via `btree_gist` `EXCLUDE` constraints and bidirectional maintenance overlap triggers.
- Enforce server-side price authority: all daily tariffs, dynamic pricing adjustments, extras, promo rebates, VAT, and deposits are computed exclusively on NestJS/PostgreSQL.
- Protect sensitive administrative mutations using Zero-Trust security: Argon2 password hashes, short-lived JWTs with rotating refresh tokens, FIDO2 WebAuthn Passkeys, hashed single-use recovery codes, 30-minute DB-backed step-up elevation (`admin_mfa_elevations`), and 120-second fresh verification on critical changes.
- Deliver automated commercial A4 PDF documents (Commercial Invoices, 2-page Rental Contracts, Official Payment Receipts) via a zero-dependency native PDF 1.4 generator (`luxury-pdf.ts`).

## 3. Technologies Used (Verified Package Manifests)

| Layer | Technologies & Verified Versions |
| :--- | :--- |
| **Frontend & BFF** | Next.js `16.3.8` (Turbopack App Router), React `19.2.8`, TypeScript `^5`, Tailwind CSS `^4`, `@simplewebauthn/browser` `^13.3.0`, `lucide-react` `^1.62.0` |
| **Backend API** | NestJS `^12.0.1`, Express `5`, TypeScript `^6.0.2`, TypeORM `^1.1.1`, Zod `^4.6.5`, `@simplewebauthn/server` `^13.3.3`, `argon2` `^0.45.1`, `stripe` `^23.0.1` |
| **Database** | PostgreSQL `15+` (`pg` `^8.23.1`), extensions `citext` `1.6` & `btree_gist` `1.7` |
| **Testing & Tooling** | Vitest `^4.1.2`, `supertest` `^7.0.0`, `oxlint` `^1.58.0` (`--type-aware`), ESLint `^9`, `playwright-core` `^1.64.1` |
| **CI/CD & Runtime** | Node.js `24+` (`.nvmrc`), GitHub Actions (`ci.yml`, `nightly-db-backup.yml`), `pg_dump` / `pg_restore` |

## 4. Major Functionalities

1. **Authentication & Security:** Customer registration, `<= 300s` email verification, `3600s` password reset, JWT access/refresh rotation, WebAuthn Passkeys, MFA challenge & step-up elevation.
2. **Fleet Catalog & Media:** Hierarchical `brands` -> `categories` -> `vehicle_models` -> `vehicles`, primary/gallery image uploads, brand emblems, editorial & verified customer reviews.
3. **Real-Time Availability:** Live calendar inspection, conflict checking against confirmed bookings/maintenance/turnaround buffers, and alternative vehicle recommendations.
4. **Quotes & Dynamic Pricing:** Time-limited `delivery_quotes`, master dynamic pricing toggle, predictive pricing-demand recommendations, simulation, apply & rollback.
5. **Reservations & Scheduling:** 13-status lifecycle, admin approval/rejection, edit preview, archive/restore, `NoShowService` auto-cancellation, and `ReservationAutoArchiveService`.
6. **Payments, Deposits & Invoices:** Stripe Checkout + HMAC webhooks (`stripe_processed_events` idempotency), manual agency payments, security deposit hold & settlement, additional charges, and A4 PDF invoices/contracts/receipts.
7. **Active Rentals, Returns & Maintenance:** One-time handover check-in PIN, odometer anti-regression trigger, rental extensions, physical return inspection, damage photo uploads, cleaning preparation release, and predictive maintenance.
8. **Customer CRM & Notifications:** Customer suspension/reactivation, driver KYC profile, real-time SSE inbox (`/notifications/inbox/stream`), T-48h/T-24h/T-2h reminders, and AES-256-GCM encrypted email outbox with post-delivery redaction.

## 5. User Roles

- **Visitor (Unauthenticated):** Public fleet showcase, filters, availability search, auth workflows.
- **Customer (`customer`):** Personal `/account/**` portal, booking, payment, PDF documents, favorites, loyalty, reviews, personal notifications.
- **Staff (`staff`):** Operational showroom access (`/admin/rentals`, `/admin/returns`, `/admin/reservations`) guarded by MFA step-up on mutations.
- **Administrator (`admin`):** Full `/admin/**` control across `ADMIN_READ_ONLY`, `ADMIN_VERIFIED` (`1800s`), and Fresh Step-Up (`<= 120s`) tiers.
