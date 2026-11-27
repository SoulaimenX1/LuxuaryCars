# Sequence Diagram — Account Registration & Email Verification

Customer sign-up via Next.js BFF -> NestJS Argon2 hashing -> AES-256-GCM encrypted `customer_email_outbox` -> Mailpit/SMTP verification link confirmation (`<= 300s` TTL).

- **Rendered SVG Preview:** [`01_REGISTRATION_AND_EMAIL_VERIFICATION.svg`](01_REGISTRATION_AND_EMAIL_VERIFICATION.svg)
- **Editable Mermaid Source:** [`01_REGISTRATION_AND_EMAIL_VERIFICATION.mmd`](01_REGISTRATION_AND_EMAIL_VERIFICATION.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor User as Visitor
    participant FE as Next.js (/register , /verify-email)
    participant BFF as Next.js BFF (/api/auth/*)
    participant BE as AuthController & AuthService
    participant DB as PostgreSQL (users, one_time_tokens, outbox)
    participant Mail as EmailOutboxService + Mailpit/SMTP

    User->>FE: Submit registration form (email, password, name)
    FE->>BFF: POST /api/auth/register
    BFF->>BE: POST /auth/register (RateLimitGuard + ValidationPipe)
    BE->>DB: Check email uniqueness & insert user (Argon2id hash)
    BE->>DB: Insert hashed one_time_token (type=email_verification, TTL<=300s)
    BE->>DB: Enqueue encrypted payload (enc:v1: AES-256-GCM) in customer_email_outbox
    BE-->>BFF: 201 Created (generic non-enumerating confirmation)
    BFF-->>FE: Verification email dispatched

    Mail->>DB: Scheduled scan (30s) claims pending outbox row
    Mail->>Mail: Decrypt AES-256-GCM token content & transmit via SMTP/Mailpit
    Mail->>DB: Redact body to [REDACTED AFTER DELIVERY] & log in notification_delivery_logs

    User->>FE: Open verification link (/verify-email?token=...)
    FE->>BFF: POST /api/auth/verify-email/confirm
    BFF->>BE: POST /auth/verify-email/confirm
    BE->>DB: Verify SHA-256 token hash, mark used, set users.email_verified_at = NOW()
    BE-->>FE: 200 OK (Email verified)
```
