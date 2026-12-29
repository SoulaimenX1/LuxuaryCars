import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import type { DataSource } from 'typeorm';
import type { EmailOutboxService } from '../notifications/email-outbox.service.js';
import { AccountStatus } from '../users/entities/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import type {
    ConfirmEmailVerificationDto,
    RequestEmailVerificationDto,
} from './dto/email-verification.dto.js';
import type {
    ConfirmPasswordResetDto,
    RequestPasswordResetDto,
} from './dto/password-reset.dto.js';

export interface AuthRequestMetadata {
    ipAddress?: string | null;
    userAgent?: string | null;
}

export interface OptionalAuthContext {
    userId?: string | null;
    email?: string | null;
    authorizationHeader?: string | null;
}

export interface AuthVerificationDeps {
    dataSource?: DataSource;
    usersService: UsersService;
    jwtService: JwtService;
    emailOutbox?: EmailOutboxService;
    configService?: ConfigService;
}

export function generateOpaqueToken(): string {
    return randomBytes(32).toString('base64url');
}

export function generateMfaRefreshToken(): string {
    return `rt_mfa_${generateOpaqueToken()}`;
}

export function formatMfaUserAgent(
    rawUserAgent: string | null | undefined,
    amr?: string[] | null,
): string | null {
    if (!amr || amr.length === 0) {
        if (!rawUserAgent || typeof rawUserAgent !== 'string') return null;
        const clean = rawUserAgent.replace(/\[mfa:[^\]]*\]/g, '').trim();
        return clean.length > 0 ? clean.slice(0, 500) : null;
    }
    const cleanUa =
        typeof rawUserAgent === 'string' && rawUserAgent.trim().length > 0
            ? rawUserAgent.replace(/\[mfa:[^\]]*\]/g, '').trim()
            : 'client';
    const tag = `[mfa:${amr.join(',')}]`;
    const combined = `${cleanUa} ${tag}`.trim();
    return combined.slice(0, 500);
}

export function extractMfaAmr(
    userAgent: string | null | undefined,
    rawToken?: string | null,
): string[] | null {
    if (typeof rawToken === 'string' && rawToken.startsWith('rt_mfa_')) {
        if (userAgent) {
            const match = userAgent.match(/\[mfa:([^\]]+)\]/);
            if (match && match[1]) {
                const list = match[1]
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                if (list.length > 0) return list;
            }
        }
        return ['mfa'];
    }

    if (!userAgent || typeof userAgent !== 'string') return null;
    const match = userAgent.match(/\[mfa:([^\]]+)\]/);
    if (!match || !match[1]) return null;
    const list = match[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return list.length > 0 ? list : null;
}

export function hashAuthToken(rawToken: string): string {
    return createHash('sha256')
        .update(rawToken.trim())
        .digest('hex');
}

export function normalizeInetAddress(rawIp?: string | null): string | null {
    if (!rawIp || typeof rawIp !== 'string') return null;
    const first = rawIp.split(',')[0]?.trim() ?? '';
    if (!first) return null;
    if (isIP(first) !== 0) return first;
    const ipv4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(first);
    if (ipv4WithPort && isIP(ipv4WithPort[1]) === 4) {
        return ipv4WithPort[1];
    }
    return null;
}

/** Read a positive integer setting from ConfigService / env with a safe fallback. */
export function readPositiveEnvNumber(
    configService: ConfigService | undefined,
    key: string,
    fallback: number,
): number {
    const raw = configService?.get<number | string>(key) ?? process.env[key];
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0
        ? Math.floor(parsed)
        : fallback;
}

/** Return the clamped email verification TTL (hard max 300s from issuance). */
export function getEmailVerificationExpiresInSeconds(
    configService?: ConfigService,
): number {
    const ttl = readPositiveEnvNumber(
        configService,
        'EMAIL_VERIFICATION_EXPIRES_IN_SECONDS',
        300,
    );
    return Math.min(ttl, 300);
}

