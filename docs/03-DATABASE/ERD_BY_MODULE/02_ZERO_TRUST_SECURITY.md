# ERD — Zero-Trust MFA, Passkeys & Security Audit Logs

- **Domain Functionality:** Zero-Trust Security, Passkeys & Governance
- **Tables Covered (7):** [`passkey_credentials`](../DATA_DICTIONARY.md#table-passkey_credentials), [`webauthn_challenges`](../DATA_DICTIONARY.md#table-webauthn_challenges), [`mfa_recovery_codes`](../DATA_DICTIONARY.md#table-mfa_recovery_codes), [`mfa_verification_attempts`](../DATA_DICTIONARY.md#table-mfa_verification_attempts), [`admin_mfa_elevations`](../DATA_DICTIONARY.md#table-admin_mfa_elevations), [`admin_security_enrollments`](../DATA_DICTIONARY.md#table-admin_security_enrollments), [`audit_logs`](../DATA_DICTIONARY.md#table-audit_logs)
- **Rendered SVG Preview:** [`02_ZERO_TRUST_SECURITY.svg`](02_ZERO_TRUST_SECURITY.svg) · **Editable Mermaid Source:** [`02_ZERO_TRUST_SECURITY.mmd`](02_ZERO_TRUST_SECURITY.mmd)

```mermaid
erDiagram
    admin_mfa_elevations {
        uuid id PK
        uuid user_id FK
        uuid session_id
        varchar method
        text credential_id
        timestamptz granted_at
        timestamptz expires_at
        timestamptz revoked_at
        varchar revoked_reason
        inet ip_address
        text user_agent
        timestamptz last_activity_at
    }
    admin_security_enrollments {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        uuid issued_by FK
        text verification_note
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    audit_logs {
        bigint id PK
        uuid actor_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb old_values
        jsonb new_values
        inet ip_address
        timestamptz created_at
    }
    mfa_recovery_codes {
        uuid id PK
        uuid user_id FK
        varchar code_hash
        timestamptz used_at
        timestamptz created_at
        timestamptz revoked_at
    }
    mfa_verification_attempts {
        bigint id PK
        uuid user_id FK
        inet ip_address
        varchar attempt_type
        boolean succeeded
        timestamptz created_at
    }
    passkey_credentials {
        uuid id PK
        uuid user_id FK
        text credential_id UK
        bytea public_key
        bigint counter
        varchar device_type
        boolean backed_up
        text_ transports
        uuid aaguid
        varchar device_name
        timestamptz created_at
        timestamptz last_used_at
    }
    users {
        uuid id PK
    }
    webauthn_challenges {
        uuid id PK
        uuid user_id FK
        text challenge UK
        varchar purpose
        timestamptz expires_at
        timestamptz created_at
    }
    users ||--o{ admin_mfa_elevations : "user_id"
    users ||--o{ admin_security_enrollments : "issued_by"
    users ||--o{ admin_security_enrollments : "user_id"
    users ||--o{ audit_logs : "actor_id"
    users ||--o{ mfa_recovery_codes : "user_id"
    users ||--o{ mfa_verification_attempts : "user_id"
    users ||--o{ passkey_credentials : "user_id"
    users ||--o{ webauthn_challenges : "user_id"
```
