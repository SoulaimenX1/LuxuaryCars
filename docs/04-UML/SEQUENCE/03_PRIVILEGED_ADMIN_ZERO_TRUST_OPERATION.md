# Sequence Diagram — Zero-Trust Guard & Admin Mutation Pipeline

How `JwtAuthGuard`, `RolesGuard`, `MfaGuard`, and `AdminZeroTrustInterceptor` protect mutating Admin routes (`/admin/settings`, fleet edits, refunds) and enforce `@RequireFreshStepUp({ maxAgeSeconds: 120 })`.

- **Rendered SVG Preview:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg`](03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg)
- **Editable Mermaid Source:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.mmd`](03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin Browser
    participant Proxy as Next.js proxy.ts + BFF
    participant Pipe as ValidationPipe & CSRF Fetch Metadata
    participant Guards as JwtAuthGuard + RolesGuard + MfaGuard
    participant ZT as AdminZeroTrustInterceptor
    participant Ctrl as SettingsController / Admin Service
    participant DB as PostgreSQL (admin_mfa_elevations, platform_settings, audit_logs)

    Admin->>Proxy: PATCH /api/admin/settings
    Proxy->>Proxy: Validate HTTP-only access_token (auto-rotate via refresh_token if expiring <30s)
    Proxy->>Pipe: Forward PATCH /admin/settings + Bearer JWT
    Pipe->>Pipe: Verify Origin/Sec-Fetch-Site & forbidNonWhitelisted DTO
    Pipe->>Guards: Authenticate JWT (reject pre_auth tokens) & check active sid
    Guards->>Guards: Verify Role === ADMIN
    Guards->>DB: AdminStepUpService.assertValidElevation(maxAgeSeconds=120)
    alt No valid elevation OR older than 120s
        DB-->>Guards: Invalid / Expired
        Guards-->>Admin: 403 Forbidden (ADMIN_MFA_STEP_UP_REQUIRED / FRESH_PASSKEY_REQUIRED)
        Admin->>Proxy: Complete Passkey/Recovery Step-Up (/api/auth/mfa/step-up)
    else Valid Fresh Elevation
        DB-->>Guards: Active elevation confirmed
        Guards->>ZT: Set request.adminElevationVerified = true
        ZT->>Ctrl: Allow execution
        Ctrl->>DB: TX: Update platform_settings & append immutable audit_logs row
        Ctrl-->>Admin: 200 OK
    end
```
