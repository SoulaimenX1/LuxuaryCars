import {
    CallHandler,
    ExecutionContext,
    Injectable,
    NestInterceptor,
    Optional,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { UserRole } from '../../users/entities/user.entity.js';
import type { AuthenticatedUser } from '../guards/jwt-auth.guard.js';
import { AdminStepUpService } from '../mfa/admin-step-up.service.js';

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const EXEMPT_PRIVILEGED_MUTATION_PREFIXES = [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/logout',
    '/auth/verify-email/',
    '/auth/password-reset/',
    '/auth/mfa/verify-',
    '/auth/mfa/step-up/',
    '/auth/mfa/challenge',
    '/auth/mfa/skip',
    '/auth/mfa/enroll/verify',
    '/auth/mfa/enroll/verify-preauth',
    '/auth/mfa/elevation/revoke',
    '/auth/passkeys/authenticate/',
    '/availability/',
    '/premium/quote',
    '/profile/me',
    '/notifications/inbox',
];

function normalizeRoutePath(req: Request): string {
    const raw = (req.originalUrl ?? req.url ?? req.path ?? '').split('?')[0] ?? '/';
    const withLeadingSlash = raw.startsWith('/') ? raw : `/${raw}`;
    return withLeadingSlash.startsWith('/api/')
        ? withLeadingSlash.slice(4)
        : withLeadingSlash;
}

/**
 * Defense-in-depth interceptor enforcing that no authenticated ADMIN or STAFF
 * request can execute a mutating route without valid server-side Passkey or
 * Recovery Code elevation in PostgreSQL.
 */
@Injectable()
export class AdminZeroTrustInterceptor implements NestInterceptor {
    constructor(
        @Optional()
        private readonly adminStepUpService?: AdminStepUpService,
    ) {}

    async intercept(
        context: ExecutionContext,
        next: CallHandler,
    ): Promise<Observable<unknown>> {
        if (context.getType() !== 'http') {
            return next.handle();
        }

        const request = context.switchToHttp().getRequest<
            Request & {
                user?: AuthenticatedUser;
                adminElevationVerified?: boolean;
            }
        >();

        const method = (request.method ?? 'GET').toUpperCase();
        if (SAFE_READ_METHODS.has(method)) {
            return next.handle();
        }

        const user = request.user;
        if (
            !user ||
            (user.role !== UserRole.ADMIN && user.role !== UserRole.STAFF)
        ) {
            return next.handle();
        }

        if (request.adminElevationVerified === true) {
            return next.handle();
        }

        const path = normalizeRoutePath(request);
        if (
            EXEMPT_PRIVILEGED_MUTATION_PREFIXES.some(
                (prefix) => path === prefix || path.startsWith(prefix),
            )
        ) {
            return next.handle();
        }

        if (this.adminStepUpService) {
            await this.adminStepUpService.assertValidElevation({
                user,
                httpMethod: method,
                path,
                ipAddress: request.ip,
            });
            request.adminElevationVerified = true;
        }

        return next.handle();
    }
}
