import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Ip,
    Optional,
    Post,
    Req,
    ServiceUnavailableException,
    UnauthorizedException,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { User, UserRole } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/users.service.js';
import { RequireFreshStepUp, RequireMfa } from '../decorators/require-mfa.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { JwtAuthGuard, type AuthenticatedUser } from '../guards/jwt-auth.guard.js';
import { MfaGuard } from '../guards/mfa.guard.js';
import { RolesGuard } from '../guards/roles.guard.js';
import { PasskeysService } from '../passkeys/passkeys.service.js';
import {
    AdminStepUpService,
    FRESH_PASSKEY_MAX_AGE_SECONDS,
} from './admin-step-up.service.js';
import { MfaService } from './mfa.service.js';

interface PreAuthTokenDto {
    preAuthToken?: string;
}

interface VerifyRecoveryDto {
    preAuthToken?: string;
    code: string;
}

interface VerifyPasskeyMfaDto {
    preAuthToken?: string;
    response: any;
}

interface StepUpRecoveryDto {
    code: string;
}

interface StepUpPasskeyDto {
    response: any;
}

interface RegenerateRecoveryCodesDto {
    passkeyResponse?: any;
}

interface IssueEnrollmentDto {
    targetUserId: string;
    verificationNote?: string;
    ttlMinutes?: number;
}

interface VerifyEnrollmentDto {
    token: string;
    preAuthToken?: string;
}

@Controller('auth/mfa')
export class MfaController {
    constructor(
        private readonly mfaService: MfaService,
        private readonly passkeysService: PasskeysService,
        @Optional()
        private readonly adminStepUpService?: AdminStepUpService,
        @Optional()
        private readonly usersService?: UsersService,
    ) {}

    /**
     * Conditionally inspect usable MFA factors ONLY after valid primary email+password auth
     * (verified via short-lived signed preAuthToken). Never reveals account status anonymously.
     */
    @Post('challenge')
    @HttpCode(HttpStatus.OK)
    async getChallengeMetadata(
        @Body() dto: PreAuthTokenDto,
        @Headers('authorization') authHeader: string | undefined,
    ) {
        const token =
            dto?.preAuthToken ||
            (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null);
        if (!token) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        return this.mfaService.getChallengeMetadata(token);
    }

    /**
     * Skip verification for now -> view dashboard in strict STATE A (ADMIN_READ_ONLY)
     * or STATE C (ADMIN_SECURITY_SETUP_REQUIRED). All mutations are rejected 403 until step-up.
     */
    @Post('skip')
    @HttpCode(HttpStatus.OK)
    async skipToReadOnly(
        @Body() dto: PreAuthTokenDto,
        @Headers('authorization') authHeader: string | undefined,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const token =
            dto?.preAuthToken ||
            (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null);
        if (!token) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        return this.mfaService.skipMfaToReadOnly(token, {
            ipAddress,
            userAgent,
        });
    }

    /**
     * Flow A Step 2: Complete pre-auth MFA challenge via single-use recovery code.
     */
    @Post('verify-recovery')
    @HttpCode(HttpStatus.OK)
    async verifyRecovery(
        @Body() dto: VerifyRecoveryDto,
        @Headers('authorization') authHeader: string | undefined,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const token =
            dto.preAuthToken ||
            (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null);
        if (!token) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        return this.mfaService.verifyRecoveryCode(token, dto.code, {
            ipAddress,
            userAgent,
        });
    }

    /**
     * Flow B / MFA Step 2: Complete pre-auth challenge via WebAuthn passkey,
     * strictly verifying credential ownership matches the authenticating user.
     */
    @Post('verify-passkey')
    @HttpCode(HttpStatus.OK)
    async verifyPasskey(
        @Body() dto: VerifyPasskeyMfaDto,
        @Headers('authorization') authHeader: string | undefined,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const token =
            dto.preAuthToken ||
            (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null);
        if (!token) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        const user = await this.mfaService.validatePreAuthToken(token);

        const { credential } = await this.passkeysService.verifyAssertionForUser(
            user.id,
            { response: dto.response },
            { ipAddress, userAgent },
        );

        return this.mfaService.issueFullTokens(user, ['pwd', 'webauthn'], {
            ipAddress,
            userAgent,
            credentialId: credential.credentialId,
        });
    }

