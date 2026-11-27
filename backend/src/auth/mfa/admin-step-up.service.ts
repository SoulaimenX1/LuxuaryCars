import {
    ForbiddenException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { DataSource } from 'typeorm';

export const ADMIN_VERIFICATION_TTL_SECONDS = 1800;
export const ADMIN_ELEVATION_TTL_SECONDS = ADMIN_VERIFICATION_TTL_SECONDS;
export const FRESH_PASSKEY_MAX_AGE_SECONDS = 120;
export const MFA_FAILURE_MAX_ATTEMPTS = 3;
export const MFA_FAILURE_WINDOW_MINUTES = 5;
export const MFA_IP_FAILURE_MAX_ATTEMPTS = 15;
export const MFA_IP_FAILURE_WINDOW_MINUTES = 15;

export const ADMIN_STEP_UP_REQUIRED_CODE = 'ADMIN_MFA_STEP_UP_REQUIRED';
export const FRESH_PASSKEY_REQUIRED_CODE = 'FRESH_PASSKEY_REQUIRED';

export type ElevationMethod = 'webauthn' | 'recovery_code';

export type AdminSessionState =
    | 'ADMIN_READ_ONLY'
    | 'ADMIN_VERIFIED'
    | 'ADMIN_SECURITY_SETUP_REQUIRED';

export interface AccountMfaCapabilities {
    hasPasskey: boolean;
    passkeyCount: number;
    hasRecoveryCodes: boolean;
    remainingRecoveryCodes: number;
    setupRequired: boolean;
    availableMethods: {
        passkey: boolean;
        recoveryCode: boolean;
        setupRequired: boolean;
    };
}

export interface AdminElevationStatus {
    elevated: boolean;
    method: ElevationMethod | null;
    credentialId: string | null;
    grantedAt: string | null;
    lastActivityAt?: string | null;
    expiresAt: string | null;
    remainingSeconds: number;
    maxDurationSeconds: number;
    idleTimeoutSeconds?: number;
}

export function getElevationIdleTimeoutSeconds(): number {
    const raw = Number(process.env.ADMIN_ELEVATION_IDLE_SECONDS);
    if (Number.isFinite(raw) && raw > 0) {
        return Math.min(ADMIN_VERIFICATION_TTL_SECONDS, Math.max(1, Math.floor(raw)));
    }
    return ADMIN_VERIFICATION_TTL_SECONDS;
}

export interface ElevationAssertionInput {
    user: {
        id: string;
        role: string;
        sessionId?: string | null;
        mfaVerified?: boolean;
        elevationExpiresAt?: number;
    };
    httpMethod?: string;
    path?: string;
    ipAddress?: string | null;
    requireMethod?: ElevationMethod;
    maxAgeSeconds?: number;
}

export interface SecurityAuditEventInput {
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    oldValues?: Record<string, unknown> | null;
    newValues?: Record<string, unknown> | null;
    ipAddress?: string | null;
}

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FORBIDDEN_AUDIT_KEYS = new Set([
    'code',
    'recoverycode',
    'codes',
    'password',
    'passwordhash',
    'token',
    'accesstoken',
    'refreshtoken',
    'preauthtoken',
    'secret',
    'publickey',
    'attestationobject',
    'clientdatajson',
    'signature',
    'codehash',
    'tokenhash',
    'authenticatorattachment',
]);

export function isValidUuid(value?: string | null): value is string {
    return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Normalizes query results across TypeORM PostgresQueryRunner (`[rows, affected]`)
 * and standard pg / unit-mock row arrays (`rows[]`).
 */
export function extractQueryRows<T = Record<string, unknown>>(result: unknown): T[] {
    if (!Array.isArray(result)) {
        return [];
    }
    if (
        result.length === 2 &&
        Array.isArray(result[0]) &&
        typeof result[1] === 'number'
    ) {
        return result[0] as T[];
    }
    return result as T[];
}

export function normalizeIpAddress(rawIp?: string | null): string | null {
    if (!rawIp || typeof rawIp !== 'string') {
        return null;
    }
    const first = rawIp.split(',')[0]?.trim() ?? '';
    if (!first) {
        return null;
    }
    const stripped = first.startsWith('::ffff:') ? first.slice(7) : first;
    if (isIP(stripped) !== 0) {
        return stripped;
    }
    if (isIP(first) !== 0) {
        return first;
    }
    return null;
}

export function sanitizeAuditPayload(value: unknown, depth = 0): unknown {
    if (value === null || value === undefined) {
        return null;
    }
    if (depth > 5) {
        return '[truncated]';
    }
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeAuditPayload(item, depth + 1));
    }
    if (typeof value === 'object') {
        const sanitized: Record<string, unknown> = {};
        for (const [key, entry] of Object.entries(
            value as Record<string, unknown>,
        )) {
            if (FORBIDDEN_AUDIT_KEYS.has(key.toLowerCase())) {
                sanitized[key] = '[REDACTED]';
            } else {
                sanitized[key] = sanitizeAuditPayload(entry, depth + 1);
            }
        }
        return sanitized;
    }
    return value;
}