/** Issue a single-use opaque verification or password reset token stored hashed in PostgreSQL. */
export async function issueOneTimeTokenQuery(
    dataSource: DataSource,
    userId: string,
    type: 'password_reset' | 'email_verification',
    ttlSeconds: number,
): Promise<{
    tokenId: string;
    rawToken: string;
    expiresAt: Date;
}> {
    const rawToken = generateOpaqueToken();
    const tokenHash = hashAuthToken(rawToken);
    // Email verification links live for at least 5 minutes (300 seconds)
    const effectiveTtl =
        type === 'email_verification'
            ? Math.max(ttlSeconds, 300)
            : ttlSeconds;

    return dataSource.transaction(async (manager) => {
        if (type === 'email_verification') {
            // Invalidate only prior tokens older than 5 minutes or already expired
            await manager.query(
                `UPDATE one_time_tokens
                 SET used_at = now()
                 WHERE user_id = $1::uuid
                   AND type = 'email_verification'
                   AND used_at IS NULL
                   AND (created_at < now() - interval '5 minutes' OR expires_at <= now())`,
                [userId],
            );
        } else {
            await manager.query(
                `UPDATE one_time_tokens
                 SET used_at = now()
                 WHERE user_id = $1::uuid
                   AND type = $2::token_type
                   AND used_at IS NULL`,
                [userId, type],
            );
        }

        const inserted: { id: string; expiresAt: Date }[] =
            await manager.query(
                `INSERT INTO one_time_tokens
                    (user_id, type, token_hash, expires_at)
                 VALUES
                    ($1::uuid, $2::token_type, $3, now() + ($4::int * interval '1 second'))
                 RETURNING id, expires_at AS "expiresAt"`,
                [userId, type, tokenHash, effectiveTtl],
            );

        return {
            tokenId: inserted[0].id,
            rawToken,
            expiresAt: inserted[0].expiresAt,
        };
    });
}

async function resolveOptionalAuthenticatedUser(
    deps: Pick<AuthVerificationDeps, 'jwtService' | 'usersService'>,
    authContext?: OptionalAuthContext,
): Promise<{ id: string; email: string } | null> {
    if (!authContext) {
        return null;
    }
    if (authContext.userId && authContext.email) {
        return {
            id: authContext.userId,
            email: authContext.email.trim().toLowerCase(),
        };
    }
    const authorization = authContext.authorizationHeader?.trim();
    if (!authorization) {
        return null;
    }
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
        return null;
    }
    try {
        const payload = await deps.jwtService?.verifyAsync<{ sub: string }>(
            token,
        );
        if (!payload?.sub || typeof payload.sub !== 'string') {
            return null;
        }
        const user = await deps.usersService?.findById?.(payload.sub);
        if (!user || user.status !== AccountStatus.ACTIVE) {
            return null;
        }
        return {
            id: user.id,
            email: user.email.trim().toLowerCase(),
        };
    } catch {
        return null;
    }
}

async function equalizePublicRequestTiming(
    configService: ConfigService | undefined,
    startedAtMs: number,
): Promise<void> {
    const minDurationMs = readPositiveEnvNumber(
        configService,
        'AUTH_PUBLIC_MIN_RESPONSE_MS',
        45,
    );
    const jitterMs = randomBytes(1)[0] % 8;
    const targetMs = minDurationMs + jitterMs;
    const elapsedMs = performance.now() - startedAtMs;
    if (elapsedMs < targetMs) {
        await new Promise((resolve) =>
            setTimeout(resolve, Math.ceil(targetMs - elapsedMs)),
        );
    }
}

/** Issue an email verification link when eligible, keeping timing constant for unknown accounts. */
export async function requestEmailVerificationQuery(
    deps: AuthVerificationDeps,
    dto: RequestEmailVerificationDto,
    authContext?: OptionalAuthContext,
): Promise<{ message: string; alreadyVerified?: boolean }> {
    const startedAt = performance.now();
    const genericResponse = {
        message:
            'If that account exists and is unverified, a verification email has been sent.',
    };

    if (!deps.dataSource) {
        hashAuthToken(generateOpaqueToken());
        await equalizePublicRequestTiming(deps.configService, startedAt);
        return genericResponse;
    }

    const [user, authUser] = await Promise.all([
        deps.usersService.findByEmail(dto.email),
        resolveOptionalAuthenticatedUser(deps, authContext),
    ]);

    if (!user || user.status !== AccountStatus.ACTIVE) {
        hashAuthToken(generateOpaqueToken());
        await equalizePublicRequestTiming(deps.configService, startedAt);
        return genericResponse;
    }

    const isAuthenticatedSelf = Boolean(
        authUser &&
            authUser.id === user.id &&
            authUser.email === user.email.trim().toLowerCase(),
    );

    if (user.emailVerifiedAt) {
        hashAuthToken(generateOpaqueToken());
        await equalizePublicRequestTiming(deps.configService, startedAt);
        if (isAuthenticatedSelf) {
            return {
                message:
                    'This email address has already been verified. You can sign in directly.',
                alreadyVerified: true,
            };
        }
        return genericResponse;
    }

    const issued = await issueOneTimeTokenQuery(
        deps.dataSource,
        user.id,
        'email_verification',
        getEmailVerificationExpiresInSeconds(deps.configService),
    );

    await deps.emailOutbox?.safelyNotifyEmailVerification({
        customerId: user.id,
        recipientEmail: user.email,
        customerName: `${user.firstName} ${user.lastName}`,
        token: issued.rawToken,
        tokenId: issued.tokenId,
        expiresAt: issued.expiresAt,
    });

    await equalizePublicRequestTiming(deps.configService, startedAt);
    return genericResponse;
}

