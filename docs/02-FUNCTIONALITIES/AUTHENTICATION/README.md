# Authentication, Registration & Session Lifecycle

## 1. Simple Functional Explanation

Manages customer signup, transactional email verification, Argon2id password authentication, rotating JWT refresh tokens, passwordless WebAuthn Passkeys, and single-use password reset flows.

## 2. Actors & Permissions

- **Actors & Access Level:** Visitor (unauthenticated), Customer, Staff, Administrator
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Register customer account with non-enumerating confirmation response
- Issue & confirm email verification one-time token (TTL <= 300s)
- Login with password + Argon2id check (issuing full JWT for customer, or pre_auth challenge for admin/staff)
- Authenticate passwordlessly via WebAuthn Passkeys
- Rotate refresh tokens cleanly on /auth/refresh and revoke session on /auth/logout
- Request & confirm password reset token (TTL = 3600s)

## 4. Business Rules

- Only AccountStatus.ACTIVE users can pass JwtAuthGuard
- Pre-auth tokens (scope: mfa_pending or pre_auth=true) are rejected on standard endpoints
- EMAIL_VERIFICATION_EXPIRES_IN_SECONDS is capped at maximum 300s in envSchema
- Registration, verification, and reset endpoints prevent email enumeration attacks

## 5. Frontend Pages

- `/login`
- `/register`
- `/verify-email`
- `/forgot-password`
- `/reset-password`
- `/mfa/verify`
- `/account/profile`

## 6. Backend Components

- `AuthModule`
- `UsersModule`
- `ProfileModule`
- `AuthController`
- `AuthService`
- `UsersService`
- `ProfileController`
- `PasskeysController`
- `PasskeysService`
- `AuthRateLimitGuard`
- `JwtAuthGuard`

