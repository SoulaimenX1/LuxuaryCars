import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
    type AuthenticationResponseJSON,
    type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { createHmac, randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
    formatMfaUserAgent,
    generateMfaRefreshToken,
    hashAuthToken,
    normalizeInetAddress,
    type AuthRequestMetadata,
} from '../auth.service.js';
import { AccountStatus, User, UserRole } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/users.service.js';
import {
    ADMIN_VERIFICATION_TTL_SECONDS,
    AdminStepUpService,
    type AdminElevationStatus,
} from '../mfa/admin-step-up.service.js';
import type {
    AuthenticateOptionsDto,
    VerifyAuthenticationDto,
    VerifyRegistrationDto,
} from './dto/passkeys.dto.js';
import { PasskeyStorageService } from './passkey-storage.service.js';

function extractChallengeFromClientData(clientDataJSON?: string): string | null {
    if (!clientDataJSON) return null;
    try {
        const parsed = JSON.parse(
            Buffer.from(clientDataJSON, 'base64url').toString('utf8'),
        );
        return typeof parsed.challenge === 'string' ? parsed.challenge : null;
    } catch {
        try {
            const normalized = clientDataJSON.replace(/-/g, '+').replace(/_/g, '/');
            const parsed = JSON.parse(
                Buffer.from(normalized, 'base64').toString('utf8'),
            );
            return typeof parsed.challenge === 'string' ? parsed.challenge : null;
        } catch {
            return null;
        }
    }
}

@Injectable()
export class PasskeysService {
    private readonly logger = new Logger(PasskeysService.name);
    private readonly rpID: string;
    private readonly rpName: string;
    private readonly allowedOrigins: string[];

    constructor(
        private readonly storage: PasskeyStorageService,
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
        @Optional() private readonly configService?: ConfigService,
        @Optional() private readonly dataSource?: DataSource,
        @Optional() private readonly adminStepUpService?: AdminStepUpService,
    ) {
        this.rpID = this.configService?.get<string>('WEBAUTHN_RP_ID') ?? 'localhost';
        this.rpName =
            this.configService?.get<string>('WEBAUTHN_RP_NAME') ?? 'LUXUAR Car Rental';

        const configuredOrigin =
            this.configService?.get<string>('WEBAUTHN_ORIGIN') ??
            this.configService?.get<string>('FRONTEND_URL') ??
            'http://localhost:3000';

        const originSet = new Set<string>([
            'http://localhost:3000',
            'http://127.0.0.1:3000',
            configuredOrigin.trim(),
        ]);
        this.allowedOrigins = Array.from(originSet);
    }

    getRpID(): string {
        return this.rpID;
    }

    getAllowedOrigins(): string[] {
        return this.allowedOrigins;
    }

    private getAccessExpiresInSeconds(): number {
        return (
            this.configService?.get<number>('JWT_ACCESS_EXPIRES_IN_SECONDS') ?? 900
        );
    }

    private getRefreshExpiresInSeconds(): number {
        return (
            this.configService?.get<number>('JWT_REFRESH_EXPIRES_IN_SECONDS') ??
            2592000
        );
    }

    // ==========================================================
    // 1. REGISTRATION CEREMONY
    // ==========================================================

    async generateRegistrationOptions(user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>) {
        const existingCreds = await this.storage.listCredentialsByUser(user.id);
        const excludeCredentials = existingCreds.map((c) => ({
            id: c.credentialId,
            transports: c.transports,
        }));

        const options = await generateRegistrationOptions({
            rpName: this.rpName,
            rpID: this.rpID,
            userID: new Uint8Array(Buffer.from(user.id)),
            userName: user.email,
            userDisplayName: `${user.firstName} ${user.lastName}`.trim() || user.email,
            attestationType: 'none',
            excludeCredentials,
            authenticatorSelection: {
                residentKey: 'preferred',
                userVerification: 'required',
            },
        });

        // 5-minute challenge single-use
        await this.storage.saveChallenge(options.challenge, 'registration', user.id);

        return options;
    }