@Injectable()
export class AdminStepUpService {
    private readonly logger = new Logger(AdminStepUpService.name);

    constructor(
        @Optional()
        @InjectDataSource()
        private readonly dataSource?: DataSource,
    ) {}

    private requireDataSource(): DataSource {
        if (!this.dataSource) {
            throw new ForbiddenException({
                statusCode: 403,
                code: ADMIN_STEP_UP_REQUIRED_CODE,
                stepUpRequired: true,
                message:
                    'Security verification storage is unavailable. Request denied fail-closed.',
            });
        }
        return this.dataSource;
    }

    /**
     * Grants a temporary server-side elevation bound strictly to (userId, sessionId).
     * Hard-clamped to max 30 minutes (1800 seconds) in both application code and DB CHECK constraint.
     */
    async grantElevation(params: {
        userId: string;
        sessionId: string;
        method: ElevationMethod;
        credentialId?: string | null;
        ipAddress?: string | null;
        userAgent?: string | null;
        ttlSeconds?: number;
    }): Promise<AdminElevationStatus> {
        const ds = this.requireDataSource();
        if (!isValidUuid(params.userId) || !isValidUuid(params.sessionId)) {
            throw new UnauthorizedException('Invalid authenticated session binding');
        }

        const clampedTtl = Math.min(
            Math.max(1, Math.floor(params.ttlSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS)),
            ADMIN_VERIFICATION_TTL_SECONDS,
        );
        const normalizedIp = normalizeIpAddress(params.ipAddress);

        const row = await ds.transaction(async (manager) => {
            const activeSession = await manager.query(
                `SELECT 1 FROM refresh_tokens
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL
                   AND expires_at > now()
                 LIMIT 1`,
                [params.userId, params.sessionId],
            );

            if (!activeSession || activeSession.length === 0) {
                throw new UnauthorizedException(
                    'Cannot elevate an expired or revoked session',
                );
            }

            await manager.query(
                `UPDATE admin_mfa_elevations
                 SET revoked_at = now(),
                     revoked_reason = 'superseded'
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL`,
                [params.userId, params.sessionId],
            );

            const inserted = await manager.query(
                `INSERT INTO admin_mfa_elevations (
                    user_id,
                    session_id,
                    method,
                    credential_id,
                    granted_at,
                    last_activity_at,
                    expires_at,
                    ip_address,
                    user_agent
                 )
                 VALUES (
                    $1::uuid,
                    $2::uuid,
                    $3,
                    $4,
                    now(),
                    now(),
                    now() + ($5 * interval '1 second'),
                    $6::inet,
                    $7
                 )
                 RETURNING method, credential_id, granted_at, last_activity_at, expires_at,
                           GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (expires_at - now()))))::int AS remaining_seconds`,
                [
                    params.userId,
                    params.sessionId,
                    params.method,
                    params.credentialId ?? null,
                    clampedTtl,
                    normalizedIp,
                    params.userAgent?.slice(0, 500) ?? null,
                ],
            );

            await manager.query(
                `UPDATE refresh_tokens
                 SET admin_session_state = 'ADMIN_VERIFIED'
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL`,
                [params.userId, params.sessionId],
            );

            const rows = extractQueryRows<{
                method: ElevationMethod;
                credential_id: string | null;
                granted_at: Date | string;
                last_activity_at?: Date | string;
                expires_at: Date | string;
                remaining_seconds: number;
            }>(inserted);

            return rows[0];
        });

        await this.logSecurityEvent({
            actorId: params.userId,
            action: 'ADMIN_ELEVATION_GRANTED',
            entityType: 'admin_mfa_elevation',
            entityId: params.sessionId,
            newValues: {
                method: params.method,
                sessionId: params.sessionId,
                ttlSeconds: clampedTtl,
            },
            ipAddress: normalizedIp,
        });

        const idleTimeoutSeconds = getElevationIdleTimeoutSeconds();
        const effectiveRemaining = Math.min(
            Number(row.remaining_seconds ?? clampedTtl),
            idleTimeoutSeconds,
        );

        return {
            elevated: true,
            method: row.method,
            credentialId: row.credential_id,
            grantedAt: new Date(row.granted_at).toISOString(),
            lastActivityAt: row.last_activity_at
                ? new Date(row.last_activity_at).toISOString()
                : new Date(row.granted_at).toISOString(),
            expiresAt: new Date(row.expires_at).toISOString(),
            remainingSeconds: Math.max(0, effectiveRemaining),
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            idleTimeoutSeconds,
        };
    }