## 7. Related API Endpoints (18)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **POST** | `/auth/register` | `AuthController.register` | AuthRateLimitGuard | — |
| **POST** | `/auth/login` | `AuthController.login` | AuthRateLimitGuard | — |
| **POST** | `/auth/refresh` | `AuthController.refresh` | Public | — |
| **POST** | `/auth/logout` | `AuthController.logout` | Public | — |
| **POST** | `/auth/verify-email/request` | `AuthController.requestEmailVerification` | AuthRateLimitGuard | — |
| **POST** | `/auth/verify-email/confirm` | `AuthController.confirmEmailVerification` | AuthRateLimitGuard | — |
| **POST** | `/auth/password-reset/request` | `AuthController.requestPasswordReset` | AuthRateLimitGuard | — |
| **POST** | `/auth/password-reset/confirm` | `AuthController.confirmPasswordReset` | AuthRateLimitGuard | — |
| **GET** | `/auth/me` | `AuthController.me` | JwtAuthGuard | — |
| **GET** | `/auth/admin-check` | `AuthController.adminCheck` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/auth/passkeys/register/options` | `PasskeysController.generateRegistrationOptions` | JwtAuthGuard, MfaGuard | — |
| **POST** | `/auth/passkeys/register/verify` | `PasskeysController.verifyRegistration` | JwtAuthGuard, MfaGuard | — |
| **POST** | `/auth/passkeys/authenticate/options` | `PasskeysController.generateAuthenticationOptions` | Public | — |
| **POST** | `/auth/passkeys/authenticate/verify` | `PasskeysController.verifyAuthentication` | Public | — |
| **GET** | `/auth/passkeys` | `PasskeysController.listCredentials` | JwtAuthGuard | — |
| **DELETE** | `/auth/passkeys/:id` | `PasskeysController.deleteCredential` | JwtAuthGuard, MfaGuard | — |
| **GET** | `/profile/me` | `ProfileController.getMyProfile` | JwtAuthGuard | — |
| **PATCH** | `/profile/me` | `ProfileController.updateMyProfile` | JwtAuthGuard | — |

## 8. Related PostgreSQL Tables (5)

[`users`](../../03-DATABASE/DATA_DICTIONARY.md#table-users), [`refresh_tokens`](../../03-DATABASE/DATA_DICTIONARY.md#table-refresh_tokens), [`one_time_tokens`](../../03-DATABASE/DATA_DICTIONARY.md#table-one_time_tokens), [`passkey_credentials`](../../03-DATABASE/DATA_DICTIONARY.md#table-passkey_credentials), [`webauthn_challenges`](../../03-DATABASE/DATA_DICTIONARY.md#table-webauthn_challenges)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`02_AUTH_AND_ZERO_TRUST_CLASS.svg`](../../04-UML/CLASS/02_AUTH_AND_ZERO_TRUST_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/02_AUTH_AND_ZERO_TRUST_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`01_REGISTRATION_AND_EMAIL_VERIFICATION.svg`](../../04-UML/SEQUENCE/01_REGISTRATION_AND_EMAIL_VERIFICATION.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/01_REGISTRATION_AND_EMAIL_VERIFICATION.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`04_ADMIN_SECURITY_SESSION_STATE.svg`](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`01_AUTH_AND_USERS.svg`](../../03-DATABASE/ERD_BY_MODULE/01_AUTH_AND_USERS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/01_AUTH_AND_USERS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 400 ValidationPipe DTO rejection; 401 Invalid/expired credentials or pre_auth token; 429 AuthRateLimitGuard trigger; Fetch Metadata CSRF rejection on cross-site posts.
- **Observed System Behavior Example:** Customer POST /api/auth/register creates active account with unverified email, inserts SHA-256 token into one_time_tokens (300s max), and enqueues encrypted AES-256-GCM verification email into customer_email_outbox.

## 16. Related Automated Tests

- **Unit:** [`admin-security/admin-security.service.spec.ts`](../../../backend/src/admin-security/admin-security.service.spec.ts) (5 explicit cases)
- **Unit:** [`auth/auth.service.spec.ts`](../../../backend/src/auth/auth.service.spec.ts) (13 explicit cases)
- **Unit:** [`auth/guards/jwt-auth.guard.spec.ts`](../../../backend/src/auth/guards/jwt-auth.guard.spec.ts) (5 explicit cases)
- **Unit:** [`auth/guards/roles.guard.spec.ts`](../../../backend/src/auth/guards/roles.guard.spec.ts) (4 explicit cases)
- **Unit:** [`auth/mfa/admin-step-up.service.spec.ts`](../../../backend/src/auth/mfa/admin-step-up.service.spec.ts) (12 explicit cases)
- **Unit:** [`auth/mfa/mfa-e2e-readiness.spec.ts`](../../../backend/src/auth/mfa/mfa-e2e-readiness.spec.ts) (7 explicit cases)
- **Unit:** [`auth/mfa/mfa.service.spec.ts`](../../../backend/src/auth/mfa/mfa.service.spec.ts) (9 explicit cases)
- **Unit:** [`auth/passkeys/passkeys.service.spec.ts`](../../../backend/src/auth/passkeys/passkeys.service.spec.ts) (9 explicit cases)
- **Unit:** [`auth/rate-limit/auth-rate-limit.guard.spec.ts`](../../../backend/src/auth/rate-limit/auth-rate-limit.guard.spec.ts) (7 explicit cases)
- **Unit:** [`auth/rate-limit/auth-rate-limiter.service.spec.ts`](../../../backend/src/auth/rate-limit/auth-rate-limiter.service.spec.ts) (4 explicit cases)
- **Unit:** [`dashboard/predictive-analytics-security.spec.ts`](../../../backend/src/dashboard/predictive-analytics-security.spec.ts) (12 explicit cases)
- **Unit:** [`pricing/pricing-access-security.spec.ts`](../../../backend/src/pricing/pricing-access-security.spec.ts) (4 explicit cases)
- **Unit:** [`users/users.profile.spec.ts`](../../../backend/src/users/users.profile.spec.ts) (4 explicit cases)
- **Unit:** [`users/users.service.spec.ts`](../../../backend/src/users/users.service.spec.ts) (3 explicit cases)
- **E2E:** [`test/audit-security.e2e-spec.ts`](../../../backend/test/audit-security.e2e-spec.ts) (7 explicit cases)
- **E2E:** [`test/rate-limit.e2e-spec.ts`](../../../backend/test/rate-limit.e2e-spec.ts) (5 explicit cases)
- **E2E:** [`test/security.e2e-spec.ts`](../../../backend/test/security.e2e-spec.ts) (15 explicit cases)