    /**
     * Elevate an active password-authenticated admin session using a registered Passkey.
     */
    @Post('step-up/passkey')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @HttpCode(HttpStatus.OK)
    async stepUpPasskey(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: StepUpPasskeyDto,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const { user, credential } =
            await this.passkeysService.verifyAssertionForUser(
                req.user.id,
                { response: dto.response },
                { ipAddress, userAgent },
            );

        return this.mfaService.stepUpWithPasskey(
            user,
            req.user.sessionId,
            credential.credentialId,
            { ipAddress, userAgent },
        );
    }

    /**
     * Elevate an active password-authenticated admin session using a single-use Emergency Recovery Code.
     */
    @Post('step-up/recovery')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @HttpCode(HttpStatus.OK)
    async stepUpRecovery(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: StepUpRecoveryDto,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const fullUser =
            (await this.usersService?.findById(req.user.id)) ??
            ({
                ...req.user,
            } as unknown as User);

        return this.mfaService.stepUpWithRecoveryCode(
            fullUser,
            req.user.sessionId,
            dto?.code,
            { ipAddress, userAgent },
        );
    }

    /**
     * Explicitly drop current 30-minute administrative elevation before expiry.
     */
    @Post('elevation/revoke')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @HttpCode(HttpStatus.OK)
    async revokeElevation(
        @Req() req: Request & { user: AuthenticatedUser },
        @Ip() ipAddress: string,
    ) {
        if (this.adminStepUpService) {
            await this.adminStepUpService.revokeElevations(req.user.id, {
                sessionId: req.user.sessionId,
                reason: 'manual_lock',
            });
            await this.adminStepUpService.logSecurityEvent({
                actorId: req.user.id,
                action: 'ADMIN_ELEVATION_REVOKED',
                entityType: 'admin_mfa_elevation',
                entityId: req.user.sessionId ?? req.user.id,
                newValues: { reason: 'manual_lock' },
                ipAddress,
            });
        }
        return { elevated: false };
    }

    private async handleRecoveryCodeRegeneration(
        req: Request & { user: AuthenticatedUser },
        dto: RegenerateRecoveryCodesDto | undefined,
        userAgent: string | undefined,
        ipAddress: string,
    ) {
        let refreshedAccessToken: string | undefined;
        let elevationStatus: unknown;

        if (dto?.passkeyResponse) {
            const { user, credential } =
                await this.passkeysService.verifyAssertionForUser(
                    req.user.id,
                    { response: dto.passkeyResponse },
                    { ipAddress, userAgent },
                );
            const stepped = await this.mfaService.stepUpWithPasskey(
                user,
                req.user.sessionId,
                credential.credentialId,
                { ipAddress, userAgent },
            );
            refreshedAccessToken = stepped.accessToken;
            elevationStatus = stepped.elevation;
        } else if (this.adminStepUpService) {
            elevationStatus = await this.adminStepUpService.assertValidElevation({
                user: req.user,
                httpMethod: req.method,
                path: req.originalUrl ?? req.url,
                ipAddress,
                requireMethod: 'webauthn',
                maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS,
            });
        }

        const codes = await this.mfaService.generateRecoveryCodes(req.user.id, {
            ipAddress,
            userAgent,
            revokeRecoveryElevations: true,
        });
        const meta = await this.mfaService.getRecoveryCodesMetadata(req.user.id);

        return {
            recoveryCodes: codes,
            count: codes.length,
            remainingUnusedCount: meta.remainingUnusedCount,
            lastRegeneratedAt: meta.lastRegeneratedAt,
            ...(refreshedAccessToken ? { accessToken: refreshedAccessToken } : {}),
            ...(elevationStatus ? { elevation: elevationStatus } : {}),
            message:
                'Save these emergency recovery codes in a secure offline location. They will only be shown once and each code works exactly once.',
        };
    }

    /**
     * Generate/Regenerate 10 single-use recovery codes (requires fresh Passkey verification).
     */
    @Post('recovery-codes/generate')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @RequireMfa()
    @RequireFreshStepUp({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS })
    @HttpCode(HttpStatus.OK)
    async generateRecoveryCodes(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: RegenerateRecoveryCodesDto,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        return this.handleRecoveryCodeRegeneration(req, dto, userAgent, ipAddress);
    }