    async getAccountMfaCapabilities(
        userId?: string | null,
    ): Promise<AccountMfaCapabilities> {
        if (!this.dataSource || !isValidUuid(userId)) {
            return {
                hasPasskey: false,
                passkeyCount: 0,
                hasRecoveryCodes: false,
                remainingRecoveryCodes: 0,
                setupRequired: true,
                availableMethods: {
                    passkey: false,
                    recoveryCode: false,
                    setupRequired: true,
                },
            };
        }

        const rows = await this.dataSource.query(
            `SELECT
                (
                    SELECT COUNT(*)::int
                    FROM passkey_credentials
                    WHERE user_id = $1::uuid
                ) AS passkey_count,
                (
                    SELECT COUNT(*)::int
                    FROM mfa_recovery_codes
                    WHERE user_id = $1::uuid
                      AND used_at IS NULL
                      AND revoked_at IS NULL
                ) AS remaining_recovery_codes`,
            [userId],
        );

        const row = rows?.[0] as
            | { passkey_count?: number; remaining_recovery_codes?: number }
            | undefined;

        const passkeyCount = Math.max(0, Number(row?.passkey_count ?? 0));
        const remainingRecoveryCodes = Math.max(
            0,
            Number(row?.remaining_recovery_codes ?? 0),
        );
        const hasPasskey = passkeyCount > 0;
        const hasRecoveryCodes = remainingRecoveryCodes > 0;
        const setupRequired = !hasPasskey && !hasRecoveryCodes;

        return {
            hasPasskey,
            passkeyCount,
            hasRecoveryCodes,
            remainingRecoveryCodes,
            setupRequired,
            availableMethods: {
                passkey: hasPasskey,
                recoveryCode: hasRecoveryCodes,
                setupRequired,
            },
        };
    }

    async getElevationStatus(
        userId?: string | null,
        sessionId?: string | null,
    ): Promise<AdminElevationStatus> {
        const idleTimeoutSeconds = getElevationIdleTimeoutSeconds();
        if (!this.dataSource || !isValidUuid(userId) || !isValidUuid(sessionId)) {
            return {
                elevated: false,
                method: null,
                credentialId: null,
                grantedAt: null,
                lastActivityAt: null,
                expiresAt: null,
                remainingSeconds: 0,
                maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                idleTimeoutSeconds,
            };
        }

        const rows = await this.dataSource.query(
            `SELECT e.method,
                    e.credential_id,
                    e.granted_at,
                    e.last_activity_at,
                    e.expires_at,
                    GREATEST(
                        0,
                        FLOOR(
                            EXTRACT(
                                EPOCH FROM (
                                    LEAST(
                                        e.expires_at,
                                        COALESCE(e.last_activity_at, e.granted_at) + ($3 * interval '1 second')
                                    ) - now()
                                )
                            )
                        )
                    )::int AS remaining_seconds
             FROM admin_mfa_elevations e
             WHERE e.user_id = $1::uuid
               AND e.session_id = $2::uuid
               AND e.revoked_at IS NULL
               AND e.expires_at > now()
               AND COALESCE(e.last_activity_at, e.granted_at) + ($3 * interval '1 second') > now()
               AND e.expires_at <= e.granted_at + ($4 * interval '1 second')
               AND EXISTS (
                   SELECT 1 FROM refresh_tokens rt
                   WHERE rt.user_id = e.user_id
                     AND rt.session_id = e.session_id
                     AND rt.revoked_at IS NULL
                     AND rt.expires_at > now()
               )
             ORDER BY e.granted_at DESC
             LIMIT 1`,
            [userId, sessionId, idleTimeoutSeconds, ADMIN_VERIFICATION_TTL_SECONDS],
        );

        if (!rows || rows.length === 0) {
            return {
                elevated: false,
                method: null,
                credentialId: null,
                grantedAt: null,
                lastActivityAt: null,
                expiresAt: null,
                remainingSeconds: 0,
                maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                idleTimeoutSeconds,
            };
        }

        const row = rows[0] as {
            method: ElevationMethod;
            credential_id: string | null;
            granted_at: Date | string;
            last_activity_at?: Date | string;
            expires_at: Date | string;
            remaining_seconds: number;
        };

        const activityRef = row.last_activity_at ?? row.granted_at;
        const idleRemainingMs =
            new Date(activityRef).getTime() + idleTimeoutSeconds * 1000 - Date.now();
        const hardRemainingMs = new Date(row.expires_at).getTime() - Date.now();
        const maxCappedRemainingMs =
            new Date(row.granted_at).getTime() +
            ADMIN_VERIFICATION_TTL_SECONDS * 1000 -
            Date.now();
        const remainingSeconds = Math.max(
            0,
            Math.min(
                Number(row.remaining_seconds),
                Math.floor(
                    Math.min(idleRemainingMs, hardRemainingMs, maxCappedRemainingMs) / 1000,
                ),
            ),
        );

        return {
            elevated: remainingSeconds > 0,
            method: remainingSeconds > 0 ? row.method : null,
            credentialId: remainingSeconds > 0 ? row.credential_id : null,
            grantedAt: new Date(row.granted_at).toISOString(),
            lastActivityAt: row.last_activity_at
                ? new Date(row.last_activity_at).toISOString()
                : new Date(row.granted_at).toISOString(),
            expiresAt: new Date(row.expires_at).toISOString(),
            remainingSeconds,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            idleTimeoutSeconds,
        };
    }

