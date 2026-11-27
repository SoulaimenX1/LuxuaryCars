# Zero-Trust MFA, Passkeys & Recovery Codes

- **Session State Machine:** [`04_ADMIN_SECURITY_SESSION_STATE.svg`](../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.svg)
- **Login & Step-Up Sequence:** [`02_LOGIN_PASSKEY_AND_MFA_VERIFY.svg`](../04-UML/SEQUENCE/02_LOGIN_PASSKEY_AND_MFA_VERIFY.svg)

## 1. Zero-Trust Admin Session Tiers

Enforced by `AdminStepUpService`, `MfaGuard`, `RolesGuard`, and global `APP_INTERCEPTOR` `AdminZeroTrustInterceptor`:

1. **`ADMIN_SECURITY_SETUP_REQUIRED`:** Privileged user without registered WebAuthn passkeys or recovery codes; must enroll before full administrative elevation.
2. **`ADMIN_READ_ONLY`:** Obtained when an admin skips MFA challenge on `/mfa/verify`. Read-only `GET` routes work normally (unless annotated `@RequireMfa()`), while **all mutating routes return HTTP `403`** with `code: "ADMIN_MFA_STEP_UP_REQUIRED"` and `stepUpRequired: true` (live verified on `PATCH /api/admin/settings`).
3. **`ADMIN_VERIFIED` (`1800s` / `30-minute` Elevation):** Recorded server-side in `admin_mfa_elevations` upon verifying either a FIDO2 WebAuthn Passkey or single-use Recovery Code. Idle timeout is bounded by `ADMIN_ELEVATION_IDLE_SECONDS` (capped at `1800s`). Refreshing JWT access tokens does **not** extend MFA elevation.
4. **Fresh Step-Up (`<= 120s`):** Sensitive endpoints decorated with `@RequireFreshStepUp({ maxAgeSeconds: 120 })` (such as `PATCH /admin/settings`) or recovery-code regeneration require step-up within `120 seconds`.

## 2. WebAuthn Passkeys & Recovery Codes

- **Passkeys (`@simplewebauthn/server`):** Stored in `passkey_credentials` with ephemeral single-use challenges in `webauthn_challenges`, bound to `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN`. Supports both passwordless login and step-up elevation.
- **Recovery Codes (`mfa_recovery_codes`):** 10 formatted single-use codes hashed with Argon2id, atomically consumed on use (verified against concurrent replay in `admin-zero-trust-mfa.e2e-spec.ts`).
- **Brute-Force Rate Limits:** Max `3` invalid MFA attempts per `5 minutes` per account, and max `15` attempts per `15 minutes` per IP (`mfa_verification_attempts`).

## 3. Break-Glass MFA Recovery Operations

If all primary administrators lose passkeys and recovery codes, a host shell operator with direct PostgreSQL access can recover access without database tampering:

```bash
cd backend
node scripts/recover-admin-mfa.mjs --email=admin@example.com
```

- Validates target user role (`ADMIN`/`STAFF`), optionally unlocks `SUSPENDED` status (`--unlock`), generates `10` fresh Argon2id-hashed single-use recovery codes (revoking unused older ones), clears stale active MFA lockouts/elevations, and writes an entry to `audit_logs`.
- Secondary admins can also be onboarded securely via `node scripts/issue-admin-enrollment.mjs`.
