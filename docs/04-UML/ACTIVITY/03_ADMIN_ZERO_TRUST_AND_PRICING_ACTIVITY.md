# Activity Diagram — Zero-Trust Admin Access & Dynamic Pricing Rules

Runtime elevation gate for privileged routes plus simulation/apply/rollback flow for pricing recommendations.

- **Rendered SVG Preview:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg)
- **Editable Mermaid Source:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.mmd`](03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.mmd)

```mermaid
flowchart TD
    Start(("Admin Login Attempt")) --> Creds["Verify Email & Argon2 Password"]
    Creds --> Challenge["Issue pre_auth Token (Cannot Access Normal Endpoints)"]
    Challenge --> MfaChoice{"Step-Up Method"}
    MfaChoice -- "Skip" --> ReadOnly["ADMIN_READ_ONLY (GET 200, Mutations 403)"]
    MfaChoice -- "WebAuthn Passkey or Recovery Code" --> Elevated["Insert admin_mfa_elevations (1800s TTL)"]
    Elevated --> CheckAge{"Critical Mutation (@RequireFreshStepUp)?"}
    CheckAge -- "Elevation Age <= 120s" --> Allowed["Execute Settings / Security / Pricing Mutation + audit_logs"]
    CheckAge -- "Age > 120s" --> RequireFresh["HTTP 403 FRESH_PASSKEY_REQUIRED -> Prompt Step-Up"]
    Allowed --> PricingFlow["Optional: Simulate Pricing Recommendation"]
    PricingFlow --> ApplyRule{"Apply Dynamic Pricing Rule?"}
    ApplyRule -- "Yes" --> SaveRule["Apply & Log in audit_logs / platform_settings"]
    SaveRule --> NeedsRollback{"Rollback Needed?"}
    NeedsRollback -- "Yes" --> Rollback["Restore Prior Rate via /rules/:id/rollback"]
    NeedsRollback -- "No" --> EndOp(["Done"])
    Rollback --> EndOp
```
