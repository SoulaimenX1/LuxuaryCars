# Threat Model, Mitigations & Observed Residual Gaps

| Threat Category | Attack Vector | Verified Defense Control |
| :--- | :--- | :--- |
| **Account Enumeration** | Distinct signup / password reset responses probing existing emails | Registration, verification, and password reset return indistinguishable responses while protecting authenticated checks (`auth.service.spec.ts`) |
| **Session Hijacking / Refresh Replay** | Reusing stolen refresh tokens after rotation | Hash verification in `refresh_tokens` detects reuse and revokes session family (`security.e2e-spec.ts`) |
| **Privilege Escalation / Stolen Admin JWT** | Using leaked JWT or pre-auth token on mutating admin routes | `JwtAuthGuard` blocks `pre_auth`; `AdminZeroTrustInterceptor` + `MfaGuard` require active `admin_mfa_elevations` row |
| **Over-Posting / Mass Assignment** | Injecting unpermitted fields like `role` or price overrides in DTO JSON | Global `ValidationPipe({ forbidNonWhitelisted: true })` returns `400 Bad Request` (verified live) |
| **Client-Side Price Manipulation** | Altering `totalAmount` / daily rate in booking request | Frontend never sets authority price; `DeliveryService` & `ReservationsService` recompute prices from DB |
| **Race-Condition Double Booking** | Parallel booking submissions on overlapping dates | PostgreSQL `btree_gist` `EXCLUDE` constraint (`ex_res_no_double_booking`) enforces serializability (`availability.e2e-spec.ts`) |
| **Outbox Token Leakage** | Reading plaintext verification/reset/PIN links in DB | AES-256-GCM encryption (`enc:v1:`) + automatic post-delivery redaction |
| **Cross-Origin State Mutations (CSRF)** | Forged POST/PATCH/DELETE from third-party site | Fetch Metadata rejection (`403` on `Sec-Fetch-Site: cross-site`) + BFF Origin checks |
| **Audit / Financial Tampering** | SQL `UPDATE` or `DELETE` on payment ledger or audit history | Triggers `reject_payment_mutation()` & `protect_financial_audit_log()` |

## Observed Residual Security Hardening Item

- **Next.js SSR Security Headers (`:3000`):** While NestJS (`:3001`) emits a complete security header suite, `frontend/next.config.ts` currently relies on reverse-proxy header injection for CSP/HSTS/`X-Frame-Options` on `:3000` HTML responses. Adding an explicit `headers()` block in `next.config.ts` is recommended if Next.js is ever exposed without an edge proxy.