    async resolveAdminSessionState(
        userId?: string | null,
        sessionId?: string | null,
    ): Promise<{
        state: AdminSessionState;
        capabilities: AccountMfaCapabilities;
        elevation: AdminElevationStatus;
    }> {
        const capabilities = await this.getAccountMfaCapabilities(userId);
        const elevation = await this.getElevationStatus(userId, sessionId);

        if (elevation.elevated) {
            return {
                state: 'ADMIN_VERIFIED',
                capabilities,
                elevation,
            };
        }

        const fallbackState: AdminSessionState = capabilities.setupRequired
            ? 'ADMIN_SECURITY_SETUP_REQUIRED'
            : 'ADMIN_READ_ONLY';

        if (this.dataSource && isValidUuid(userId) && isValidUuid(sessionId)) {
            await this.dataSource.query(
                `UPDATE refresh_tokens
                 SET admin_session_state = $3
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL
                   AND admin_session_state <> $3`,
                [userId, sessionId, fallbackState],
            );
        }

        return {
            state: fallbackState,
            capabilities,
            elevation,
        };
    }

    async isSessionActive(
        userId?: string | null,
        sessionId?: string | null,
    ): Promise<boolean> {
        if (!this.dataSource || !isValidUuid(userId) || !isValidUuid(sessionId)) {
            return false;
        }

        const rows = await this.dataSource.query(
            `SELECT 1 FROM refresh_tokens
             WHERE user_id = $1::uuid
               AND session_id = $2::uuid
               AND revoked_at IS NULL
               AND expires_at > now()
             LIMIT 1`,
            [userId, sessionId],
        );

        return Boolean(rows && rows.length > 0);
    }

