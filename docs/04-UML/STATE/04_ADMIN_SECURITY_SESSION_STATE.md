# State Diagram — Zero-Trust Admin Session States

Privileged session state machine enforced by `AdminStepUpService`, `MfaGuard`, and `AdminZeroTrustInterceptor`.

- **Rendered SVG Preview:** [`04_ADMIN_SECURITY_SESSION_STATE.svg`](04_ADMIN_SECURITY_SESSION_STATE.svg)
- **Editable Mermaid Source:** [`04_ADMIN_SECURITY_SESSION_STATE.mmd`](04_ADMIN_SECURITY_SESSION_STATE.mmd)

```mermaid
stateDiagram-v2
    [*] --> PreAuth : Valid email + Argon2 password for ADMIN/STAFF
    PreAuth --> ADMIN_SECURITY_SETUP_REQUIRED : Admin lacks Passkey/Recovery Codes (Needs Enrollment)
    PreAuth --> ADMIN_READ_ONLY : User clicks Skip MFA Challenge
    PreAuth --> ADMIN_VERIFIED : Passkey WebAuthn or Recovery Code verified

    ADMIN_SECURITY_SETUP_REQUIRED --> ADMIN_VERIFIED : Complete Passkey or Recovery Enrollment
    ADMIN_READ_ONLY --> ADMIN_VERIFIED : Complete /auth/mfa/step-up/* (1800s DB Elevation)

    ADMIN_VERIFIED --> ADMIN_READ_ONLY : 1800s TTL expired / Idle timeout / Revoke elevation
    ADMIN_VERIFIED --> FreshStepUp : Step-Up age <= 120s (@RequireFreshStepUp)
    FreshStepUp --> ADMIN_VERIFIED : After 120s window elapses
    ADMIN_VERIFIED --> [*] : Logout / Session Revoked
```
