import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    ServiceUnavailableException,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';

import {
    AccountStatus,
    UserRole,
} from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/users.service.js';
import { AuthService } from '../auth.service.js';
import type { AuthRequestMetadata } from '../auth-verification.queries.js';
import type { GoogleSignInDto } from './google-sign-in.dto.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

interface GoogleClaims {
    iss?: string;
    aud?: string;
    exp?: number;
    nonce?: string;
    email?: string;
    email_verified?: boolean | string;
    /** Workspace domain: Google manages this address. */
    hd?: string;
    given_name?: string;
    family_name?: string;
    name?: string;
}

/** "Continue with Google", for customers only (OAuth code flow with PKCE). */
@Injectable()
export class GoogleAuthService {
    private readonly logger = new Logger(GoogleAuthService.name);

    constructor(
        private readonly config: ConfigService,
        private readonly users: UsersService,
        private readonly auth: AuthService,
        private readonly dataSource: DataSource,
    ) { }

    /** Public settings. The client secret never leaves the backend. */
    publicConfig() {
        const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
        const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET');
        if (!clientId || !clientSecret) return { enabled: false as const };
        return { enabled: true as const, clientId, redirectUri: this.redirectUri() };
    }

    async signIn(dto: GoogleSignInDto, meta?: AuthRequestMetadata) {
        const claims = await this.exchangeCode(dto);
        const email = claims.email?.trim().toLowerCase();
        const verified = claims.email_verified === true || claims.email_verified === 'true';

        // Google only vouches for the owner of Gmail and Workspace addresses.
        if (!email || !verified || (!claims.hd && !/@(gmail|googlemail)\.com$/.test(email))) {
            throw new ForbiddenException('Please use a verified Gmail address.');
        }

        const existing = await this.users.findByEmail(email);
        const user = existing ?? (await this.createCustomer(email, claims));

        // Administrators and staff keep their password and second factor.
        if (user.role !== UserRole.CUSTOMER || user.status !== AccountStatus.ACTIVE) {
            throw new ForbiddenException('This account cannot sign in with Google.');
        }
        // The customer confirms the address with the link we send, as after a normal sign-up.
        const emailVerificationRequired = !user.emailVerifiedAt;
        if (emailVerificationRequired) {
            if (existing) await this.removeEarlierAccess(user.id);
            await this.auth.sendVerificationEmail(user);
        }

        const session = await this.auth.openCustomerSession(user, ['google'], meta);
        return { ...session, emailVerificationRequired };
    }

    private redirectUri(): string {
        const site = this.config.get<string>('FRONTEND_URL', 'http://localhost:3000');
        return `${site.split(',')[0].trim().replace(/\/+$/, '')}/api/auth/google/callback`;
    }

    private async exchangeCode(dto: GoogleSignInDto): Promise<GoogleClaims> {
        const settings = this.publicConfig();
        if (!settings.enabled) throw new ServiceUnavailableException('Google sign-in is not configured.');

        let response: Response;
        try {
            response = await fetch(TOKEN_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    grant_type: 'authorization_code',
                    code: dto.code,
                    code_verifier: dto.codeVerifier,
                    client_id: settings.clientId,
                    client_secret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
                    redirect_uri: settings.redirectUri,
                }),
                signal: AbortSignal.timeout(10_000),
            });
        } catch {
            throw new ServiceUnavailableException('Google cannot be reached. Please try again.');
        }

        const body = (await response.json().catch(() => ({}))) as { id_token?: string; error?: string };
        if (!response.ok || !body.id_token) {
            this.logger.warn(`Google refused the sign-in code: ${body.error ?? response.status}`);
            throw new UnauthorizedException('Google sign-in failed. Please try again.');
        }

        // The token comes straight from Google over HTTPS, so its signature needs
        // no second check (OpenID Connect Core 3.1.3.7). Its content does.
        let claims: GoogleClaims;
        try {
            claims = JSON.parse(Buffer.from(body.id_token.split('.')[1], 'base64url').toString('utf8')) as GoogleClaims;
        } catch {
            throw new BadRequestException('Google sent an unreadable answer.');
        }
        if (
            !ISSUERS.includes(claims.iss ?? '') ||
            claims.aud !== settings.clientId ||
            !claims.exp ||
            claims.exp * 1000 <= Date.now() ||
            claims.nonce !== dto.nonce
        ) {
            throw new UnauthorizedException('Google sign-in failed. Please try again.');
        }
        return claims;
    }

    private async createCustomer(email: string, claims: GoogleClaims) {
        const [first, ...rest] = (claims.name ?? '').trim().split(/\s+/);
        return this.users.createCustomer({
            firstName: (claims.given_name || first || email.split('@')[0]).slice(0, 80),
            lastName: (claims.family_name || rest.join(' ') || '-').slice(0, 80),
            email,
            passwordHash: await this.unusablePassword(),
        });
    }

    /**
     * Anyone could have registered this address without owning it. Before the real
     * owner gets the account, every earlier way in is removed.
     */
    private async removeEarlierAccess(userId: string) {
        const passwordHash = await this.unusablePassword();
        await this.dataSource.transaction(async (manager) => {
            await manager.query(
                `UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1::uuid`,
                [userId, passwordHash],
            );
            await manager.query(
                `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1::uuid AND revoked_at IS NULL`,
                [userId],
            );
            await manager.query(
                `UPDATE one_time_tokens SET used_at = now() WHERE user_id = $1::uuid AND used_at IS NULL`,
                [userId],
            );
            await manager.query(`DELETE FROM passkey_credentials WHERE user_id = $1::uuid`, [userId]);
        });
    }

    /** Random and never shown: "Forgot your password?" lets the customer choose one. */
    private unusablePassword() {
        return argon2.hash(randomBytes(32).toString('base64url'));
    }
}
