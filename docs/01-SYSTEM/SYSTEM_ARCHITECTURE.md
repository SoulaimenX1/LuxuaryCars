# System Architecture — LUXUAR

- **Visual Diagram:** [`01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.svg`](../04-UML/ARCHITECTURE/01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.svg) ([source](../04-UML/ARCHITECTURE/01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.mmd))

## 1. Frontend & BFF Communication (Next.js `16.3.8`, Port `3000`)

Browser requests pass through `frontend/src/proxy.ts` before reaching any App Router page (`38` pages across `12` layouts). The proxy checks HTTP-only `access_token` and `refresh_token` cookies, transparently performs deduplicated token rotation when `access_token` expires within `30s`, and enforces role-specific route redirects before server/client rendering.

Data fetching and mutations flow through **`95` Next.js BFF API routes** under `frontend/src/app/api/**`:
- BFF handlers extract `access_token` from HTTP-only server cookies (`resolveAccessToken`) so JWTs are never exposed to arbitrary client-side localStorage scraping.
- Proxy routes forward requests to `NEXT_PUBLIC_API_URL` (default `http://localhost:3001`), streaming PDF downloads (`application/pdf`) or structured JSON error payloads cleanly back to React components.

## 2. Backend Architecture (NestJS `12`, Port `3001`)

`AppModule` (`backend/src/app.module.ts`) configures:
- `ConfigModule.forRoot({ validate: envSchema.parse })` (Zod startup environment contract)
- `TypeOrmModule.forRootAsync(createDatabaseConfig)` (`synchronize: false`, `migrationsRun: false`)
- **`20` imported business modules** (plus `ReservationArchiveModule` imported by `ReservationsModule`, totaling **`22` `*.module.ts`** files), exposing **`209` endpoints** across **`32` controller classes** (`29` controller files) and **`35` services**.

Every HTTP request traverses:
1. Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`
2. Security middleware (`app.useSecurityHeaders()`, `app.enableCsrfProtection()` via Fetch Metadata)
3. Endpoint guards (`AuthRateLimitGuard`, `JwtAuthGuard`, `RolesGuard`, `MfaGuard`)
4. Global `APP_INTERCEPTOR` (`AdminZeroTrustInterceptor`) rejecting non-elevated privileged mutations.

## 3. External Integrations

- **Stripe SDK (`23.0.1`):** Checkout Session creation, live or sandbox payment verification, HMAC-verified `/finance/stripe/webhook` processed idempotently via `stripe_processed_events`.
- **WebAuthn / FIDO2 (`@simplewebauthn/server` & `@simplewebauthn/browser`):** Hardware/platform passkey registration and authentication for passwordless sign-in and admin step-up.
- **SMTP & Mailpit Relay:** Native SMTP transport in `EmailOutboxService` routing to either configured SMTP credentials (`SMTP_HOST`) or local Mailpit (`MAILPIT_ENABLED=true`, `127.0.0.1:1025`).