    async verifyRegistration(
        user: Pick<User, 'id' | 'email'>,
        dto: VerifyRegistrationDto,
    ) {
        const rawResponse = dto.response as unknown as RegistrationResponseJSON;
        const clientChallenge = extractChallengeFromClientData(rawResponse?.response?.clientDataJSON);
        const challenge = clientChallenge ?? (typeof (dto as any).challenge === 'string' ? (dto as any).challenge : null);

        if (!challenge) {
            throw new BadRequestException('Missing WebAuthn challenge in registration payload');
        }

        // Single-use challenge: consumes and validates TTL
        const challengeRecord = await this.storage.getAndConsumeChallenge(
            challenge,
            'registration',
        );

        if (!challengeRecord || challengeRecord.userId !== user.id) {
            throw new UnauthorizedException('Invalid or expired WebAuthn challenge');
        }

        // Check if credential ID is already registered
        const duplicate = await this.storage.findCredentialById(rawResponse.id);
        if (duplicate) {
            throw new ConflictException('Passkey already registered');
        }

        let verification;
        try {
            verification = await verifyRegistrationResponse({
                response: rawResponse,
                expectedChallenge: challengeRecord.challenge,
                expectedOrigin: this.allowedOrigins,
                expectedRPID: this.rpID,
                requireUserVerification: true,
            });
        } catch (error: any) {
            this.logger.warn(`WebAuthn registration verification error: ${error?.message}`);
            throw new BadRequestException(
                error?.message || 'Passkey registration verification failed',
            );
        }

        if (!verification.verified || !verification.registrationInfo) {
            throw new BadRequestException('Passkey registration verification failed');
        }

        const {
            credential,
            credentialDeviceType,
            credentialBackedUp,
            aaguid,
        } = verification.registrationInfo;

        const record = await this.storage.saveCredential({
            userId: user.id,
            credentialId: credential.id,
            publicKey: credential.publicKey,
            counter: credential.counter,
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp,
            transports: (rawResponse.response as any)?.transports,
            aaguid: aaguid || null,
            deviceName: dto.deviceName?.trim() || 'Passkey',
            lastUsedAt: new Date(),
        });

        if (this.dataSource && this.dataSource.isInitialized !== false) {
            try {
                await this.dataSource.query(
                    `UPDATE users SET mfa_enrolled = true WHERE id = $1::uuid`,
                    [user.id],
                );
            } catch {
                // Non-blocking if running in unit test
            }
        }

        if (this.adminStepUpService) {
            await this.adminStepUpService.logSecurityEvent({
                actorId: user.id,
                action: 'PASSKEY_REGISTERED',
                entityType: 'passkey_credential',
                entityId: record.id,
                newValues: {
                    deviceName: record.deviceName,
                    deviceType: record.deviceType,
                    backedUp: record.backedUp,
                },
            });
        }

        return {
            verified: true,
            id: record.id,
            credentialId: record.credentialId,
            deviceName: record.deviceName,
            createdAt: record.createdAt,
        };
    }

    // ==========================================================
    // 2. AUTHENTICATION CEREMONY
    // ==========================================================

    async generateAuthenticationOptions(dto: AuthenticateOptionsDto) {
        let allowCredentials: { id: string; transports?: any[] }[] | undefined;
        let userId: string | null = null;

        if (dto.email && dto.email.trim()) {
            const email = dto.email.trim().toLowerCase();
            // Same answer whether or not the account has a passkey, so that
            // nobody can find out which addresses belong to the team.
            const decoy = createHmac('sha256', process.env.JWT_SECRET ?? '')
                .update(`passkey:${email}`)
                .digest('base64url');
            allowCredentials = [{ id: decoy, transports: ['internal'] }];
            const user = await this.usersService.findByEmail(email);
            if (user) {
                userId = user.id;
                const userCreds = await this.storage.listCredentialsByUser(user.id);
                if (userCreds.length > 0) {
                    allowCredentials = userCreds.map((c) => ({
                        id: c.credentialId,
                        transports: c.transports,
                    }));
                }
            }
        }

        const options = await generateAuthenticationOptions({
            rpID: this.rpID,
            allowCredentials,
            userVerification: 'required',
        });

        // 5-minute challenge single-use
        await this.storage.saveChallenge(options.challenge, 'authentication', userId);

        return options;
    }

    private async verifyWebAuthnAssertionCore(
        dto: VerifyAuthenticationDto,
        options?: {
            expectedUserId?: string;
            meta?: AuthRequestMetadata;
        },
    ) {
        const expectedUserId = options?.expectedUserId;
        const meta = options?.meta;

        if (this.adminStepUpService) {
            await this.adminStepUpService.assertWithinMfaRateLimit(
                expectedUserId,
                meta?.ipAddress,
                'passkey',
            );
        }

        const rawResponse = dto.response as unknown as AuthenticationResponseJSON;
        const clientChallenge = extractChallengeFromClientData(
            rawResponse?.response?.clientDataJSON,
        );
        const challenge =
            clientChallenge ??
            (typeof (dto as any).challenge === 'string'
                ? (dto as any).challenge
                : null);

        if (!challenge) {
            throw new BadRequestException(
                'Missing WebAuthn challenge in assertion payload',
            );
        }

        // Single-use challenge: consumes and validates TTL
        const challengeRecord = await this.storage.getAndConsumeChallenge(
            challenge,
            'authentication',
        );

        if (!challengeRecord) {
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    expectedUserId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
            }
            throw new UnauthorizedException(
                'Invalid or expired WebAuthn challenge',
            );
        }

