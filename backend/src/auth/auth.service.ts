import {
    ConflictException,
    BadRequestException,
    HttpException,
    HttpStatus,
    Inject,
    Injectable,
    Optional,
    UnauthorizedException,
    forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';

import { UsersService } from '../users/users.service.js';
import {
    AccountStatus,
    User,
    UserRole,
} from '../users/entities/user.entity.js';
import { InboxService } from '../notifications/inbox.service.js';
import { EmailOutboxService } from '../notifications/email-outbox.service.js';

import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import {
    LogoutDto,
    RefreshTokenDto,
} from './dto/refresh-token.dto.js';
import {
    ConfirmPasswordResetDto,
    RequestPasswordResetDto,
} from './dto/password-reset.dto.js';
import {
    ConfirmEmailVerificationDto,
    RequestEmailVerificationDto,
} from './dto/email-verification.dto.js';
import {
    AdminStepUpService,
    type AdminSessionState,
    extractQueryRows,
} from './mfa/admin-step-up.service.js';

import {
    confirmEmailCodeQuery,
    confirmEmailVerificationQuery,
    confirmPasswordResetQuery,
    extractMfaAmr,
    formatMfaUserAgent,
    generateMfaRefreshToken,
    generateOpaqueToken,
    getEmailVerificationExpiresInSeconds,
    hashAuthToken,
    issueOneTimeTokenQuery,
    normalizeInetAddress,
    readPositiveEnvNumber,
    requestEmailVerificationQuery,
    requestPasswordResetQuery,
    type AuthRequestMetadata,
    type OptionalAuthContext,
} from './auth-verification.queries.js';
import { CodeAttempts, isEmailCode } from './email-code.js';

export {
    extractMfaAmr,
    formatMfaUserAgent,
    generateMfaRefreshToken,
    generateOpaqueToken,
    hashAuthToken,
    normalizeInetAddress,
    type AuthRequestMetadata,
    type OptionalAuthContext,
};

@Injectable()
export class AuthService {
    private readonly codeAttempts = new CodeAttempts();

    constructor(
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,

        // Rappel de permis : un avis est créé à chaque connexion
        // d'un client n'ayant pas encore enregistré son permis.
        @Inject(forwardRef(() => InboxService))
        private readonly inboxService: InboxService,

        @Optional()
        private readonly dataSource?: DataSource,

        @Optional()
        @Inject(forwardRef(() => EmailOutboxService))
        private readonly emailOutbox?: EmailOutboxService,

        @Optional()
        private readonly configService?: ConfigService,

        @Optional()
        private readonly adminStepUpService?: AdminStepUpService,
    ) { }

    // ==========================================
    // 1. CUSTOMER REGISTRATION (+ EMAIL VERIFICATION TOKEN)
    // ==========================================

    async register(dto: RegisterDto) {
        const normalizedEmail = dto.email
            .trim()
            .toLowerCase();
        const passwordHash = await argon2.hash(
            dto.password,
        );

        let user;
        try {
            user = await this.usersService.createCustomer({
                firstName: dto.firstName,
                lastName: dto.lastName,
                email: normalizedEmail,
                passwordHash,
                phone: dto.phone,
            });
        } catch (error) {
            if (error instanceof ConflictException) {
                // Safe duplicate-email mitigation: do not leak 409 or existing account metadata.
                // If the existing account is active and unverified, silently send a verification link.
                if (this.dataSource) {
                    try {
                        const existingUser =
                            await this.usersService.findByEmail?.(
                                normalizedEmail,
                            );
                        if (
                            existingUser &&
                            existingUser.status === AccountStatus.ACTIVE &&
                            !existingUser.emailVerifiedAt
                        ) {
                            const issued = await issueOneTimeTokenQuery(
                                this.dataSource,
                                existingUser.id,
                                'email_verification',
                                getEmailVerificationExpiresInSeconds(
                                    this.configService,
                                ),
                            );
                            await this.emailOutbox?.safelyNotifyEmailVerification({
                                customerId: existingUser.id,
                                recipientEmail: existingUser.email,
                                customerName: `${existingUser.firstName} ${existingUser.lastName}`,
                                token: issued.rawToken,
                                tokenId: issued.tokenId,
                                expiresAt: issued.expiresAt,
                            });
                        } else {
                            hashAuthToken(generateOpaqueToken());
                        }
                    } catch {
                        // Non-blocking
                    }
                } else {
                    hashAuthToken(generateOpaqueToken());
                }

                return {
                    id: randomUUID(),
                    firstName: dto.firstName.trim(),
                    lastName: dto.lastName.trim(),
                    email: normalizedEmail,
                    role: UserRole.CUSTOMER,
                    status: AccountStatus.ACTIVE,
                    createdAt: new Date(),
                };
            }

            throw error;
        }

        if (this.dataSource) {
            try {
                const issued = await issueOneTimeTokenQuery(
                    this.dataSource,
                    user.id,
                    'email_verification',
                    getEmailVerificationExpiresInSeconds(this.configService),
                );
                await this.emailOutbox?.safelyNotifyEmailVerification({
                    customerId: user.id,
                    recipientEmail: user.email,
                    customerName: `${user.firstName} ${user.lastName}`,
                    token: issued.rawToken,
                    tokenId: issued.tokenId,
                    expiresAt: issued.expiresAt,
                });
            } catch {
                // Non-blocking: registration succeeds even if verification token queueing fails
            }
        }

        return {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
            status: user.status,
            createdAt: user.createdAt,
        };
    }

    /** Sends a fresh verification link. A mail problem never blocks the sign-in. */
    async sendVerificationEmail(
        user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>,
    ): Promise<void> {
        if (!this.dataSource) return;
        try {
            const issued = await issueOneTimeTokenQuery(
                this.dataSource,
                user.id,
                'email_verification',
                getEmailVerificationExpiresInSeconds(this.configService),
            );
            await this.emailOutbox?.safelyNotifyEmailVerification({
                customerId: user.id,
                recipientEmail: user.email,
                customerName: `${user.firstName} ${user.lastName}`,
                token: issued.rawToken,
                tokenId: issued.tokenId,
                expiresAt: issued.expiresAt,
            });
        } catch {
            // The customer can ask for another link from the account pages.
        }
    }

    // ==========================================
    // 2. USER LOGIN (SHORT-LIVED JWT + REFRESH TOKEN)
    // ==========================================

    async login(
        dto: LoginDto,
        meta?: AuthRequestMetadata,
    ) {
        const user =
            await this.usersService.findByEmailForAuth(
                dto.email,
            );

        // Check that the account exists and has a password
        if (!user || !user.passwordHash) {
            throw new UnauthorizedException(
                'Invalid email or password',
            );
        }

        // Verify the password using Argon2
        const passwordIsValid = await argon2.verify(
            user.passwordHash,
            dto.password,
        );

        const isPrivileged = user.role === UserRole.ADMIN || user.role === UserRole.STAFF;

        if (!passwordIsValid) {
            if (isPrivileged && this.adminStepUpService) {
                await this.adminStepUpService.logSecurityEvent({
                    actorId: user.id,
                    action: 'ADMIN_AUTH_FAILED',
                    entityType: 'user_session',
                    entityId: user.id,
                    newValues: { reason: 'invalid_password' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Invalid email or password',
            );
        }

        // Only active accounts can log in
        if (user.status !== AccountStatus.ACTIVE) {
            if (isPrivileged && this.adminStepUpService) {
                await this.adminStepUpService.logSecurityEvent({
                    actorId: user.id,
                    action: 'ADMIN_AUTH_FAILED',
                    entityType: 'user_session',
                    entityId: user.id,
                    newValues: { reason: 'account_inactive' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Invalid email or password',
            );
        }

        const isMfaEnforcedGlobal = process.env.ENABLE_MANDATORY_ADMIN_MFA === 'true';

        // Unconditional conditional-factor MFA checkpoint for administrators/staff ONLY
        // after primary password validation succeeds. Ordinary customers bypass this cleanly.
        if (isPrivileged) {
            const capabilities = this.adminStepUpService
                ? await this.adminStepUpService.getAccountMfaCapabilities(user.id)
                : {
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

            const adminState: AdminSessionState = capabilities.setupRequired
                ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                : 'ADMIN_READ_ONLY';

            const preAuthToken = await this.jwtService.signAsync(
                {
                    sub: user.id,
                    role: user.role,
                    scope: 'mfa_pending',
                    pre_auth: true,
                    mfa_verified: false,
                    amr: ['pwd'],
                },
                { expiresIn: 300 }, // 5 minutes strict TTL
            );

            return {
                mfaRequired: true,
                preAuthToken,
                canSkip: !isMfaEnforcedGlobal,
                adminState,
                availableMethods: capabilities.availableMethods,
                hasPasskey: capabilities.hasPasskey,
                passkeyCount: capabilities.passkeyCount,
                hasRecoveryCodes: capabilities.hasRecoveryCodes,
                unusedRecoveryCodesCount: capabilities.remainingRecoveryCodes,
                setupRequired: capabilities.setupRequired,
                expiresIn: 300,
                tokenType: 'Bearer',
                user: {
                    id: user.id,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role,
                },
            };
        }

        return this.openCustomerSession(user, ['pwd'], meta);
    }

    /** Opens a customer session once the identity is proven (password or Google). */
    async openCustomerSession(
        user: User,
        amr: string[],
        meta?: AuthRequestMetadata,
    ) {
        const sessionId = randomUUID();

        // Generate the short-lived JWT access token with assurance claims
        const accessToken =
            await this.jwtService.signAsync({
                sub: user.id,
                role: user.role,
                scope: 'authenticated',
                mfa_verified: false,
                amr,
                ...(this.dataSource ? { sid: sessionId } : {}),
            });

        const expiresIn = this.getAccessExpiresInSeconds();
        const refreshExpiresIn = this.getRefreshExpiresInSeconds();
        const refreshToken = generateOpaqueToken();

        if (this.dataSource) {
            const tokenHash = hashAuthToken(refreshToken);
            const ipAddress = normalizeInetAddress(meta?.ipAddress);
            const userAgent = formatMfaUserAgent(meta?.userAgent, null);

            await this.dataSource.query(
                `INSERT INTO refresh_tokens
                    (user_id, session_id, token_hash, expires_at, ip_address, user_agent)
                 VALUES
                    ($1::uuid, $2::uuid, $3, now() + ($4::int * interval '1 second'), $5::inet, $6)`,
                [
                    user.id,
                    sessionId,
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
        }

        // Un client sans permis enregistré reçoit un avis
        // « Driving licence required » à chaque connexion.
        // L'échec de la notification ne doit jamais bloquer
        // la connexion.
        if (user.role === UserRole.CUSTOMER) {
            await this.inboxService.safelyLicenseRequired(user.id);
        }

        return {
            accessToken,
            refreshToken,
            tokenType: 'Bearer',
            expiresIn,
            refreshExpiresIn,

            user: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                role: user.role,
            },
        };
    }

    // ==========================================
    // 3. REFRESH-TOKEN ROTATION (+ REUSE DETECTION)
    // ==========================================

    async refreshTokens(
        dto: RefreshTokenDto,
        meta?: AuthRequestMetadata,
    ) {
        if (!this.dataSource) {
            throw new UnauthorizedException(
                'Refresh token storage unavailable',
            );
        }

        const incomingHash = hashAuthToken(dto.refreshToken);
        const expiresIn = this.getAccessExpiresInSeconds();
        const refreshExpiresIn = this.getRefreshExpiresInSeconds();
        const ipAddress = normalizeInetAddress(meta?.ipAddress);
        const userAgent =
            typeof meta?.userAgent === 'string' &&
            meta.userAgent.trim().length > 0
                ? meta.userAgent.trim().slice(0, 500)
                : null;

        const outcome = await this.dataSource.transaction(
            async (manager) => {
                const rows: {
                    tokenId: string;
                    userId: string;
                    sessionId?: string | null;
                    adminSessionState?: string | null;
                    expiresAt: Date;
                    revokedAt: Date | null;
                    userAgent: string | null;
                    firstName: string;
                    lastName: string;
                    email: string;
                    role: UserRole;
                    status: AccountStatus;
                }[] = await manager.query(
                    `SELECT rt.id AS "tokenId",
                            rt.user_id AS "userId",
                            rt.session_id AS "sessionId",
                            rt.admin_session_state AS "adminSessionState",
                            rt.expires_at AS "expiresAt",
                            rt.revoked_at AS "revokedAt",
                            rt.user_agent AS "userAgent",
                            u.first_name AS "firstName",
                            u.last_name AS "lastName",
                            u.email,
                            u.role,
                            u.status
                     FROM refresh_tokens rt
                     JOIN users u ON u.id = rt.user_id
                     WHERE rt.token_hash = $1
                     FOR UPDATE OF rt`,
                    [incomingHash],
                );

                const record = rows[0];
                if (!record) {
                    return { valid: false as const };
                }

                // Reuse detection: if an already-revoked refresh token is presented again,
                // revoke ALL active refresh tokens & elevations for that user to mitigate token theft.
                if (record.revokedAt !== null) {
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
                                 revoked_reason = 'refresh_token_reuse'
                             WHERE user_id = $1::uuid
                               AND revoked_at IS NULL`,
                            [record.userId],
                        );
                    } catch {
                        // Safe if isolated mock omits admin_mfa_elevations
                    }
                    return { valid: false as const, reused: true as const };
                }

                if (
                    new Date(record.expiresAt) <= new Date() ||
                    record.status !== AccountStatus.ACTIVE
                ) {
                    await manager.query(
                        `UPDATE refresh_tokens
                         SET revoked_at = COALESCE(revoked_at, now())
                         WHERE id = $1::uuid`,
                        [record.tokenId],
                    );
                    return { valid: false as const };
                }

                // Rotate: revoke current token and issue a fresh token in the same transaction
                await manager.query(
                    `UPDATE refresh_tokens
                     SET revoked_at = now()
                     WHERE id = $1::uuid`,
                    [record.tokenId],
                );

                // Determine whether the session being refreshed was MFA-verified
                const mfaAmr = extractMfaAmr(record.userAgent, dto.refreshToken);
                const isMfaVerified = mfaAmr !== null && mfaAmr.length > 0;

                const newRefreshToken = isMfaVerified
                    ? generateMfaRefreshToken()
                    : generateOpaqueToken();
                const newTokenHash = hashAuthToken(newRefreshToken);

                const nextUserAgent = isMfaVerified
                    ? formatMfaUserAgent(userAgent || record.userAgent, mfaAmr)
                    : formatMfaUserAgent(userAgent, null);

                const preservedSessionId = record.sessionId ?? undefined;
                const preservedAdminState =
                    record.adminSessionState ??
                    (isMfaVerified ? 'ADMIN_VERIFIED' : 'ADMIN_READ_ONLY');

                if (preservedSessionId) {
                    await manager.query(
                        `INSERT INTO refresh_tokens
                            (user_id, session_id, admin_session_state, token_hash, expires_at, ip_address, user_agent)
                         VALUES
                            ($1::uuid, $2::uuid, $3, $4, now() + ($5::int * interval '1 second'), $6::inet, $7)`,
                        [
                            record.userId,
                            preservedSessionId,
                            preservedAdminState,
                            newTokenHash,
                            refreshExpiresIn,
                            ipAddress,
                            nextUserAgent,
                        ],
                    );
                } else {
                    await manager.query(
                        `INSERT INTO refresh_tokens
                            (user_id, token_hash, expires_at, ip_address, user_agent)
                         VALUES
                            ($1::uuid, $2, now() + ($3::int * interval '1 second'), $4::inet, $5)`,
                        [
                            record.userId,
                            newTokenHash,
                            refreshExpiresIn,
                            ipAddress,
                            nextUserAgent,
                        ],
                    );
                }

                return {
                    valid: true as const,
                    newRefreshToken,
                    sessionId: preservedSessionId,
                    isMfaVerified,
                    mfaAmr: mfaAmr ?? [],
                    user: {
                        id: record.userId,
                        firstName: record.firstName,
                        lastName: record.lastName,
                        email: record.email,
                        role: record.role,
                    },
                };
            },
        );

        if (!outcome.valid) {
            throw new UnauthorizedException(
                'Invalid or expired refresh token',
            );
        }

        const accessToken = await this.jwtService.signAsync({
            sub: outcome.user.id,
            role: outcome.user.role,
            scope: 'authenticated',
            mfa_verified: outcome.isMfaVerified,
            amr: outcome.isMfaVerified
                ? ['refresh', ...outcome.mfaAmr]
                : ['refresh'],
            ...(outcome.sessionId ? { sid: outcome.sessionId } : {}),
        });

        return {
            accessToken,
            refreshToken: outcome.newRefreshToken,
            tokenType: 'Bearer',
            expiresIn,
            refreshExpiresIn,
            user: outcome.user,
        };
    }

    // ==========================================
    // 4. LOGOUT / REFRESH TOKEN REVOCATION
    // ==========================================

    async logout(dto?: LogoutDto, authorizationHeader?: string) {
        if (this.dataSource) {
            if (dto?.refreshToken) {
                const tokenHash = hashAuthToken(dto.refreshToken);
                const rawRevoked = await this.dataSource.query(
                    `UPDATE refresh_tokens
                     SET revoked_at = now()
                     WHERE token_hash = $1
                       AND revoked_at IS NULL
                     RETURNING user_id AS "userId", session_id AS "sessionId"`,
                    [tokenHash],
                );
                const revokedRows = extractQueryRows<{
                    userId?: string;
                    sessionId?: string | null;
                }>(rawRevoked);

                if (this.adminStepUpService) {
                    for (const row of revokedRows) {
                        if (row.userId) {
                            await this.adminStepUpService.revokeElevations(
                                row.userId,
                                {
                                    sessionId: row.sessionId ?? undefined,
                                    reason: 'logout',
                                },
                            );
                        }
                    }
                }
            }

            if (authorizationHeader?.startsWith('Bearer ')) {
                const rawJwt = authorizationHeader.slice(7).trim();
                if (rawJwt) {
                    try {
                        const payload = (await this.jwtService.verifyAsync(rawJwt)) as {
                            sub?: string;
                            sid?: string;
                        };
                        if (payload?.sub) {
                            if (payload.sid) {
                                await this.dataSource.query(
                                    `UPDATE refresh_tokens
                                     SET revoked_at = now()
                                     WHERE user_id = $1::uuid
                                       AND session_id = $2::uuid
                                       AND revoked_at IS NULL`,
                                    [payload.sub, payload.sid],
                                );
                                await this.adminStepUpService?.revokeElevations(
                                    payload.sub,
                                    {
                                        sessionId: payload.sid,
                                        reason: 'logout',
                                    },
                                );
                            } else {
                                await this.adminStepUpService?.revokeElevations(
                                    payload.sub,
                                    { reason: 'logout' },
                                );
                            }
                        }
                    } catch {
                        // Ignore invalid/expired Bearer token during logout
                    }
                }
            }
        }
        return {
            message: 'Logged out successfully.',
        };
    }

    // ==========================================
    // 5. EMAIL VERIFICATION (REQUEST & CONFIRM)
    // ==========================================

    async requestEmailVerification(
        dto: RequestEmailVerificationDto,
        authContext?: OptionalAuthContext,
    ): Promise<{ message: string; alreadyVerified?: boolean }> {
        return requestEmailVerificationQuery(
            {
                dataSource: this.dataSource,
                usersService: this.usersService,
                jwtService: this.jwtService,
                emailOutbox: this.emailOutbox,
                configService: this.configService,
            },
            dto,
            authContext,
        );
    }

    async confirmEmailVerification(
        dto: ConfirmEmailVerificationDto,
        authContext?: OptionalAuthContext,
    ) {
        const { userId, ...result } = {
            userId: undefined as string | undefined,
            ...(await confirmEmailVerificationQuery(
                {
                    dataSource: this.dataSource,
                    usersService: this.usersService,
                    jwtService: this.jwtService,
                },
                dto,
                authContext,
            )),
        };
        const licenceToken = userId ? await this.issueLicenceToken(userId) : null;
        return licenceToken ? { ...result, licenceToken } : result;
    }

    /**
     * Lets the owner of the verified address add a first driving licence without
     * signing in. It has its own signing key, so it can never open a session.
     */
    /** Confirms the email with the 6 digits typed in an open, signed-in page. */
    async confirmEmailCode(userId: string, code: string) {
        const secret = this.configService?.get<string>('JWT_SECRET');
        if (!this.dataSource || !secret) {
            throw new BadRequestException('Email verification service unavailable');
        }
        if (this.codeAttempts.blocked(userId)) {
            throw new HttpException(
                'Too many wrong codes. Please use the button in the email, or try again in an hour.',
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }
        this.codeAttempts.add(userId);
        const verified = await confirmEmailCodeQuery(this.dataSource, userId, (tokenHash) =>
            isEmailCode(code, tokenHash, secret),
        );
        if (!verified) {
            throw new BadRequestException(
                'This code is wrong or has expired. Use the newest email, or ask for a new one.',
            );
        }
        this.codeAttempts.clear(userId);
        return { verified: true };
    }

    private async issueLicenceToken(userId: string): Promise<string | null> {
        const secret = this.licenceTokenSecret();
        if (!secret) return null;
        try {
            const user = await this.usersService.findById(userId);
            if (user?.role !== UserRole.CUSTOMER) return null;
            const profiles: unknown[] = await this.dataSource!.query(
                `SELECT 1 FROM customer_profiles WHERE user_id = $1::uuid`,
                [userId],
            );
            if (profiles.length > 0) return null;
            return await this.jwtService.signAsync({ sub: userId }, { secret, expiresIn: 1800 });
        } catch {
            return null; // The customer can still sign in and add the licence there.
        }
    }

    /** Customer allowed by the e-mail link, or 401. */
    async customerFromLicenceToken(token: string): Promise<string> {
        const secret = this.licenceTokenSecret();
        const payload = secret
            ? await this.jwtService.verifyAsync<{ sub?: string }>(token, { secret }).catch(() => null)
            : null;
        const user = payload?.sub ? await this.usersService.findById(payload.sub) : null;
        if (
            !user ||
            user.role !== UserRole.CUSTOMER ||
            user.status !== AccountStatus.ACTIVE ||
            !user.emailVerifiedAt
        ) {
            throw new UnauthorizedException('This link has expired. Please sign in to add your driving licence.');
        }
        return user.id;
    }

    private licenceTokenSecret(): string | null {
        const secret = this.configService?.get<string>('JWT_SECRET');
        return secret ? `${secret}:driving-licence` : null;
    }

    // ==========================================
    // 6. PASSWORD RESET (REQUEST & CONFIRM)
    // ==========================================

    async requestPasswordReset(dto: RequestPasswordResetDto) {
        return requestPasswordResetQuery(
            {
                dataSource: this.dataSource,
                usersService: this.usersService,
                emailOutbox: this.emailOutbox,
                configService: this.configService,
            },
            dto,
        );
    }

    async confirmPasswordReset(dto: ConfirmPasswordResetDto) {
        return confirmPasswordResetQuery(this.dataSource, dto);
    }

    // ==========================================
    // INTERNAL TOKEN & CONFIG HELPERS
    // ==========================================

    private getAccessExpiresInSeconds(): number {
        return readPositiveEnvNumber(
            this.configService,
            'JWT_ACCESS_EXPIRES_IN_SECONDS',
            900,
        );
    }

    private getRefreshExpiresInSeconds(): number {
        return readPositiveEnvNumber(
            this.configService,
            'JWT_REFRESH_EXPIRES_IN_SECONDS',
            30 * 24 * 60 * 60,
        );
    }
}
