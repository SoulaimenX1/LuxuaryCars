# Class Diagram — Authentication, Passkeys & Zero-Trust MFA

AST-verified classes, dependencies, guards, and interceptors implementing JWT rotation, WebAuthn Passkeys, Recovery Codes, and `ADMIN_READ_ONLY` enforcement.

- **Rendered SVG Preview:** [`02_AUTH_AND_ZERO_TRUST_CLASS.svg`](02_AUTH_AND_ZERO_TRUST_CLASS.svg)
- **Editable Mermaid Source:** [`02_AUTH_AND_ZERO_TRUST_CLASS.mmd`](02_AUTH_AND_ZERO_TRUST_CLASS.mmd)

```mermaid
classDiagram
    class AuthController {
        <<Controller>>
        +register(dto)
        +login(dto, req)
        +refresh(dto, req)
        +logout(dto, authorization)
        +requestEmailVerification(dto, req)
        +confirmEmailVerification(dto, req)
        +requestPasswordReset(dto)
        +confirmPasswordReset(dto)
        +me(request)
        +adminCheck()
    }
    class MfaController {
        <<Controller>>
        +getChallengeMetadata(dto, authHeader)
        +skipToReadOnly(dto, authHeader, userAgent, ipAddress)
        +verifyRecovery(dto, authHeader, userAgent, ipAddress)
        +verifyPasskey(dto, authHeader, userAgent, ipAddress)
        +stepUpPasskey(req, dto, userAgent, ipAddress)
        +stepUpRecovery(req, dto, userAgent, ipAddress)
        +revokeElevation(req, ipAddress)
        +generateRecoveryCodes(req, dto, userAgent, ipAddress)
        +regenerateRecoveryCodes(req, dto, userAgent, ipAddress)
        +issueEnrollment(req, dto, ipAddress)
        +verifyEnrollment(req, dto, userAgent, ipAddress)
        +verifyEnrollmentPreAuth(dto, authHeader, userAgent, ipAddress)
        +getMfaStatus(req)
    }
    class PasskeysController {
        <<Controller>>
        +generateRegistrationOptions(req)
        +verifyRegistration(req, dto)
        +generateAuthenticationOptions(dto)
        +verifyAuthentication(dto, req)
        +listCredentials(req)
        +deleteCredential(req, credentialId)
    }
    class AuthService {
        <<Service>>
        +register(dto)
        +login(dto, meta)
        +refreshTokens(dto, meta)
        +logout(dto, authorizationHeader)
        +requestEmailVerification(dto, authContext)
        +confirmEmailVerification(dto, authContext)
        +requestPasswordReset(dto)
        +confirmPasswordReset(dto)
        -getAccessExpiresInSeconds()
        -getRefreshExpiresInSeconds()
    }
    class MfaService {
        <<Service>>
        +logger: unknown
        +failedAttempts: unknown
        -ensureDatabaseReady()
        -getAccessExpiresInSeconds()
        -getRefreshExpiresInSeconds()
        +generatePreAuthToken(user)
        +validatePreAuthToken(preAuthToken)
        -checkRateLimit(key, userId, ipAddress, attemptType)
        -recordFailedAttempt(key, userId, ipAddress, attemptType)
        -recordSuccessfulAttempt(key, userId, ipAddress, attemptType)
        +generateRecoveryCodes(userId, meta)
        +consumeRecoveryCodeForUser(userId, rawCode, meta)
        +verifyRecoveryCode(preAuthToken, code, meta)
        +stepUpWithRecoveryCode(user, sessionId, code, meta)
        +stepUpWithPasskey(user, sessionId, credentialId, meta)
        +getAccountMfaCapabilitiesSafe(userId)
    }
    class AdminStepUpService {
        <<Service>>
        +logger: unknown
        -requireDataSource()
        +grantElevation(params)
        +getAccountMfaCapabilities(userId)
        +getElevationStatus(userId, sessionId)
        +resolveAdminSessionState(userId, sessionId)
        +isSessionActive(userId, sessionId)
        +assertValidElevation(input)
        +revokeElevations(userId, options)
        +issueEnrollmentInvitation(params)
        +consumeEnrollmentInvitation(params)
        +revokeSession(userId, sessionId, reason)
        +revokeAllUserSessions(userId, reason)
        +assertWithinMfaRateLimit(userId, ipAddress, attemptType)
        +recordMfaAttempt(userId, ipAddress, attemptType, succeeded)
    }
    class PasskeysService {
        <<Service>>
        +logger: unknown
        +rpID: string
        +rpName: string
        +allowedOrigins: string
        +getRpID()
        +getAllowedOrigins()
        -getAccessExpiresInSeconds()
        -getRefreshExpiresInSeconds()
        +generateRegistrationOptions(user)
        +verifyRegistration(user, dto)
        +generateAuthenticationOptions(dto)
        -verifyWebAuthnAssertionCore(dto, options)
        +verifyAssertionForUser(expectedUserId, dto, meta)
        +verifyAuthentication(dto, meta)
    }
    class PasskeyStorageService {
        <<Service>>
        +logger: unknown
        -getDb()
        +saveChallenge(challenge, purpose, userId, ttlMs)
        +getAndConsumeChallenge(challenge, purpose)
        +findCredentialById(credentialId)
        +listCredentialsByUser(userId)
        +saveCredential(data)
        +updateCredentialCounter(credentialId, newCounter, lastUsedAt)
        +deleteCredential(credentialId, userId)
    }
    class JwtAuthGuard {
        <<Guard>>
        +canActivate(context)
    }
    class RolesGuard {
        <<Guard>>
        +canActivate(context)
    }
    class MfaGuard {
        <<Guard>>
        +canActivate(context)
    }
    class AdminZeroTrustInterceptor {
        <<Interceptor>>
        +intercept(context, next)
    }
    class AuthRateLimitGuard {
        <<Guard>>
        +canActivate(context)
        -buildChecks(scope, ip, email)
        -normalizeAccountIdentifier(raw)
        -clientIp(request)
    }
    class UsersService {
        <<Service>>
        +findById(id)
        +findByEmail(email)
        +createCustomer(input)
        +findByEmailForAuth(email)
        +updateMyProfile(userId, input)
    }
    AuthController --> AuthService : delegates
    AuthController --> AuthRateLimitGuard : guarded by
    AuthController --> JwtAuthGuard : guarded by
    MfaController --> MfaService : delegates
    PasskeysController --> PasskeysService : delegates
    PasskeysService --> PasskeyStorageService : persists WebAuthn
    AuthService --> UsersService : manages users
    AuthService --> AdminStepUpService : session tracking
    MfaService --> AdminStepUpService : grants 1800s elevation
    MfaGuard --> AdminStepUpService : asserts elevation
    AdminZeroTrustInterceptor --> AdminStepUpService : global mutation gate
    JwtAuthGuard --> UsersService : loads active user
```

