# Security Architecture — LUXUAR

- **Sequence Diagram:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg`](../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg)

## 1. Authentication & JWT Session Design

- **Password Hashing:** Argon2id (`argon2` `0.45.1`) hashes stored in `users.password_hash`.
- **Short-Lived Access JWT:** Configured via `JWT_ACCESS_EXPIRES_IN_SECONDS` (default `900s` / `15 min`).
- **Rotating Refresh Tokens:** Configured via `JWT_REFRESH_EXPIRES_IN_SECONDS` (default `2,592,000s` / `30 days`), stored hashed inside `refresh_tokens` with session ID (`sid`) and token-reuse / revocation checks.
- **HTTP-Only Cookie Isolation:** Next.js BFF `/api/auth/*` stores tokens in HTTP-only cookies and auto-rotates expiring sessions inside [proxy.ts](../../frontend/src/proxy.ts) (`refreshTokensDeduplicated`).
- **Pre-Auth Strict Boundary:** `JwtAuthGuard` explicitly blocks any token with `scope === 'mfa_pending'` or `pre_auth === true` from accessing normal protected endpoints (`401`).

## 2. Transport & HTTP Hardening

- **Backend Headers (`:3001` via `app.useSecurityHeaders()`):** Verified live returning `Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and stripping `X-Powered-By`.
- **Frontend Headers (`:3000`):** `frontend/next.config.ts` sets `poweredByHeader: false` and `removeConsole: { exclude: ['error'] }`. Note that Next.js does not emit custom CSP/X-Frame-Options headers directly in `next.config.ts`; these should be injected at the reverse proxy in production.
- **CSRF Protection:** `app.enableCsrfProtection()` rejects cross-origin state changes via Fetch Metadata headers (verified live returning HTTP `403` on `Sec-Fetch-Site: cross-site`), paired with Origin checks in BFF proxy routes.
- **Strict ValidationPipe:** `whitelist: true, forbidNonWhitelisted: true, transform: true` rejects any undeclared property with HTTP `400`.

## 3. Database-Enforced Immutability & Encryption

- **AES-256-GCM Email Outbox:** Sensitive templates (`email_verification`, `password_reset`, `check_in_code`) are encrypted at rest with prefix `enc:v1:` via HKDF key derivation (`EMAIL_OUTBOX_ENCRYPTION_KEY` or derived from `JWT_SECRET`) and overwritten with `[REDACTED AFTER DELIVERY]` after SMTP transmission.
- **Append-Only Audit & Finance Logs:** SQL triggers `protect_financial_audit_log()` on `audit_logs` and `reject_payment_mutation()` on `payments` reject updates and deletions at PostgreSQL level.
