# Security Policy & Cryptographic Architecture

## Supported Platform Posture

LUXUAR implements layered authentication, transactional isolation, and encrypted messaging controls:

- **Password & Token Hashing:** Passwords use `argon2` (`argon2id`), while refresh tokens, one-time email verification/reset tokens, check-in codes, and recovery codes are persisted only as cryptographic SHA-256 digests.
- **Session & Role Enforcement:** Short-lived JWT access tokens (`15m` default) pair with rotating single-use refresh tokens featuring family reuse detection. Administrative routes enforce `JwtAuthGuard`, `RolesGuard`, and `AdminZeroTrustInterceptor`.
- **Zero-Trust Admin MFA & Passkeys:** Privileged admin mutations require elevated MFA step-up via WebAuthn/FIDO2 passkeys (`@simplewebauthn/server`) or single-use recovery codes with brute-force lockouts (`AuthRateLimitGuard`).
- **PostgreSQL Invariants:** Overlapping reservations for the same physical vehicle are blocked at the database engine level via PostgreSQL `EXCLUDE USING gist` constraints (`bookings_no_overlap_active`), alongside bounded pool settings and query/transaction timeouts (`DB_STATEMENT_TIMEOUT_MS`, `DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS`).
- **Transactional Outbox Encryption:** Sensitive outbound tokens in `email_outbox` are encrypted at rest with AES-256-GCM (`EMAIL_OUTBOX_ENCRYPTION_KEY` or domain-separated key derived from `JWT_SECRET`).
- **Webhook Verification:** Stripe checkout events require valid `Stripe-Signature` verification before state transitions.

## Environment & Secret Hygiene

- Never commit `.env`, `.env.local`, `.pgdump`, or private TLS key files (`*.pem`, `*.key`, `*.p12`).
- Use strong random values (`>= 32` chars) for `JWT_SECRET` and `EMAIL_OUTBOX_ENCRYPTION_KEY`.
- Keep `ALLOW_DESTRUCTIVE_DEMO_SEED=false` outside explicit disposable/dev environments.

## Reporting a Vulnerability

If you discover a security issue, please report it privately to the maintainers rather than opening a public issue. Include reproduction steps, affected endpoint/component, and potential impact so it can be triaged and patched promptly.
