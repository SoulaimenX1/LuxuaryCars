import {
    ForbiddenException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
    Optional,
    ServiceUnavailableException,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { AccountStatus, User, UserRole } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/users.service.js';
import {
    formatMfaUserAgent,
    generateMfaRefreshToken,
    hashAuthToken,
    normalizeInetAddress,
    type AuthRequestMetadata,
} from '../auth.service.js';
import {
    ADMIN_VERIFICATION_TTL_SECONDS,
    AdminStepUpService,
    extractQueryRows,
    getElevationIdleTimeoutSeconds,
    type AccountMfaCapabilities,
    type AdminElevationStatus,
    type AdminSessionState,
    type ElevationMethod,
    isValidUuid,
} from './admin-step-up.service.js';

interface RateLimitEntry {
    count: number;
    lockedUntil: number;
}

const RECOVERY_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const RECOVERY_CODE_COUNT = 10;

export function normalizeRecoveryCodeInput(rawCode?: string | null): string | null {
    if (!rawCode || typeof rawCode !== 'string') {
        return null;
    }
    const alnum = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (alnum.length === 8) {
        return `${alnum.slice(0, 4)}-${alnum.slice(4, 8)}`;
    }
    if (alnum.length === 12) {
        return `${alnum.slice(0, 4)}-${alnum.slice(4, 8)}-${alnum.slice(8, 12)}`;
    }
    if (alnum.length === 16) {
        return `${alnum.slice(0, 4)}-${alnum.slice(4, 8)}-${alnum.slice(8, 12)}-${alnum.slice(12, 16)}`;
    }
    return null;
}

export function generateHighEntropyRecoveryCode(): string {
    const bytes = crypto.randomBytes(16);
    let chars = '';
    for (let i = 0; i < 16; i++) {
        // Alphabet length is 32, so bitmask 31 yields exact uniform distribution without modulo bias.
        chars += RECOVERY_CODE_ALPHABET[bytes[i] & 31];
    }
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

@Injectable()
export class MfaService {
    private readonly logger = new Logger(MfaService.name);

    // Process-local fast burst limiter combined with PostgreSQL-backed rate limiter
    private readonly failedAttempts = new Map<string, RateLimitEntry>();

    constructor(
        private readonly jwtService: JwtService,
        private readonly usersService: UsersService,
        private readonly dataSource: DataSource,
        @Optional()
        private readonly configService?: ConfigService,
        @Optional()
        private readonly adminStepUpService?: AdminStepUpService,
    ) {}

    private ensureDatabaseReady(): void {
        if (!this.dataSource || this.dataSource.isInitialized === false) {
            throw new ServiceUnavailableException(
                'MFA database storage is unavailable',
            );
        }
    }

    private getAccessExpiresInSeconds(): number {
        const configured = this.configService?.get<number>(
            'JWT_ACCESS_EXPIRES_IN_SECONDS',
        );
        if (typeof configured === 'number' && configured > 0) {
            return configured;
        }
        const rawEnv = process.env.JWT_ACCESS_EXPIRES_IN_SECONDS;
        const parsedEnv = rawEnv ? Number(rawEnv) : NaN;
        if (Number.isFinite(parsedEnv) && parsedEnv > 0) {
            return parsedEnv;
        }
        return 900;
    }

    private getRefreshExpiresInSeconds(): number {
        const configured = this.configService?.get<number>(
            'JWT_REFRESH_EXPIRES_IN_SECONDS',
        );
        if (typeof configured === 'number' && configured > 0) {
            return configured;
        }
        const rawEnv = process.env.JWT_REFRESH_EXPIRES_IN_SECONDS;
        const parsedEnv = rawEnv ? Number(rawEnv) : NaN;
        if (Number.isFinite(parsedEnv) && parsedEnv > 0) {
            return parsedEnv;
        }
        return 30 * 24 * 60 * 60;
    }

    /**
     * Issue restricted 5-minute pre-auth token (scope: 'mfa_pending')
     */
    async generatePreAuthToken(user: User): Promise<{
        preAuthToken: string;
        expiresIn: number;
        user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'role'>;
    }> {
        const expiresIn = 300;
        const preAuthToken = await this.jwtService.signAsync(
            {
                sub: user.id,
                role: user.role,
                scope: 'mfa_pending',
                pre_auth: true,
                mfa_verified: false,
                amr: ['pwd'],
            },
            { expiresIn },
        );

        return {
            preAuthToken,
            expiresIn,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
        };
    }

    /**
     * Validate pre-auth token and return authenticating active user
     */
    async validatePreAuthToken(preAuthToken: string): Promise<User> {
        if (!preAuthToken) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        let payload: {
            sub?: unknown;
            scope?: unknown;
            pre_auth?: unknown;
        };
        try {
            payload = await this.jwtService.verifyAsync(preAuthToken);
        } catch {
            throw new UnauthorizedException('Invalid or expired pre-auth token');
        }

        if (
            !payload ||
            typeof payload.sub !== 'string' ||
            payload.scope !== 'mfa_pending' ||
            payload.pre_auth !== true
        ) {
            throw new UnauthorizedException('Invalid pre-authentication session');
        }

        const user = await this.usersService.findById(payload.sub);
        if (!user || user.status !== AccountStatus.ACTIVE) {
            throw new UnauthorizedException('Account unavailable');
        }

        return user;
    }

    /**
     * Rate limit verification: max 3 attempts per 5 minutes in memory + persistent DB check.
     */
    private async checkRateLimit(
        key: string,
        userId?: string,
        ipAddress?: string,
        attemptType = 'recovery_code',
    ): Promise<void> {
        const entry = this.failedAttempts.get(key);
        const now = Date.now();

        if (entry) {
            if (entry.lockedUntil > now) {
                const remainingSeconds = Math.ceil((entry.lockedUntil - now) / 1000);
                throw new HttpException(
                    `Too many failed MFA attempts. Account temporarily locked for ${remainingSeconds} seconds.`,
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }

            if (entry.lockedUntil <= now && entry.count >= 3) {
                this.failedAttempts.delete(key);
            }
        }

        if (this.adminStepUpService) {
            await this.adminStepUpService.assertWithinMfaRateLimit(
                userId,
                ipAddress,
                attemptType,
            );
        }
    }

    private async recordFailedAttempt(
        key: string,
        userId?: string,
        ipAddress?: string,
        attemptType = 'recovery_code',
    ): Promise<void> {
        const now = Date.now();
        const entry = this.failedAttempts.get(key) || { count: 0, lockedUntil: 0 };
        entry.count += 1;

        if (entry.count >= 3) {
            entry.lockedUntil = now + 5 * 60 * 1000;
            this.logger.warn(`Rate limit triggered for MFA identifier: ${key}`);
        }

        this.failedAttempts.set(key, entry);

        if (this.adminStepUpService) {
            await this.adminStepUpService.recordMfaAttempt(
                userId,
                ipAddress,
                attemptType,
                false,
            );
        }
    }

    private async recordSuccessfulAttempt(
        key: string,
        userId: string,
        ipAddress?: string,
        attemptType = 'recovery_code',
    ): Promise<void> {
        this.failedAttempts.delete(key);
        if (this.adminStepUpService) {
            await this.adminStepUpService.recordMfaAttempt(
                userId,
                ipAddress,
                attemptType,
                true,
            );
        }
    }

    /**
     * Generate 10 cryptographically secure, high-entropy single-use Argon2id recovery codes.
     * Atomically invalidates all prior unconsumed codes in PostgreSQL.
     */
    async generateRecoveryCodes(
        userId: string,
        meta?: AuthRequestMetadata & { revokeRecoveryElevations?: boolean },
    ): Promise<string[]> {
        this.ensureDatabaseReady();
        if (!isValidUuid(userId)) {
            throw new UnauthorizedException('Invalid administrator account');
        }

        const rawCodes: string[] = [];
        const hashes: string[] = [];

        for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
            const rawCode = generateHighEntropyRecoveryCode();
            rawCodes.push(rawCode);
            const hash = await argon2.hash(rawCode, {
                type: argon2.argon2id,
            });
            hashes.push(hash);
        }

        const runStorage = async (
            exec: (sql: string, params?: unknown[]) => Promise<unknown[]>,
        ) => {
            await exec(`SELECT id FROM users WHERE id = $1::uuid FOR UPDATE`, [
                userId,
            ]);

            await exec(
                `UPDATE mfa_recovery_codes
                 SET revoked_at = now()
                 WHERE user_id = $1::uuid
                   AND used_at IS NULL
                   AND revoked_at IS NULL`,
                [userId],
            );

            for (const hash of hashes) {
                await exec(
                    `INSERT INTO mfa_recovery_codes (user_id, code_hash)
                     VALUES ($1::uuid, $2)`,
                    [userId, hash],
                );
            }

            await exec(
                `UPDATE users
                 SET mfa_enrolled = true,
                     mfa_recovery_regenerated_at = now()
                 WHERE id = $1::uuid`,
                [userId],
            );
        };

        if (typeof this.dataSource.transaction === 'function') {
            await this.dataSource.transaction(async (manager: EntityManager) => {
                await runStorage((sql, params) => manager.query(sql, params));
            });
        } else {
            await runStorage((sql, params) => this.dataSource.query(sql, params));
        }

        if (this.adminStepUpService) {
            if (meta?.revokeRecoveryElevations) {
                await this.dataSource.query(
                    `UPDATE admin_mfa_elevations
                     SET revoked_at = now(),
                         revoked_reason = 'recovery_codes_regenerated'
                     WHERE user_id = $1::uuid
                       AND method = 'recovery_code'
                       AND revoked_at IS NULL`,
                    [userId],
                );
            }

            await this.adminStepUpService.logSecurityEvent({
                actorId: userId,
                action: 'RECOVERY_CODES_REGENERATED',
                entityType: 'mfa_recovery_codes',
                entityId: userId,
                newValues: {
                    generatedCount: rawCodes.length,
                },
                ipAddress: meta?.ipAddress,
            });
        }

        return rawCodes;
    }

    /**
     * Validates and atomically consumes a single-use recovery code for the specified user.
     * Serialized per user row via PostgreSQL SELECT ... FOR UPDATE transaction so two concurrent
     * redemption requests for the same code cannot both succeed.
     */
    async consumeRecoveryCodeForUser(
        userId: string,
        rawCode: string,
        meta?: AuthRequestMetadata,
    ): Promise<{ remainingUnusedCount: number }> {
        this.ensureDatabaseReady();
        if (!isValidUuid(userId)) {
            throw new UnauthorizedException('Verification failed');
        }

        const rateLimitKey = `mfa:recovery:${userId}`;
        await this.checkRateLimit(
            rateLimitKey,
            userId,
            meta?.ipAddress ?? undefined,
            'recovery_code',
        );

        const normalizedCode = normalizeRecoveryCodeInput(rawCode);
        if (!normalizedCode) {
            await this.recordFailedAttempt(
                rateLimitKey,
                userId,
                meta?.ipAddress ?? undefined,
                'recovery_code',
            );
            if (this.adminStepUpService) {
                await this.adminStepUpService.logSecurityEvent({
                    actorId: userId,
                    action: 'RECOVERY_CODE_FAILED',
                    entityType: 'mfa_recovery_codes',
                    entityId: userId,
                    newValues: { reason: 'verification_failed' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Verification failed. Check your recovery code and try again.',
            );
        }

        const attemptAtomicConsume = async (
            exec: (sql: string, params?: unknown[]) => Promise<unknown[]>,
        ): Promise<{ matched: boolean; remainingUnusedCount: number }> => {
            await exec(`SELECT id FROM users WHERE id = $1::uuid FOR UPDATE`, [
                userId,
            ]);

            const candidateRows = (await exec(
                `SELECT id, code_hash
                 FROM mfa_recovery_codes
                 WHERE user_id = $1::uuid
                   AND used_at IS NULL
                   AND revoked_at IS NULL
                 FOR UPDATE`,
                [userId],
            )) as Array<{ id: string; code_hash: string }>;

            let matchedRowId: string | null = null;
            for (const row of candidateRows ?? []) {
                try {
                    if (await argon2.verify(row.code_hash, normalizedCode)) {
                        matchedRowId = row.id;
                        break;
                    }
                } catch {
                    // Malformed verifier must not leak or abort remaining candidate checks
                }
            }

            if (!matchedRowId) {
                return { matched: false, remainingUnusedCount: candidateRows?.length ?? 0 };
            }

            const rawUpdated = await exec(
                `UPDATE mfa_recovery_codes
                 SET used_at = now()
                 WHERE id = $1::uuid
                   AND used_at IS NULL
                   AND revoked_at IS NULL
                 RETURNING id`,
                [matchedRowId],
            );
            const updated = extractQueryRows<{ id: string }>(rawUpdated);

            if (updated.length !== 1) {
                return { matched: false, remainingUnusedCount: candidateRows?.length ?? 0 };
            }

            const remainingRows = (await exec(
                `SELECT COUNT(*)::int AS remaining_count
                 FROM mfa_recovery_codes
                 WHERE user_id = $1::uuid
                   AND used_at IS NULL
                   AND revoked_at IS NULL`,
                [userId],
            )) as Array<{ remaining_count: number }>;

            return {
                matched: true,
                remainingUnusedCount: Number(remainingRows?.[0]?.remaining_count ?? 0),
            };
        };

        const outcome =
            typeof this.dataSource.transaction === 'function'
                ? await this.dataSource.transaction(async (manager) =>
                      attemptAtomicConsume((sql, params) => manager.query(sql, params)),
                  )
                : await attemptAtomicConsume((sql, params) =>
                      this.dataSource.query(sql, params),
                  );

        if (!outcome.matched) {
            await this.recordFailedAttempt(
                rateLimitKey,
                userId,
                meta?.ipAddress ?? undefined,
                'recovery_code',
            );
            if (this.adminStepUpService) {
                await this.adminStepUpService.logSecurityEvent({
                    actorId: userId,
                    action: 'RECOVERY_CODE_FAILED',
                    entityType: 'mfa_recovery_codes',
                    entityId: userId,
                    newValues: { reason: 'verification_failed' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Verification failed. Check your recovery code and try again.',
            );
        }

        await this.recordSuccessfulAttempt(
            rateLimitKey,
            userId,
            meta?.ipAddress ?? undefined,
            'recovery_code',
        );

        if (this.adminStepUpService) {
            await this.adminStepUpService.logSecurityEvent({
                actorId: userId,
                action: 'RECOVERY_CODE_USED',
                entityType: 'mfa_recovery_codes',
                entityId: userId,
                newValues: {
                    remainingUnusedCount: outcome.remainingUnusedCount,
                },
                ipAddress: meta?.ipAddress,
            });
        }

        return { remainingUnusedCount: outcome.remainingUnusedCount };
    }

    /**
     * Flow A Step 2: Complete pre-auth login challenge via single-use recovery code.
     */
    async verifyRecoveryCode(
        preAuthToken: string,
        code: string,
        meta?: AuthRequestMetadata,
    ) {
        const user = await this.validatePreAuthToken(preAuthToken);
        await this.consumeRecoveryCodeForUser(user.id, code, meta);
        return this.issueFullTokens(user, ['pwd', 'recovery_code'], meta);
    }

    /**
     * Step-up an active authenticated admin session using a single-use recovery code
     * without issuing a new session or bypassing primary session ownership.
     */
    async stepUpWithRecoveryCode(
        user: User,
        sessionId: string | undefined,
        code: string,
        meta?: AuthRequestMetadata,
    ) {
        if (!sessionId || !isValidUuid(sessionId)) {
            throw new UnauthorizedException('Active session binding required');
        }
        if (user.role !== UserRole.ADMIN && user.role !== UserRole.STAFF) {
            throw new ForbiddenException('Only privileged staff can obtain admin elevation');
        }

        const { remainingUnusedCount } = await this.consumeRecoveryCodeForUser(
            user.id,
            code,
            meta,
        );

        const elevation = await this.grantElevationForExistingSession(
            user,
            sessionId,
            'recovery_code',
            null,
            ['pwd', 'recovery_code'],
            meta,
        );

        return {
            verified: true,
            adminSessionState: 'ADMIN_VERIFIED' as AdminSessionState,
            remainingUnusedCount,
            ...elevation,
        };
    }

    /**
     * Step-up an active authenticated admin session using verified WebAuthn passkey ownership.
     */
    async stepUpWithPasskey(
        user: User,
        sessionId: string | undefined,
        credentialId: string,
        meta?: AuthRequestMetadata,
    ) {
        if (!sessionId || !isValidUuid(sessionId)) {
            throw new UnauthorizedException('Active session binding required');
        }
        if (user.role !== UserRole.ADMIN && user.role !== UserRole.STAFF) {
            throw new ForbiddenException('Only privileged staff can obtain admin elevation');
        }

        const elevation = await this.grantElevationForExistingSession(
            user,
            sessionId,
            'webauthn',
            credentialId,
            ['pwd', 'webauthn'],
            meta,
        );

        return {
            verified: true,
            adminSessionState: 'ADMIN_VERIFIED' as AdminSessionState,
            ...elevation,
        };
    }

    async getAccountMfaCapabilitiesSafe(
        userId: string,
    ): Promise<AccountMfaCapabilities> {
        if (this.adminStepUpService) {
            return this.adminStepUpService.getAccountMfaCapabilities(userId);
        }

        const recoveryMeta = await this.getRecoveryCodesMetadata(userId);
        let passkeyCount = 0;
        if (this.dataSource && this.dataSource.isInitialized !== false && isValidUuid(userId)) {
            const passkeyRows = await this.dataSource.query(
                `SELECT COUNT(*)::int AS passkey_count
                 FROM passkey_credentials
                 WHERE user_id = $1::uuid`,
                [userId],
            );
            passkeyCount = Math.max(0, Number(passkeyRows?.[0]?.passkey_count ?? 0));
        }

        const hasPasskey = passkeyCount > 0;
        const remainingRecoveryCodes = recoveryMeta.remainingUnusedCount;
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

    /**
     * Returns conditional MFA options ONLY after verifying a valid pre-authentication token.
     * Never exposes account security configuration before primary email+password authentication.
     */
    async getChallengeMetadata(preAuthToken: string) {
        const user = await this.validatePreAuthToken(preAuthToken);
        const capabilities = await this.getAccountMfaCapabilitiesSafe(user.id);
        const isMfaEnforcedGlobal = process.env.ENABLE_MANDATORY_ADMIN_MFA === 'true';
        const adminState: AdminSessionState = capabilities.setupRequired
            ? 'ADMIN_SECURITY_SETUP_REQUIRED'
            : 'ADMIN_READ_ONLY';

        return {
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
            hasPasskey: capabilities.hasPasskey,
            passkeyCount: capabilities.passkeyCount,
            hasRecoveryCodes: capabilities.hasRecoveryCodes,
            unusedRecoveryCodesCount: capabilities.remainingRecoveryCodes,
            setupRequired: capabilities.setupRequired,
            availableMethods: capabilities.availableMethods,
            adminState,
            canSkip: !isMfaEnforcedGlobal,
        };
    }

    /**
     * Transitions a password-authenticated admin into an un-elevated read-only dashboard session
     * (STATE A ADMIN_READ_ONLY or STATE C ADMIN_SECURITY_SETUP_REQUIRED) when Skip is chosen.
     */
    async skipMfaToReadOnly(preAuthToken: string, meta?: AuthRequestMetadata) {
        if (process.env.ENABLE_MANDATORY_ADMIN_MFA === 'true') {
            throw new ForbiddenException(
                'Mandatory administrator verification is enabled; read-only skip is disabled.',
            );
        }

        const user = await this.validatePreAuthToken(preAuthToken);
        const capabilities = await this.getAccountMfaCapabilitiesSafe(user.id);
        const adminSessionState: AdminSessionState = capabilities.setupRequired
            ? 'ADMIN_SECURITY_SETUP_REQUIRED'
            : 'ADMIN_READ_ONLY';

        const sessionId =
            this.adminStepUpService?.generateSessionId() ?? crypto.randomUUID();
        const expiresIn = this.getAccessExpiresInSeconds();
        const refreshExpiresIn = this.getRefreshExpiresInSeconds();
        const refreshToken = generateMfaRefreshToken();
        const idleTimeoutSeconds = getElevationIdleTimeoutSeconds();

        const accessToken = await this.jwtService.signAsync(
            {
                sub: user.id,
                role: user.role,
                scope: 'authenticated',
                mfa_verified: false,
                amr: ['pwd'],
                sid: sessionId,
            },
            { expiresIn },
        );

        if (this.dataSource && this.dataSource.isInitialized !== false) {
            const tokenHash = hashAuthToken(refreshToken);
            const ipAddress = normalizeInetAddress(meta?.ipAddress);
            const userAgent = formatMfaUserAgent(meta?.userAgent, ['pwd']);

            await this.dataSource.query(
                `INSERT INTO refresh_tokens
                    (user_id, session_id, admin_session_state, token_hash, expires_at, ip_address, user_agent)
                 VALUES
                    ($1::uuid, $2::uuid, $3, $4, now() + ($5::int * interval '1 second'), $6::inet, $7)`,
                [
                    user.id,
                    sessionId,
                    adminSessionState,
                    tokenHash,
                    refreshExpiresIn,
                    ipAddress,
                    userAgent,
                ],
            );

            await this.dataSource.query(
                `UPDATE users SET last_login_at = now() WHERE id = $1::uuid`,
                [user.id],
            );

            await this.adminStepUpService?.logSecurityEvent({
                actorId: user.id,
                action: 'ADMIN_READ_ONLY_SKIP',
                entityType: 'user_session',
                entityId: sessionId,
                newValues: {
                    adminSessionState,
                    hasPasskey: capabilities.hasPasskey,
                    hasRecoveryCodes: capabilities.hasRecoveryCodes,
                },
                ipAddress: meta?.ipAddress,
            });
        }

        return {
            accessToken,
            refreshToken,
            expiresIn,
            refreshExpiresIn,
            tokenType: 'Bearer',
            adminSessionState,
            availableMethods: capabilities.availableMethods,
            elevation: {
                elevated: false,
                method: null,
                credentialId: null,
                grantedAt: null,
                lastActivityAt: null,
                expiresAt: null,
                remainingSeconds: 0,
                maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                idleTimeoutSeconds,
            } as AdminElevationStatus,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
        };
    }

    /**
     * Completes initial MFA bootstrap for an admin in STATE C (ADMIN_SECURITY_SETUP_REQUIRED)
     * by atomically consuming an out-of-band / fresh-admin issued enrollment token.
     */
    async verifyEnrollmentWithSession(params: {
        user: User;
        sessionId?: string | null;
        token: string;
        meta?: AuthRequestMetadata;
    }) {
        if (!this.adminStepUpService) {
            throw new ServiceUnavailableException('Security enrollment service unavailable');
        }
        if (!params.sessionId || !isValidUuid(params.sessionId)) {
            throw new UnauthorizedException('Active session binding required');
        }
        if (
            params.user.role !== UserRole.ADMIN &&
            params.user.role !== UserRole.STAFF
        ) {
            throw new ForbiddenException(
                'Only administrator accounts can redeem admin security enrollment tokens.',
            );
        }

        await this.adminStepUpService.consumeEnrollmentInvitation({
            userId: params.user.id,
            token: params.token,
            ipAddress: params.meta?.ipAddress,
        });

        const recoveryCodes = await this.generateRecoveryCodes(params.user.id, {
            ipAddress: params.meta?.ipAddress,
            userAgent: params.meta?.userAgent,
            revokeRecoveryElevations: false,
        });

        const elevated = await this.grantElevationForExistingSession(
            params.user,
            params.sessionId,
            'recovery_code',
            null,
            ['pwd', 'recovery_code'],
            params.meta,
        );

        return {
            verified: true,
            adminSessionState: 'ADMIN_VERIFIED' as AdminSessionState,
            recoveryCodes,
            count: recoveryCodes.length,
            remainingUnusedCount: recoveryCodes.length,
            ...elevated,
        };
    }

    async verifyEnrollmentWithPreAuth(params: {
        preAuthToken: string;
        token: string;
        meta?: AuthRequestMetadata;
    }) {
        if (!this.adminStepUpService) {
            throw new ServiceUnavailableException('Security enrollment service unavailable');
        }

        const user = await this.validatePreAuthToken(params.preAuthToken);
        await this.adminStepUpService.consumeEnrollmentInvitation({
            userId: user.id,
            token: params.token,
            ipAddress: params.meta?.ipAddress,
        });

        const recoveryCodes = await this.generateRecoveryCodes(user.id, {
            ipAddress: params.meta?.ipAddress,
            userAgent: params.meta?.userAgent,
            revokeRecoveryElevations: false,
        });

        const session = await this.issueFullTokens(
            user,
            ['pwd', 'recovery_code'],
            params.meta,
        );

        return {
            ...session,
            recoveryCodes,
            count: recoveryCodes.length,
            remainingUnusedCount: recoveryCodes.length,
        };
    }

    private async grantElevationForExistingSession(
        user: User,
        sessionId: string,
        method: ElevationMethod,
        credentialId: string | null,
        amr: string[],
        meta?: AuthRequestMetadata,
    ) {
        if (!this.adminStepUpService) {
            throw new ServiceUnavailableException('Elevation service unavailable');
        }

        const elevation = await this.adminStepUpService.grantElevation({
            userId: user.id,
            sessionId,
            method,
            credentialId,
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
            ttlSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
        });

        const expiresIn = this.getAccessExpiresInSeconds();
        const accessToken = await this.jwtService.signAsync(
            {
                sub: user.id,
                role: user.role,
                scope: 'authenticated',
                mfa_verified: true,
                amr,
                sid: sessionId,
            },
            { expiresIn },
        );

        return {
            accessToken,
            expiresIn,
            elevation,
        };
    }

    async getRecoveryCodesMetadata(userId: string): Promise<{
        remainingUnusedCount: number;
        totalGeneratedCount: number;
        lastRegeneratedAt: string | null;
    }> {
        if (!this.dataSource || this.dataSource.isInitialized === false || !isValidUuid(userId)) {
            return {
                remainingUnusedCount: 0,
                totalGeneratedCount: 0,
                lastRegeneratedAt: null,
            };
        }

        const [countRows, userRows] = await Promise.all([
            this.dataSource.query(
                `SELECT
                    COUNT(*) FILTER (WHERE used_at IS NULL AND revoked_at IS NULL)::int AS remaining_count,
                    COUNT(*)::int AS total_count,
                    MAX(created_at) AS latest_created_at
                 FROM mfa_recovery_codes
                 WHERE user_id = $1::uuid`,
                [userId],
            ),
            this.dataSource.query(
                `SELECT mfa_recovery_regenerated_at
                 FROM users
                 WHERE id = $1::uuid`,
                [userId],
            ),
        ]);

        const counts = countRows?.[0] as
            | {
                  remaining_count?: number;
                  total_count?: number;
                  latest_created_at?: Date | string | null;
              }
            | undefined;
        const userRow = userRows?.[0] as
            | { mfa_recovery_regenerated_at?: Date | string | null }
            | undefined;

        const regeneratedAt =
            userRow?.mfa_recovery_regenerated_at ?? counts?.latest_created_at ?? null;

        return {
            remainingUnusedCount: Number(counts?.remaining_count ?? 0),
            totalGeneratedCount: Number(counts?.total_count ?? 0),
            lastRegeneratedAt: regeneratedAt
                ? new Date(regeneratedAt).toISOString()
                : null,
        };
    }

    async getMfaPolicyStatus(
        userId: string,
        sessionId?: string | null,
    ): Promise<{
        adminSessionState: AdminSessionState;
        hasPasskey: boolean;
        passkeyCount: number;
        hasRecoveryCodes: boolean;
        remainingRecoveryCodes: number;
        lastRecoveryRegeneratedAt: string | null;
        setupRequired: boolean;
        availableMethods: AccountMfaCapabilities['availableMethods'];
        elevation: AdminElevationStatus;
    }> {
        if (this.adminStepUpService) {
            const [resolved, recoveryMeta] = await Promise.all([
                this.adminStepUpService.resolveAdminSessionState(userId, sessionId),
                this.getRecoveryCodesMetadata(userId),
            ]);
            return {
                adminSessionState: resolved.state,
                hasPasskey: resolved.capabilities.hasPasskey,
                passkeyCount: resolved.capabilities.passkeyCount,
                hasRecoveryCodes: resolved.capabilities.hasRecoveryCodes,
                remainingRecoveryCodes: recoveryMeta.remainingUnusedCount,
                lastRecoveryRegeneratedAt: recoveryMeta.lastRegeneratedAt,
                setupRequired: resolved.capabilities.setupRequired,
                availableMethods: resolved.capabilities.availableMethods,
                elevation: resolved.elevation,
            };
        }

        const [passkeyRows, recoveryMeta] = await Promise.all([
            this.dataSource && this.dataSource.isInitialized !== false && isValidUuid(userId)
                ? this.dataSource.query(
                      `SELECT COUNT(*)::int AS passkey_count
                       FROM passkey_credentials
                       WHERE user_id = $1::uuid`,
                      [userId],
                  )
                : Promise.resolve([{ passkey_count: 0 }]),
            this.getRecoveryCodesMetadata(userId),
        ]);

        const passkeyCount = Number(passkeyRows?.[0]?.passkey_count ?? 0);
        const hasPasskey = passkeyCount > 0;
        const hasRecoveryCodes = recoveryMeta.remainingUnusedCount > 0;
        const setupRequired = !hasPasskey && !hasRecoveryCodes;

        return {
            adminSessionState: setupRequired
                ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                : 'ADMIN_READ_ONLY',
            hasPasskey,
            passkeyCount,
            hasRecoveryCodes,
            remainingRecoveryCodes: recoveryMeta.remainingUnusedCount,
            lastRecoveryRegeneratedAt: recoveryMeta.lastRegeneratedAt,
            setupRequired,
            availableMethods: {
                passkey: hasPasskey,
                recoveryCode: hasRecoveryCodes,
                setupRequired,
            },
            elevation: {
                elevated: false,
                method: null,
                credentialId: null,
                grantedAt: null,
                lastActivityAt: null,
                expiresAt: null,
                remainingSeconds: 0,
                maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                idleTimeoutSeconds: getElevationIdleTimeoutSeconds(),
            },
        };
    }

    /**
     * Issue full session tokens with server-controlled assurance claims and session-bound elevation
     */
    async issueFullTokens(
        user: User,
        amr: string[],
        meta?: AuthRequestMetadata & { credentialId?: string | null },
    ) {
        const sessionId =
            this.adminStepUpService?.generateSessionId() ?? crypto.randomUUID();
        const expiresIn = this.getAccessExpiresInSeconds();
        const refreshExpiresIn = this.getRefreshExpiresInSeconds();
        const refreshToken = generateMfaRefreshToken();
        const isPrivileged =
            user.role === UserRole.ADMIN || user.role === UserRole.STAFF;

        const accessToken = await this.jwtService.signAsync(
            {
                sub: user.id,
                role: user.role,
                scope: 'authenticated',
                mfa_verified: true,
                amr,
                sid: sessionId,
            },
            { expiresIn },
        );

        let elevation: AdminElevationStatus | undefined;

        if (this.dataSource && this.dataSource.isInitialized !== false) {
            const tokenHash = hashAuthToken(refreshToken);
            const ipAddress = normalizeInetAddress(meta?.ipAddress);
            const userAgent = formatMfaUserAgent(meta?.userAgent, amr);
            const initialSessionState: AdminSessionState = isPrivileged
                ? 'ADMIN_VERIFIED'
                : 'ADMIN_READ_ONLY';

            await this.dataSource.query(
                `INSERT INTO refresh_tokens
                    (user_id, session_id, admin_session_state, token_hash, expires_at, ip_address, user_agent)
                 VALUES
                    ($1::uuid, $2::uuid, $3, $4, now() + ($5::int * interval '1 second'), $6::inet, $7)`,
                [
                    user.id,
                    sessionId,
                    initialSessionState,
                    tokenHash,
                    refreshExpiresIn,
                    ipAddress,
                    userAgent,
                ],
            );

            await this.dataSource.query(
                `UPDATE users SET last_login_at = now() WHERE id = $1::uuid`,
                [user.id],
            );

            if (this.adminStepUpService && isPrivileged) {
                const method: ElevationMethod = amr.includes('webauthn')
                    ? 'webauthn'
                    : 'recovery_code';
                elevation = await this.adminStepUpService.grantElevation({
                    userId: user.id,
                    sessionId,
                    method,
                    credentialId: meta?.credentialId ?? null,
                    ipAddress: meta?.ipAddress,
                    userAgent: meta?.userAgent,
                    ttlSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                });

                await this.adminStepUpService.logSecurityEvent({
                    actorId: user.id,
                    action: 'ADMIN_AUTH_SUCCESS',
                    entityType: 'user_session',
                    entityId: sessionId,
                    newValues: { method, amr },
                    ipAddress: meta?.ipAddress,
                });
            }
        }

        return {
            accessToken,
            refreshToken,
            expiresIn,
            refreshExpiresIn,
            tokenType: 'Bearer',
            ...(isPrivileged
                ? { adminSessionState: 'ADMIN_VERIFIED' as AdminSessionState }
                : {}),
            ...(elevation ? { elevation } : {}),
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
        };
    }
}