    async assertValidElevation(
        input: ElevationAssertionInput,
    ): Promise<AdminElevationStatus> {
        const ds = this.requireDataSource();
        const { user, httpMethod, path, ipAddress, requireMethod, maxAgeSeconds } =
            input;

        if (!user || !isValidUuid(user.id)) {
            throw new UnauthorizedException('Authentication required');
        }

        if (!isValidUuid(user.sessionId)) {
            const caps = await this.getAccountMfaCapabilities(user.id);
            const methodsList: ElevationMethod[] = [
                ...(caps.hasPasskey ? (['webauthn'] as const) : []),
                ...(caps.hasRecoveryCodes ? (['recovery_code'] as const) : []),
            ];
            await this.logSecurityEvent({
                actorId: user.id,
                action: 'ADMIN_MUTATION_DENIED',
                entityType: 'admin_route',
                newValues: {
                    httpMethod: httpMethod ?? null,
                    path: path ?? null,
                    reason: 'missing_session_binding',
                },
                ipAddress,
            });
            throw new ForbiddenException({
                statusCode: 403,
                code: ADMIN_STEP_UP_REQUIRED_CODE,
                stepUpRequired: true,
                adminSessionState: caps.setupRequired
                    ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                    : 'ADMIN_READ_ONLY',
                capabilities: caps,
                availableMethods: methodsList,
                message: caps.setupRequired
                    ? 'Security verification setup is required before making administrative changes.'
                    : 'Your administrator session is currently in read-only mode. Verify your identity to make changes.',
            });
        }

        // Verify session is active and not revoked in DB
        const sessionActive = await this.isSessionActive(user.id, user.sessionId);
        if (!sessionActive) {
            await this.logSecurityEvent({
                actorId: user.id,
                action: 'ADMIN_MUTATION_DENIED',
                entityType: 'admin_route',
                entityId: user.sessionId,
                newValues: {
                    httpMethod: httpMethod ?? null,
                    path: path ?? null,
                    reason: 'session_revoked_or_expired',
                },
                ipAddress,
            });
            throw new UnauthorizedException(
                'Your session has been revoked or has expired. Please sign in again.',
            );
        }

        const status = await this.getElevationStatus(user.id, user.sessionId);

        if (!status.elevated || !status.grantedAt) {
            const caps = await this.getAccountMfaCapabilities(user.id);
            const adminSessionState: AdminSessionState = caps.setupRequired
                ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                : 'ADMIN_READ_ONLY';

            await ds.query(
                `UPDATE refresh_tokens
                 SET admin_session_state = $3
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL
                   AND admin_session_state = 'ADMIN_VERIFIED'`,
                [user.id, user.sessionId, adminSessionState],
            );

            // Check whether an expired elevation existed for clearer messaging
            const expiredRows = await ds.query(
                `SELECT 1 FROM admin_mfa_elevations
                 WHERE user_id = $1::uuid AND session_id = $2::uuid
                 LIMIT 1`,
                [user.id, user.sessionId],
            );
            const hadPriorElevation = Boolean(expiredRows && expiredRows.length > 0);
            const methodsList: ElevationMethod[] = [
                ...(caps.hasPasskey ? (['webauthn'] as const) : []),
                ...(caps.hasRecoveryCodes ? (['recovery_code'] as const) : []),
            ];

            await this.logSecurityEvent({
                actorId: user.id,
                action: 'ADMIN_MUTATION_DENIED',
                entityType: 'admin_route',
                entityId: user.sessionId,
                newValues: {
                    httpMethod: httpMethod ?? null,
                    path: path ?? null,
                    reason: caps.setupRequired
                        ? 'security_setup_required'
                        : hadPriorElevation
                          ? 'elevation_expired_or_revoked'
                          : 'step_up_not_completed',
                },
                ipAddress,
            });

            throw new ForbiddenException({
                statusCode: 403,
                code: ADMIN_STEP_UP_REQUIRED_CODE,
                stepUpRequired: true,
                elevationExpired: hadPriorElevation,
                adminSessionState,
                capabilities: caps,
                availableMethods: methodsList,
                message: caps.setupRequired
                    ? 'Your administrator account does not yet have a Passkey or Emergency Recovery Code configured. Complete verified security setup to enable changes.'
                    : hadPriorElevation
                      ? 'Your 30-minute administrative verification has expired. Verify your identity to make changes.'
                      : 'Your administrator session is currently in read-only mode. Verify your identity to make changes.',
            });
        }

        if (requireMethod && status.method !== requireMethod) {
            const caps = await this.getAccountMfaCapabilities(user.id);
            await this.logSecurityEvent({
                actorId: user.id,
                action: 'ADMIN_MUTATION_DENIED',
                entityType: 'admin_route',
                entityId: user.sessionId,
                newValues: {
                    httpMethod: httpMethod ?? null,
                    path: path ?? null,
                    reason: 'fresh_passkey_required',
                    currentMethod: status.method,
                },
                ipAddress,
            });

            throw new ForbiddenException({
                statusCode: 403,
                code: FRESH_PASSKEY_REQUIRED_CODE,
                stepUpRequired: true,
                passkeyStepUpRequired: true,
                adminSessionState: 'ADMIN_VERIFIED',
                capabilities: caps,
                availableMethods: ['webauthn'],
                message:
                    'Fresh Passkey verification is required for this security-sensitive operation.',
            });
        }

        if (maxAgeSeconds && status.grantedAt) {
            const ageSeconds =
                (Date.now() - new Date(status.grantedAt).getTime()) / 1000;
            if (ageSeconds > maxAgeSeconds) {
                const caps = await this.getAccountMfaCapabilities(user.id);
                const methodsList: ElevationMethod[] =
                    requireMethod === 'webauthn'
                        ? ['webauthn']
                        : [
                              ...(caps.hasPasskey ? (['webauthn'] as const) : []),
                              ...(caps.hasRecoveryCodes
                                  ? (['recovery_code'] as const)
                                  : []),
                          ];

                await this.logSecurityEvent({
                    actorId: user.id,
                    action: 'ADMIN_MUTATION_DENIED',
                    entityType: 'admin_route',
                    entityId: user.sessionId,
                    newValues: {
                        httpMethod: httpMethod ?? null,
                        path: path ?? null,
                        reason: 'fresh_verification_window_exceeded',
                    },
                    ipAddress,
                });

                throw new ForbiddenException({
                    statusCode: 403,
                    code:
                        requireMethod === 'webauthn'
                            ? FRESH_PASSKEY_REQUIRED_CODE
                            : ADMIN_STEP_UP_REQUIRED_CODE,
                    stepUpRequired: true,
                    passkeyStepUpRequired: requireMethod === 'webauthn',
                    adminSessionState: 'ADMIN_VERIFIED',
                    capabilities: caps,
                    availableMethods: methodsList,
                    message:
                        requireMethod === 'webauthn'
                            ? 'Please perform a fresh Passkey verification to continue.'
                            : 'Please perform a fresh security verification before making this sensitive change.',
                });
            }
        }

        await ds.query(
            `UPDATE admin_mfa_elevations
             SET last_activity_at = now()
             WHERE user_id = $1::uuid
               AND session_id = $2::uuid
               AND revoked_at IS NULL
               AND expires_at > now()`,
            [user.id, user.sessionId],
        );

        return status;
    }

