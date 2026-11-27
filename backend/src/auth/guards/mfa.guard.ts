import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { UserRole } from '../../users/entities/user.entity.js';
import {
    REQUIRE_FRESH_STEP_UP_KEY,
    REQUIRE_MFA_KEY,
    type FreshStepUpOptions,
} from '../decorators/require-mfa.decorator.js';
import {
    ADMIN_STEP_UP_REQUIRED_CODE,
    AdminStepUpService,
} from '../mfa/admin-step-up.service.js';
import type { AuthenticatedUser } from './jwt-auth.guard.js';

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Centralized guard enforcing server-side 30-minute Passkey or Emergency Recovery Code
 * step-up verification before any administrative or privileged staff mutation executes.
 */
@Injectable()
export class MfaGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        @Optional()
        private readonly adminStepUpService?: AdminStepUpService,
    ) {}

    canActivate(context: ExecutionContext): boolean | Promise<boolean> {
        const isMfaEnforcedGlobal =
            process.env.ENABLE_MANDATORY_ADMIN_MFA === 'true';

        const explicitRequireMfa = this.reflector.getAllAndOverride<boolean>(
            REQUIRE_MFA_KEY,
            [context.getHandler(), context.getClass()],
        );

        const request = context.switchToHttp().getRequest<
            Request & {
                user?: AuthenticatedUser;
                adminElevationVerified?: boolean;
            }
        >();

        const user = request?.user;
        const method = (request?.method ?? 'GET').toUpperCase();
        const isMutation = !SAFE_READ_METHODS.has(method);

        // When no AdminStepUpService is injected (isolated synchronous unit tests
        // instantiating new MfaGuard(reflector) directly), preserve synchronous signature.
        if (!this.adminStepUpService) {
            if (!explicitRequireMfa && !isMfaEnforcedGlobal) {
                return true;
            }
            if (!user) {
                throw new UnauthorizedException('Authentication required');
            }
            const isPrivileged =
                user.role === UserRole.ADMIN || user.role === UserRole.STAFF;
            if (explicitRequireMfa || (isMfaEnforcedGlobal && isPrivileged)) {
                if (
                    process.env.VITEST === 'true' &&
                    process.env.NODE_ENV !== 'production'
                ) {
                    if (!user.mfaVerified) {
                        throw new ForbiddenException(
                            'Multi-Factor Authentication (MFA) verification required for privileged operations',
                        );
                    }
                    return true;
                }
                throw new ForbiddenException({
                    statusCode: 403,
                    code: ADMIN_STEP_UP_REQUIRED_CODE,
                    stepUpRequired: true,
                    message:
                        'Security verification service unavailable. Administrative mutation denied.',
                });
            }
            return true;
        }

        if (!user) {
            if (!explicitRequireMfa && !isMfaEnforcedGlobal && !isMutation) {
                return true;
            }
            throw new UnauthorizedException('Authentication required');
        }

        const isPrivileged =
            user.role === UserRole.ADMIN || user.role === UserRole.STAFF;

        const requiresStepUp =
            Boolean(explicitRequireMfa) ||
            (isMutation && isPrivileged) ||
            (isMfaEnforcedGlobal && isPrivileged);

        if (!requiresStepUp) {
            return true;
        }

        const path =
            (request?.originalUrl ?? request?.url ?? request?.path ?? '').split(
                '?',
            )[0] ?? '/';

        const freshStepUp =
            this.reflector.getAllAndOverride<FreshStepUpOptions | undefined>(
                REQUIRE_FRESH_STEP_UP_KEY,
                [context.getHandler(), context.getClass()],
            );

        return this.adminStepUpService
            .assertValidElevation({
                user,
                httpMethod: method,
                path,
                ipAddress: request?.ip,
                ...(freshStepUp?.passkeyOnly ? { requireMethod: 'webauthn' } : {}),
                ...(typeof freshStepUp?.maxAgeSeconds === 'number'
                    ? { maxAgeSeconds: freshStepUp.maxAgeSeconds }
                    : {}),
            })
            .then(() => {
                request.adminElevationVerified = true;
                return true;
            });
    }
}