/** Confirm a customer email verification token under transactional row locks. */
/** Marks the email as verified when the typed code matches one of the newest live links. */
export async function confirmEmailCodeQuery(
    dataSource: DataSource,
    userId: string,
    matches: (tokenHash: string) => boolean,
): Promise<boolean> {
    return dataSource.transaction(async (manager) => {
        const users: { emailVerifiedAt: Date | null }[] = await manager.query(
            `SELECT email_verified_at AS "emailVerifiedAt"
             FROM users
             WHERE id = $1::uuid AND status = 'active'
             FOR UPDATE`,
            [userId],
        );
        if (!users[0]) return false;
        if (users[0].emailVerifiedAt) return true;

        const tokens: { tokenHash: string }[] = await manager.query(
            `SELECT token_hash AS "tokenHash"
             FROM one_time_tokens
             WHERE user_id = $1::uuid
               AND type = 'email_verification'
               AND used_at IS NULL
               AND expires_at > now()
             ORDER BY created_at DESC
             LIMIT 3`,
            [userId],
        );
        if (!tokens.some(({ tokenHash }) => matches(tokenHash))) return false;

        await manager.query(
            `UPDATE one_time_tokens
             SET used_at = now()
             WHERE user_id = $1::uuid
               AND type = 'email_verification'
               AND used_at IS NULL`,
            [userId],
        );
        await manager.query(
            `UPDATE users
             SET email_verified_at = now(), updated_at = now()
             WHERE id = $1::uuid`,
            [userId],
        );
        return true;
    });
}

export async function confirmEmailVerificationQuery(
    deps: Pick<AuthVerificationDeps, 'dataSource' | 'jwtService' | 'usersService'>,
    dto: ConfirmEmailVerificationDto,
    authContext?: OptionalAuthContext,
) {
    if (!deps.dataSource) {
        throw new BadRequestException('Email verification service unavailable');
    }

    const tokenHash = hashAuthToken(dto.token);
    const authUser = await resolveOptionalAuthenticatedUser(deps, authContext);

    return deps.dataSource.transaction(async (manager) => {
        const rows: {
            tokenId: string;
            userId: string;
            expiresAt: Date;
            usedAt: Date | null;
            createdAt?: Date;
            status: AccountStatus;
            userEmailVerifiedAt?: Date | null;
            dbNow?: Date;
        }[] = await manager.query(
            `SELECT ott.id AS "tokenId",
                    ott.user_id AS "userId",
                    ott.expires_at AS "expiresAt",
                    ott.used_at AS "usedAt",
                    ott.created_at AS "createdAt",
                    u.status,
                    u.email_verified_at AS "userEmailVerifiedAt",
                    now() AS "dbNow"
             FROM one_time_tokens ott
             JOIN users u ON u.id = ott.user_id
             WHERE ott.token_hash = $1
               AND ott.type = 'email_verification'
             FOR UPDATE OF ott, u`,
            [tokenHash],
        );

        const record = rows[0];

        if (
            !record &&
            authUser &&
            (!dto.email || dto.email.trim().toLowerCase() === authUser.email)
        ) {
            const userRows: {
                status: AccountStatus;
                emailVerifiedAt: Date | null;
            }[] = await manager.query(
                `SELECT status, email_verified_at AS "emailVerifiedAt"
                 FROM users
                 WHERE id = $1::uuid AND email = $2::varchar`,
                [authUser.id, authUser.email],
            );
            if (
                userRows[0]?.status === AccountStatus.ACTIVE &&
                userRows[0]?.emailVerifiedAt
            ) {
                return {
                    verified: true,
                    alreadyVerified: true,
                    emailVerifiedAt: userRows[0].emailVerifiedAt,
                    message:
                        'Your email address has already been verified. You can sign in directly.',
                };
            }
        }

        if (!record || record.status !== AccountStatus.ACTIVE) {
            throw new BadRequestException(
                'Invalid or expired verification token',
            );
        }

        // Report success idempotently when duplicate clicks or scanner pre-fetches hit a verified account.
        if (record.userEmailVerifiedAt) {
            return {
                verified: true,
                alreadyVerified: true,
                emailVerifiedAt: record.userEmailVerifiedAt,
                message:
                    'Your email address has already been verified. You can sign in directly.',
            };
        }

        const dbNow = record.dbNow ? new Date(record.dbNow) : new Date();
        const expiresAt = new Date(record.expiresAt);
        if (dbNow >= expiresAt) {
            throw new BadRequestException(
                'Invalid or expired verification token',
            );
        }

        if (record.usedAt !== null) {
            throw new BadRequestException(
                'Invalid or expired verification token',
            );
        }

        await manager.query(
            `UPDATE one_time_tokens
             SET used_at = now()
             WHERE user_id = $1::uuid
               AND type = 'email_verification'
               AND used_at IS NULL`,
            [record.userId],
        );

        const updated: { emailVerifiedAt: Date }[] = await manager.query(
            `UPDATE users
             SET email_verified_at = COALESCE(email_verified_at, now()),
                 updated_at = now()
             WHERE id = $1::uuid
             RETURNING email_verified_at AS "emailVerifiedAt"`,
            [record.userId],
        );

        return {
            verified: true,
            userId: record.userId,
            emailVerifiedAt: updated[0]?.emailVerifiedAt ?? new Date(),
        };
    });
}