    async revokeElevations(
        userId: string,
        options?: { sessionId?: string | null; reason?: string },
    ): Promise<void> {
        if (!this.dataSource || !isValidUuid(userId)) {
            return;
        }
        const reason = (options?.reason ?? 'revoked').slice(0, 64);
        const caps = await this.getAccountMfaCapabilities(userId);
        const fallbackState: AdminSessionState = caps.setupRequired
            ? 'ADMIN_SECURITY_SETUP_REQUIRED'
            : 'ADMIN_READ_ONLY';

        if (isValidUuid(options?.sessionId)) {
            await this.dataSource.query(
                `UPDATE admin_mfa_elevations
                 SET revoked_at = now(),
                     revoked_reason = $3
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL`,
                [userId, options.sessionId, reason],
            );
            await this.dataSource.query(
                `UPDATE refresh_tokens
                 SET admin_session_state = $3
                 WHERE user_id = $1::uuid
                   AND session_id = $2::uuid
                   AND revoked_at IS NULL`,
                [userId, options.sessionId, fallbackState],
            );
            return;
        }

        await this.dataSource.query(
            `UPDATE admin_mfa_elevations
             SET revoked_at = now(),
                 revoked_reason = $2
             WHERE user_id = $1::uuid
               AND revoked_at IS NULL`,
            [userId, reason],
        );
        await this.dataSource.query(
            `UPDATE refresh_tokens
             SET admin_session_state = $2
             WHERE user_id = $1::uuid
               AND revoked_at IS NULL`,
            [userId, fallbackState],
        );
    }