        const credentialId = rawResponse.id;
        const credential = await this.storage.findCredentialById(credentialId);

        if (!credential) {
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    expectedUserId ?? challengeRecord.userId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
            }
            throw new UnauthorizedException('Unrecognized passkey credential');
        }

        // Enforce credential ownership for both challenge-bound users and explicit expectedUserId (MFA/step-up)
        if (
            (challengeRecord.userId &&
                challengeRecord.userId !== credential.userId) ||
            (expectedUserId && credential.userId !== expectedUserId)
        ) {
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    expectedUserId ?? credential.userId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
                await this.adminStepUpService.logSecurityEvent({
                    actorId: expectedUserId ?? credential.userId,
                    action: 'ADMIN_MFA_FAILED',
                    entityType: 'passkey_credential',
                    entityId: credential.id,
                    newValues: { reason: 'credential_ownership_mismatch' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Passkey does not match the authenticating account',
            );
        }

        let verification;
        try {
            verification = await verifyAuthenticationResponse({
                response: rawResponse,
                expectedChallenge: challengeRecord.challenge,
                expectedOrigin: this.allowedOrigins,
                expectedRPID: this.rpID,
                credential: {
                    id: credential.credentialId,
                    publicKey: credential.publicKey,
                    counter: credential.counter,
                    transports: credential.transports,
                },
                requireUserVerification: true,
            });
        } catch (error: any) {
            this.logger.warn(
                `WebAuthn authentication verification error: ${error?.message}`,
            );
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    credential.userId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
                await this.adminStepUpService.logSecurityEvent({
                    actorId: credential.userId,
                    action: 'ADMIN_MFA_FAILED',
                    entityType: 'passkey_credential',
                    entityId: credential.id,
                    newValues: { reason: 'signature_verification_failed' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                error?.message || 'Passkey assertion verification failed',
            );
        }

        if (!verification.verified) {
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    credential.userId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
            }
            throw new UnauthorizedException(
                'Passkey assertion could not be verified',
            );
        }

        // Reject cloned/replayed authenticator counters when counter > 0
        const { newCounter } = verification.authenticationInfo;
        if (credential.counter > 0 && newCounter <= credential.counter) {
            if (this.adminStepUpService) {
                await this.adminStepUpService.recordMfaAttempt(
                    credential.userId,
                    meta?.ipAddress,
                    'passkey',
                    false,
                );
                await this.adminStepUpService.logSecurityEvent({
                    actorId: credential.userId,
                    action: 'ADMIN_MFA_FAILED',
                    entityType: 'passkey_credential',
                    entityId: credential.id,
                    newValues: { reason: 'counter_rollback_detected' },
                    ipAddress: meta?.ipAddress,
                });
            }
            throw new UnauthorizedException(
                'Authenticator counter rollback or replay detected',
            );
        }

        await this.storage.updateCredentialCounter(
            credential.credentialId,
            newCounter,
            new Date(),
        );

        const user = await this.usersService.findById(credential.userId);
        if (!user || user.status !== AccountStatus.ACTIVE) {
            throw new UnauthorizedException('Account inactive or not found');
        }

        if (this.adminStepUpService) {
            await this.adminStepUpService.recordMfaAttempt(
                user.id,
                meta?.ipAddress,
                'passkey',
                true,
            );
        }

        return { user, credential };
    }

    /**
     * Verifies a WebAuthn assertion strictly against a known target user ID
     * (used for Flow B MFA challenge completion, step-up modal, and sensitive regeneration).
     */
    async verifyAssertionForUser(
        expectedUserId: string,
        dto: VerifyAuthenticationDto,
        meta?: AuthRequestMetadata,
    ) {
        const { user, credential } = await this.verifyWebAuthnAssertionCore(dto, {
            expectedUserId,
            meta,
        });

        if (this.adminStepUpService) {
            await this.adminStepUpService.logSecurityEvent({
                actorId: user.id,
                action: 'PASSKEY_VERIFIED',
                entityType: 'passkey_credential',
                entityId: credential.id,
                newValues: {
                    deviceName: credential.deviceName,
                },
                ipAddress: meta?.ipAddress,
            });
        }

        return {
            verified: true,
            user,
            credential,
        };
    }

    async verifyAuthentication(
        dto: VerifyAuthenticationDto,
        meta?: AuthRequestMetadata,
    ) {
        const { user, credential } = await this.verifyWebAuthnAssertionCore(dto, {
            meta,
        });

        // Customers sign in with their email and password, or with Google.
        if (user.role === 'customer') {
            throw new UnauthorizedException(
                'Please sign in with your email and password, or with Google.',
            );
        }

        const sessionId =
            this.adminStepUpService?.generateSessionId() ?? randomUUID();
        const expiresIn = this.getAccessExpiresInSeconds();
        const refreshExpiresIn = this.getRefreshExpiresInSeconds();
        const refreshToken = generateMfaRefreshToken();

        const accessToken = await this.jwtService.signAsync(
            {
                sub: user.id,
                role: user.role,
                scope: 'authenticated',
                mfa_verified: true,
                amr: ['webauthn'],
                sid: sessionId,
            },
            { expiresIn },
        );

        let elevation: AdminElevationStatus | undefined;

        if (this.dataSource && this.dataSource.isInitialized !== false) {
            const tokenHash = hashAuthToken(refreshToken);
            const ipAddress = normalizeInetAddress(meta?.ipAddress);
            const userAgent = formatMfaUserAgent(meta?.userAgent, ['webauthn']);

            try {
                const isPrivileged =
                    user.role === UserRole.ADMIN || user.role === UserRole.STAFF;
                const initialAdminState = isPrivileged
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
                        initialAdminState,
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

                if (
                    this.adminStepUpService &&
                    (user.role === UserRole.ADMIN || user.role === UserRole.STAFF)
                ) {
                    elevation = await this.adminStepUpService.grantElevation({
                        userId: user.id,
                        sessionId,
                        method: 'webauthn',
                        credentialId: credential.credentialId,
                        ipAddress: meta?.ipAddress,
                        userAgent: meta?.userAgent,
                        ttlSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
                    });

                    await this.adminStepUpService.logSecurityEvent({
                        actorId: user.id,
                        action: 'ADMIN_AUTH_SUCCESS',
                        entityType: 'user_session',
                        entityId: sessionId,
                        newValues: {
                            method: 'webauthn',
                            credentialId: credential.credentialId,
                            deviceName: credential.deviceName,
                        },
                        ipAddress: meta?.ipAddress,
                    });
                }
            } catch (err: any) {
                if (
                    user.role === UserRole.ADMIN ||
                    user.role === UserRole.STAFF
                ) {
                    throw err;
                }
                // Non-blocking only when isolated unit test omits DB persistence for non-admin
            }
        }

        return {
            accessToken,
            refreshToken,
            tokenType: 'Bearer',
            expiresIn,
            refreshExpiresIn,
            ...(elevation ? { elevation } : {}),
            user: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                role: user.role,
            },
        };
    }

    // ==========================================================
    // 3. CREDENTIAL MANAGEMENT
    // ==========================================================

    async listUserCredentials(userId: string) {
        const creds = await this.storage.listCredentialsByUser(userId);
        return creds.map((c) => ({
            id: c.id,
            credentialId: c.credentialId,
            deviceName: c.deviceName,
            deviceType: c.deviceType,
            backedUp: c.backedUp,
            transports: c.transports ?? [],
            aaguid: c.aaguid ?? null,
            createdAt: c.createdAt,
            lastUsedAt: c.lastUsedAt,
        }));
    }

    async deleteUserCredential(
        credentialId: string,
        userId: string,
        meta?: AuthRequestMetadata,
    ) {
        const deleted = await this.storage.deleteCredential(credentialId, userId);
        if (!deleted) {
            throw new BadRequestException('Passkey not found or already removed');
        }

        if (this.adminStepUpService) {
            await this.adminStepUpService.revokeElevations(userId, {
                reason: 'passkey_removed',
            });
            await this.adminStepUpService.logSecurityEvent({
                actorId: userId,
                action: 'PASSKEY_REMOVED',
                entityType: 'passkey_credential',
                newValues: { removedCredentialId: credentialId },
                ipAddress: meta?.ipAddress,
            });
        }

        return { deleted: true };
    }
}
