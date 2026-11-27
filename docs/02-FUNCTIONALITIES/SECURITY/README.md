# Admin Zero-Trust MFA Controls, Passkeys & Security Audit Center

## 1. Simple Functional Explanation

Centralizes passkey management, MFA step-up verification/revocation, recovery code generation, secondary admin enrollment, and security telemetry/audit log inspection.

## 2. Actors & Permissions

- **Actors & Access Level:** Administrator & Staff (Step-up, passkeys, recovery codes); Primary Administrator (Issue enrollment, view security overview, activity & audit logs)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Verify MFA step-up via Passkey (/auth/mfa/step-up/passkey) or Recovery Code (/auth/mfa/step-up/recovery)
- Revoke active 1800s elevation (/auth/mfa/elevation/revoke)
- Generate or regenerate 10 single-use Argon2id recovery codes
- Register/delete WebAuthn Passkeys & inspect immutable security audit logs

## 4. Business Rules

- Max 3 MFA failures / 5 min per account and max 15 failures / 15 min per IP
- Audit logs forbid persisting sensitive keys (password, token, secret, code) and are append-only in PostgreSQL
- Recovery code regeneration requires elevated session

## 5. Frontend Pages

- `/mfa/verify`
- `/admin/security`
- `/admin/settings/security`

## 6. Backend Components

- `AdminSecurityModule`
- `AuthModule`
- `AdminSecurityController`
- `AdminSecurityService`
- `MfaController`
- `MfaService`
- `AdminStepUpService`
- `PasskeysController`
- `MfaGuard`
- `AdminZeroTrustInterceptor`

## 7. Related API Endpoints (16)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/admin/security/overview` | `AdminSecurityController.getOverview` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/admin/security/activity` | `AdminSecurityController.getSecurityActivity` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/admin/security/audit-logs` | `AdminSecurityController.getAuditLogs` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/auth/mfa/challenge` | `MfaController.getChallengeMetadata` | Public | — |
| **POST** | `/auth/mfa/skip` | `MfaController.skipToReadOnly` | Public | — |
| **POST** | `/auth/mfa/verify-recovery` | `MfaController.verifyRecovery` | Public | — |
| **POST** | `/auth/mfa/verify-passkey` | `MfaController.verifyPasskey` | Public | — |
| **POST** | `/auth/mfa/step-up/passkey` | `MfaController.stepUpPasskey` | JwtAuthGuard, RolesGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/step-up/recovery` | `MfaController.stepUpRecovery` | JwtAuthGuard, RolesGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/elevation/revoke` | `MfaController.revokeElevation` | JwtAuthGuard, RolesGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/recovery-codes/generate` | `MfaController.generateRecoveryCodes` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/recovery-codes/regenerate` | `MfaController.regenerateRecoveryCodes` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/enroll/issue` | `MfaController.issueEnrollment` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/auth/mfa/enroll/verify` | `MfaController.verifyEnrollment` | JwtAuthGuard, RolesGuard | ADMIN, STAFF |
| **POST** | `/auth/mfa/enroll/verify-preauth` | `MfaController.verifyEnrollmentPreAuth` | Public | — |
| **GET** | `/auth/mfa/status` | `MfaController.getMfaStatus` | JwtAuthGuard | — |

## 8. Related PostgreSQL Tables (7)

[`admin_mfa_elevations`](../../03-DATABASE/DATA_DICTIONARY.md#table-admin_mfa_elevations), [`admin_security_enrollments`](../../03-DATABASE/DATA_DICTIONARY.md#table-admin_security_enrollments), [`mfa_recovery_codes`](../../03-DATABASE/DATA_DICTIONARY.md#table-mfa_recovery_codes), [`mfa_verification_attempts`](../../03-DATABASE/DATA_DICTIONARY.md#table-mfa_verification_attempts), [`passkey_credentials`](../../03-DATABASE/DATA_DICTIONARY.md#table-passkey_credentials), [`webauthn_challenges`](../../03-DATABASE/DATA_DICTIONARY.md#table-webauthn_challenges), [`audit_logs`](../../03-DATABASE/DATA_DICTIONARY.md#table-audit_logs)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`02_AUTH_AND_ZERO_TRUST_CLASS.svg`](../../04-UML/CLASS/02_AUTH_AND_ZERO_TRUST_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/02_AUTH_AND_ZERO_TRUST_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg`](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`04_ADMIN_SECURITY_SESSION_STATE.svg`](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`02_ZERO_TRUST_SECURITY.svg`](../../03-DATABASE/ERD_BY_MODULE/02_ZERO_TRUST_SECURITY.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/02_ZERO_TRUST_SECURITY.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 ADMIN_MFA_STEP_UP_REQUIRED or FRESH_PASSKEY_REQUIRED; 429 MFA lockout; 409 Cross-account passkey / atomic replay rejection.
- **Observed System Behavior Example:** Concurrent calls trying to redeem the same recovery code see exactly one succeed and concurrent replays rejected atomically.

## 16. Related Automated Tests

- **Unit:** [`admin-security/admin-security.service.spec.ts`](../../../backend/src/admin-security/admin-security.service.spec.ts) (5 explicit cases)
- **Unit:** [`auth/mfa/admin-step-up.service.spec.ts`](../../../backend/src/auth/mfa/admin-step-up.service.spec.ts) (12 explicit cases)
- **Unit:** [`auth/mfa/mfa-e2e-readiness.spec.ts`](../../../backend/src/auth/mfa/mfa-e2e-readiness.spec.ts) (7 explicit cases)
- **Unit:** [`auth/mfa/mfa.service.spec.ts`](../../../backend/src/auth/mfa/mfa.service.spec.ts) (9 explicit cases)
- **E2E:** [`test/admin-zero-trust-mfa.e2e-spec.ts`](../../../backend/test/admin-zero-trust-mfa.e2e-spec.ts) (6 explicit cases)
- **E2E:** [`test/audit-security.e2e-spec.ts`](../../../backend/test/audit-security.e2e-spec.ts) (7 explicit cases)