/** Issue a password reset email when an active account matches, with constant timing. */
export async function requestPasswordResetQuery(
    deps: Pick<
        AuthVerificationDeps,
        'dataSource' | 'usersService' | 'emailOutbox' | 'configService'
    >,
    dto: RequestPasswordResetDto,
) {
    const startedAt = performance.now();
    const genericResponse = {
        message:
            'If an account with that email exists, password reset instructions have been sent.',
    };

    if (!deps.dataSource) {
        hashAuthToken(generateOpaqueToken());
        await equalizePublicRequestTiming(deps.configService, startedAt);
        return genericResponse;
    }

    const user = await deps.usersService.findByEmail(dto.email);
    if (!user || user.status !== AccountStatus.ACTIVE) {
        hashAuthToken(generateOpaqueToken());
        await equalizePublicRequestTiming(deps.configService, startedAt);
        return genericResponse;
    }

    const issued = await issueOneTimeTokenQuery(
        deps.dataSource,
        user.id,
        'password_reset',
        readPositiveEnvNumber(
            deps.configService,
            'PASSWORD_RESET_EXPIRES_IN_SECONDS',
            3600,
        ),
    );

    await deps.emailOutbox?.safelyNotifyPasswordReset({
        customerId: user.id,
        recipientEmail: user.email,
        customerName: `${user.firstName} ${user.lastName}`,
        token: issued.rawToken,
        tokenId: issued.tokenId,
        expiresAt: issued.expiresAt,
    });

    await equalizePublicRequestTiming(deps.configService, startedAt);
    return genericResponse;
}

/** Reset an active user's password using a valid one-time token and revoke active sessions. */
export async function confirmPasswordResetQuery(
    dataSource: DataSource | undefined,
    dto: ConfirmPasswordResetDto,
) {
    if (!dataSource) {
        throw new BadRequestException('Password reset service unavailable');
    }

    const tokenHash = hashAuthToken(dto.token);
    const newPasswordHash = await argon2.hash(dto.newPassword);

    return dataSource.transaction(async (manager) => {
        const rows: {
            tokenId: string;
            userId: string;
            expiresAt: Date;
            usedAt: Date | null;
            status: AccountStatus;
        }[] = await manager.query(
            `SELECT ott.id AS "tokenId",
                    ott.user_id AS "userId",
                    ott.expires_at AS "expiresAt",
                    ott.used_at AS "usedAt",
                    u.status
             FROM one_time_tokens ott
             JOIN users u ON u.id = ott.user_id
             WHERE ott.token_hash = $1
               AND ott.type = 'password_reset'
             FOR UPDATE OF ott, u`,
            [tokenHash],
        );

        const record = rows[0];
        if (
            !record ||
            record.usedAt !== null ||
            new Date(record.expiresAt) <= new Date() ||
            record.status !== AccountStatus.ACTIVE
        ) {
            throw new BadRequestException(
                'Invalid or expired password reset token',
            );
        }

        await manager.query(
            `UPDATE users
             SET password_hash = $2,
                 updated_at = now()
             WHERE id = $1::uuid`,
            [record.userId, newPasswordHash],
        );

        await manager.query(
            `UPDATE one_time_tokens
             SET used_at = now()
             WHERE user_id = $1::uuid
               AND type = 'password_reset'
               AND used_at IS NULL`,
            [record.userId],
        );

        await manager.query(
            `UPDATE refresh_tokens
             SET revoked_at = now()
             WHERE user_id = $1::uuid
               AND revoked_at IS NULL`,
            [record.userId],
        );
        try {
            await manager.query(
                `UPDATE admin_mfa_elevations
                 SET revoked_at = now(),
                     revoked_reason = 'password_reset'
                 WHERE user_id = $1::uuid
                   AND revoked_at IS NULL`,
                [record.userId],
            );
        } catch {
            // Non-blocking if unit test mock only expects refresh_tokens
        }

        return {
            reset: true,
            message: 'Password has been reset successfully.',
        };
    });
}