    @Post('recovery-codes/regenerate')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @RequireMfa()
    @RequireFreshStepUp({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS })
    @HttpCode(HttpStatus.OK)
    async regenerateRecoveryCodes(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: RegenerateRecoveryCodesDto,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        return this.handleRecoveryCodeRegeneration(req, dto, userAgent, ipAddress);
    }

    /**
     * Issue a single-use out-of-band security enrollment token for an administrator
     * in STATE C (ADMIN_SECURITY_SETUP_REQUIRED). Requires an already fresh-Passkey-verified Admin.
     */
    @Post('enroll/issue')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    @RequireFreshStepUp({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS })
    @HttpCode(HttpStatus.OK)
    async issueEnrollment(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: IssueEnrollmentDto,
        @Ip() ipAddress: string,
    ) {
        if (!this.adminStepUpService) {
            throw new ServiceUnavailableException('Security enrollment service unavailable');
        }
        if (!dto?.targetUserId) {
            throw new BadRequestException('targetUserId is required');
        }
        return this.adminStepUpService.issueEnrollmentInvitation({
            targetUserId: dto.targetUserId,
            issuedByUserId: req.user.id,
            verificationNote: dto.verificationNote,
            ttlMinutes: dto.ttlMinutes,
            ipAddress,
        });
    }

    /**
     * Redeem an independently issued single-use enrollment token while signed in
     * (STATE C ADMIN_SECURITY_SETUP_REQUIRED), provisioning recovery codes and temporary elevation
     * so the admin can enroll a Passkey immediately.
     */
    @Post('enroll/verify')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    @HttpCode(HttpStatus.OK)
    async verifyEnrollment(
        @Req() req: Request & { user: AuthenticatedUser },
        @Body() dto: VerifyEnrollmentDto,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const fullUser =
            (await this.usersService?.findById(req.user.id)) ??
            ({
                ...req.user,
            } as unknown as User);

        return this.mfaService.verifyEnrollmentWithSession({
            user: fullUser,
            sessionId: req.user.sessionId,
            token: dto?.token,
            meta: { ipAddress, userAgent },
        });
    }

    /**
     * Redeem a single-use enrollment token directly from the /mfa/verify screen
     * using a valid preAuthToken when in STATE C (no existing Passkey or recovery codes).
     */
    @Post('enroll/verify-preauth')
    @HttpCode(HttpStatus.OK)
    async verifyEnrollmentPreAuth(
        @Body() dto: VerifyEnrollmentDto,
        @Headers('authorization') authHeader: string | undefined,
        @Headers('user-agent') userAgent: string | undefined,
        @Ip() ipAddress: string,
    ) {
        const preAuthToken =
            dto?.preAuthToken ||
            (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null);
        if (!preAuthToken) {
            throw new UnauthorizedException('Missing pre-authentication token');
        }

        return this.mfaService.verifyEnrollmentWithPreAuth({
            preAuthToken,
            token: dto?.token,
            meta: { ipAddress, userAgent },
        });
    }

    /**
     * Check MFA policy and server-side 30-minute elevation status.
     */
    @Get('status')
    @UseGuards(JwtAuthGuard)
    async getMfaStatus(@Req() req: Request & { user: AuthenticatedUser }) {
        const isMfaEnforcedGlobal =
            process.env.ENABLE_MANDATORY_ADMIN_MFA === 'true';
        const isPrivileged =
            req.user.role === UserRole.ADMIN || req.user.role === UserRole.STAFF;

        const policyStatus = await this.mfaService.getMfaPolicyStatus(
            req.user.id,
            req.user.sessionId,
        );

        return {
            enforcement: isMfaEnforcedGlobal ? 'enforced' : 'disabled',
            user: {
                id: req.user.id,
                role: req.user.role,
                mfaVerified: req.user.mfaVerified ?? false,
                amr: req.user.amr ?? [],
                sessionBound: Boolean(req.user.sessionId),
            },
            mfaRequiredForUser: isMfaEnforcedGlobal && isPrivileged,
            stepUpRequiredForMutations: isPrivileged,
            canSkip: isPrivileged && !isMfaEnforcedGlobal,
            ...policyStatus,
        };
    }
}