    async issueEnrollmentInvitation(params: {
        targetUserId: string;
        issuedByUserId?: string | null;
        verificationNote?: string | null;
        ttlMinutes?: number;
        ipAddress?: string | null;
    }): Promise<{
        targetUserId: string;
        token: string;
        expiresAt: string;
    }> {
        const ds = this.requireDataSource();
        if (!isValidUuid(params.targetUserId)) {
            throw new UnauthorizedException('Invalid target administrator ID');
        }

        const userRows = await ds.query(
            `SELECT id, role FROM users WHERE id = $1::uuid LIMIT 1`,
            [params.targetUserId],
        );
        const target = userRows?.[0] as { id: string; role: string } | undefined;
        if (!target || (target.role !== 'admin' && target.role !== 'staff')) {
            throw new ForbiddenException(
                'Enrollment invitations can only be issued for administrator accounts.',
            );
        }

        const ttlMinutes = Math.min(
            60,
            Math.max(1, Math.floor(params.ttlMinutes ?? 15)),
        );
        const plaintextToken = `LUX-ENROLL-${randomBytes(18).toString('base64url')}`;
        const tokenHash = createHash('sha256')
            .update(plaintextToken)
            .digest('hex');
        const issuedBy = isValidUuid(params.issuedByUserId)
            ? params.issuedByUserId
            : null;
        const note = params.verificationNote?.trim().slice(0, 500) || null;

        const inserted = await ds.transaction(async (manager) => {
            await manager.query(
                `UPDATE admin_security_enrollments
                 SET used_at = now()
                 WHERE user_id = $1::uuid
                   AND used_at IS NULL`,
                [params.targetUserId],
            );

            return manager.query(
                `INSERT INTO admin_security_enrollments (
                    user_id,
                    token_hash,
                    issued_by,
                    verification_note,
                    expires_at
                 )
                 VALUES (
                    $1::uuid,
                    $2,
                    $3::uuid,
                    $4,
                    now() + ($5 * interval '1 minute')
                 )
                 RETURNING expires_at`,
                [
                    params.targetUserId,
                    tokenHash,
                    issuedBy,
                    note,
                    ttlMinutes,
                ],
            );
        });

        const rows = extractQueryRows<{ expires_at: Date | string }>(inserted);
        const expiresAt = rows[0]?.expires_at
            ? new Date(rows[0].expires_at).toISOString()
            : new Date(Date.now() + ttlMinutes * 60_000).toISOString();

        await this.logSecurityEvent({
            actorId: issuedBy ?? params.targetUserId,
            action: 'ADMIN_ENROLLMENT_ISSUED',
            entityType: 'admin_security_enrollment',
            entityId: params.targetUserId,
            newValues: {
                targetUserId: params.targetUserId,
                ttlMinutes,
                hasNote: Boolean(note),
            },
            ipAddress: params.ipAddress,
        });

        return {
            targetUserId: params.targetUserId,
            token: plaintextToken,
            expiresAt,
        };
    }

    async consumeEnrollmentInvitation(params: {
        userId: string;
        token: string;
        ipAddress?: string | null;
    }): Promise<void> {
        const ds = this.requireDataSource();
        if (!isValidUuid(params.userId)) {
            throw new UnauthorizedException('Invalid administrator account');
        }

        await this.assertWithinMfaRateLimit(
            params.userId,
            params.ipAddress,
            'enrollment_token',
        );

        const trimmed = params.token?.trim() ?? '';
        if (!trimmed) {
            await this.recordMfaAttempt(
                params.userId,
                params.ipAddress,
                'enrollment_token',
                false,
            );
            throw new UnauthorizedException(
                'A verified security enrollment token is required.',
            );
        }

        const tokenHash = createHash('sha256').update(trimmed).digest('hex');

        const updated = await ds.query(
            `UPDATE admin_security_enrollments
             SET used_at = now()
             WHERE user_id = $1::uuid
               AND token_hash = $2
               AND used_at IS NULL
               AND expires_at > now()
             RETURNING id`,
            [params.userId, tokenHash],
        );

        const rows = extractQueryRows<{ id: string }>(updated);
        if (!rows || rows.length === 0) {
            await this.recordMfaAttempt(
                params.userId,
                params.ipAddress,
                'enrollment_token',
                false,
            );
            await this.logSecurityEvent({
                actorId: params.userId,
                action: 'ADMIN_ENROLLMENT_FAILED',
                entityType: 'admin_security_enrollment',
                entityId: params.userId,
                ipAddress: params.ipAddress,
            });
            throw new UnauthorizedException(
                'Invalid, expired, or already used security enrollment token.',
            );
        }

        await this.recordMfaAttempt(
            params.userId,
            params.ipAddress,
            'enrollment_token',
            true,
        );
        await this.logSecurityEvent({
            actorId: params.userId,
            action: 'ADMIN_ENROLLMENT_VERIFIED',
            entityType: 'admin_security_enrollment',
            entityId: rows[0].id,
            ipAddress: params.ipAddress,
        });
    }

    async revokeSession(
        userId: string,
        sessionId: string,
        reason = 'logout',
    ): Promise<void> {
        if (!this.dataSource || !isValidUuid(userId) || !isValidUuid(sessionId)) {
            return;
        }

        await this.dataSource.query(
            `UPDATE refresh_tokens
             SET revoked_at = now()
             WHERE user_id = $1::uuid
               AND session_id = $2::uuid
               AND revoked_at IS NULL`,
            [userId, sessionId],
        );

        await this.revokeElevations(userId, { sessionId, reason });
    }

    async revokeAllUserSessions(userId: string, reason = 'security_reset'): Promise<void> {
        if (!this.dataSource || !isValidUuid(userId)) {
            return;
        }

        await this.dataSource.query(
            `UPDATE refresh_tokens
             SET revoked_at = now()
             WHERE user_id = $1::uuid
               AND revoked_at IS NULL`,
            [userId],
        );

        await this.revokeElevations(userId, { reason });
    }