## Source Files

- `AuthController` — [backend/src/auth/auth.controller.ts](../../../backend/src/auth/auth.controller.ts)
- `MfaController` — [backend/src/auth/mfa/mfa.controller.ts](../../../backend/src/auth/mfa/mfa.controller.ts)
- `PasskeysController` — [backend/src/auth/passkeys/passkeys.controller.ts](../../../backend/src/auth/passkeys/passkeys.controller.ts)
- `AuthService` — [backend/src/auth/auth.service.ts](../../../backend/src/auth/auth.service.ts)
- `MfaService` — [backend/src/auth/mfa/mfa.service.ts](../../../backend/src/auth/mfa/mfa.service.ts)
- `AdminStepUpService` — [backend/src/auth/mfa/admin-step-up.service.ts](../../../backend/src/auth/mfa/admin-step-up.service.ts)
- `PasskeysService` — [backend/src/auth/passkeys/passkeys.service.ts](../../../backend/src/auth/passkeys/passkeys.service.ts)
- `PasskeyStorageService` — [backend/src/auth/passkeys/passkey-storage.service.ts](../../../backend/src/auth/passkeys/passkey-storage.service.ts)
- `JwtAuthGuard` — [backend/src/auth/guards/jwt-auth.guard.ts](../../../backend/src/auth/guards/jwt-auth.guard.ts)
- `RolesGuard` — [backend/src/auth/guards/roles.guard.ts](../../../backend/src/auth/guards/roles.guard.ts)
- `MfaGuard` — [backend/src/auth/guards/mfa.guard.ts](../../../backend/src/auth/guards/mfa.guard.ts)
- `AdminZeroTrustInterceptor` — [backend/src/auth/interceptors/admin-zero-trust.interceptor.ts](../../../backend/src/auth/interceptors/admin-zero-trust.interceptor.ts)
- `AuthRateLimitGuard` — [backend/src/auth/rate-limit/auth-rate-limit.guard.ts](../../../backend/src/auth/rate-limit/auth-rate-limit.guard.ts)
- `UsersService` — [backend/src/users/users.service.ts](../../../backend/src/users/users.service.ts)
