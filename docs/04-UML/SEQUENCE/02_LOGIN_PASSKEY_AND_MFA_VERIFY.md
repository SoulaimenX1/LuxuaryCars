# Sequence Diagram — Login, WebAuthn Passkey & MFA Step-Up Verification

Password authentication, HTTP-only cookie storage, `pre_auth` challenge for `ADMIN`/`STAFF`, Passkey or Recovery Code elevation into `admin_mfa_elevations` (`1800s` TTL), vs `ADMIN_READ_ONLY` skip.

- **Rendered SVG Preview:** [`02_LOGIN_PASSKEY_AND_MFA_VERIFY.svg`](02_LOGIN_PASSKEY_AND_MFA_VERIFY.svg)
- **Editable Mermaid Source:** [`02_LOGIN_PASSKEY_AND_MFA_VERIFY.mmd`](02_LOGIN_PASSKEY_AND_MFA_VERIFY.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor User as Admin / Customer
    participant FE as Next.js (/login , /mfa/verify)
    participant BFF as Next.js BFF (/api/auth/*)
    participant BE as AuthController / MfaController / PasskeysController
    participant DB as PostgreSQL (users, refresh_tokens, passkeys, admin_mfa_elevations)

    User->>FE: Enter credentials or click Sign In with Passkey
    alt Password Flow
        FE->>BFF: POST /api/auth/login
        BFF->>BE: POST /auth/login
        BE->>DB: Verify Argon2 password & account_status = active
        alt Role is customer
            BE->>DB: Store hashed refresh_token (sid)
            BE-->>BFF: 200 { accessToken, refreshToken }
            BFF-->>FE: Set HTTP-only cookies & redirect /account
        else Role is admin or staff
            BE-->>BFF: 200 { mfaRequired: true, preAuthToken, availableMethods }
            FE->>FE: Navigate to /mfa/verify
            alt Verify via WebAuthn Passkey or Recovery Code
                FE->>BFF: POST /api/auth/mfa/verify
                BFF->>BE: POST /auth/mfa/verify-passkey (or verify-recovery)
                BE->>DB: Verify WebAuthn counter / atomic consume Argon2 recovery code
                BE->>DB: Insert admin_mfa_elevations (expires in 1800s)
                BE-->>BFF: 200 { accessToken (mfa_verified=true), refreshToken }
                BFF-->>FE: Set cookies & redirect to /admin (ADMIN_VERIFIED)
            else Skip MFA Challenge
                FE->>BFF: POST /api/auth/mfa/skip
                BFF->>BE: POST /auth/mfa/skip
                BE-->>BFF: 200 { adminSessionState: ADMIN_READ_ONLY, accessToken }
                BFF-->>FE: Redirect /admin (reads allowed, mutations blocked 403)
            end
        end
    else Passwordless WebAuthn Flow
        FE->>BFF: POST /api/auth/passkeys/authenticate/options
        BFF->>BE: Generate & store webauthn_challenges
        User-->>FE: Sign challenge with authenticator
        FE->>BFF: POST /api/auth/passkeys/authenticate/verify
        BFF->>BE: Verify signature via @simplewebauthn/server & grant elevation
    end
```