    async assertWithinMfaRateLimit(
        userId?: string | null,
        ipAddress?: string | null,
        attemptType = 'recovery_code',
    ): Promise<void> {
        if (!this.dataSource) {
            return;
        }

        const normalizedIp = normalizeIpAddress(ipAddress);

        if (isValidUuid(userId)) {
            const userCountRows = await this.dataSource.query(
                `SELECT COUNT(*)::int AS failed_count
                 FROM mfa_verification_attempts
                 WHERE user_id = $1::uuid
                   AND attempt_type = $2
                   AND succeeded = false
                   AND created_at > now() - ($3 * interval '1 minute')`,
                [userId, attemptType, MFA_FAILURE_WINDOW_MINUTES],
            );
            const failedCount = Number(userCountRows?.[0]?.failed_count ?? 0);
            if (failedCount >= MFA_FAILURE_MAX_ATTEMPTS) {
                throw new HttpException(
                    {
                        statusCode: HttpStatus.TOO_MANY_REQUESTS,
                        code: 'MFA_RATE_LIMITED',
                        message:
                            'Too many verification attempts. Please wait a few minutes or use a registered Passkey.',
                    },
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
        }

        if (normalizedIp) {
            const ipCountRows = await this.dataSource.query(
                `SELECT COUNT(*)::int AS failed_count
                 FROM mfa_verification_attempts
                 WHERE ip_address = $1::inet
                   AND attempt_type = $2
                   AND succeeded = false
                   AND created_at > now() - ($3 * interval '1 minute')`,
                [normalizedIp, attemptType, MFA_IP_FAILURE_WINDOW_MINUTES],
            );
            const ipFailedCount = Number(ipCountRows?.[0]?.failed_count ?? 0);
            if (ipFailedCount >= MFA_IP_FAILURE_MAX_ATTEMPTS) {
                throw new HttpException(
                    {
                        statusCode: HttpStatus.TOO_MANY_REQUESTS,
                        code: 'MFA_IP_RATE_LIMITED',
                        message:
                            'Too many verification attempts from this network. Please wait before trying again.',
                    },
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
        }
    }

    async recordMfaAttempt(
        userId: string | null | undefined,
        ipAddress: string | null | undefined,
        attemptType: string,
        succeeded: boolean,
    ): Promise<void> {
        if (!this.dataSource) {
            return;
        }

        const safeUserId = isValidUuid(userId) ? userId : null;
        const normalizedIp = normalizeIpAddress(ipAddress);

        try {
            await this.dataSource.query(
                `INSERT INTO mfa_verification_attempts (user_id, ip_address, attempt_type, succeeded)
                 VALUES ($1::uuid, $2::inet, $3, $4)`,
                [safeUserId, normalizedIp, attemptType.slice(0, 32), succeeded],
            );
        } catch (error) {
            this.logger.warn(
                `Failed to record MFA attempt (${attemptType}): ${(error as Error).message}`,
            );
        }
    }

    async logSecurityEvent(input: SecurityAuditEventInput): Promise<void> {
        if (!this.dataSource) {
            return;
        }

        const safeActorId = isValidUuid(input.actorId) ? input.actorId : null;
        const safeEntityId = isValidUuid(input.entityId) ? input.entityId : null;
        const safeIp = normalizeIpAddress(input.ipAddress);
        const safeOld = input.oldValues
            ? JSON.stringify(sanitizeAuditPayload(input.oldValues))
            : null;
        const safeNew = input.newValues
            ? JSON.stringify(sanitizeAuditPayload(input.newValues))
            : null;

        try {
            await this.dataSource.query(
                `INSERT INTO audit_logs (
                    actor_id,
                    action,
                    entity_type,
                    entity_id,
                    old_values,
                    new_values,
                    ip_address
                 )
                 VALUES ($1::uuid, $2, $3, $4::uuid, $5::jsonb, $6::jsonb, $7::inet)`,
                [
                    safeActorId,
                    input.action.slice(0, 50),
                    input.entityType.slice(0, 50),
                    safeEntityId,
                    safeOld,
                    safeNew,
                    safeIp,
                ],
            );
        } catch (error) {
            this.logger.warn(
                `Failed to insert security audit event ${input.action}: ${(error as Error).message}`,
            );
        }
    }

    generateSessionId(): string {
        return randomUUID();
    }
}
