import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import {
    ADMIN_ELEVATION_TTL_SECONDS,
    ADMIN_STEP_UP_REQUIRED_CODE,
    ADMIN_VERIFICATION_TTL_SECONDS,
    AdminStepUpService,
    FRESH_PASSKEY_REQUIRED_CODE,
    normalizeIpAddress,
    sanitizeAuditPayload,
} from './admin-step-up.service.js';
import {
    generateHighEntropyRecoveryCode,
    normalizeRecoveryCodeInput,
} from './mfa.service.js';
import { MfaGuard } from '../guards/mfa.guard.js';
import { AdminZeroTrustInterceptor } from '../interceptors/admin-zero-trust.interceptor.js';
import { UserRole } from '../../users/entities/user.entity.js';

describe('AdminStepUpService & Zero-Trust MFA Enforcement Unit Tests', () => {
    const adminId = '00000000-0000-4000-8000-0000000000a1';
    const sessionId = '00000000-0000-4000-8000-0000000000b1';

    let elevations: Array<{
        id: string;
        user_id: string;
        session_id: string;
        method: 'webauthn' | 'recovery_code';
        credential_id: string | null;
        granted_at: Date;
        last_activity_at: Date;
        expires_at: Date;
        revoked_at: Date | null;
        revoked_reason: string | null;
    }>;
    let activeSessions: Set<string>;
    let enrollments: Array<{ id: string; user_id: string; token_hash: string; expires_at: Date; used_at: Date | null }>;
    let passkeyCountMock: number;
    let recoveryCountMock: number;
    let auditInserts: Array<{ action: string; newValues: unknown }>;
    let mockDataSource: DataSource;
    let stepUpService: AdminStepUpService;

    beforeEach(() => {
        elevations = [];
        activeSessions = new Set([`${adminId}:${sessionId}`]);
        enrollments = [];
        passkeyCountMock = 1;
        recoveryCountMock = 5;
        auditInserts = [];

        const queryFn = vi.fn().mockImplementation(async (sql: string, params: any[] = []) => {
            if (sql.includes('passkey_count') && sql.includes('remaining_recovery_codes')) {
                return [{ passkey_count: passkeyCountMock, remaining_recovery_codes: recoveryCountMock }];
            }
            if (sql.includes('SELECT id, role FROM users')) {
                return [{ id: params[0], role: 'admin' }];
            }
            if (sql.includes('INSERT INTO admin_security_enrollments')) {
                const row = {
                    id: `enr-${enrollments.length + 1}`,
                    user_id: params[0],
                    token_hash: params[1],
                    expires_at: new Date(Date.now() + Number(params[4]) * 60_000),
                    used_at: null,
                };
                enrollments.push(row);
                return [{ expires_at: row.expires_at }];
            }
            if (sql.includes('UPDATE admin_security_enrollments') && sql.includes('RETURNING id')) {
                const found = enrollments.find(
                    (e) =>
                        e.user_id === params[0] &&
                        e.token_hash === params[1] &&
                        e.used_at === null &&
                        e.expires_at.getTime() > Date.now(),
                );
                if (!found) return [];
                found.used_at = new Date();
                return [{ id: found.id }];
            }
            if (sql.includes('FROM admin_mfa_elevations e') && sql.includes('remaining_seconds')) {
                const [
                    uId,
                    sId,
                    idleSec = ADMIN_VERIFICATION_TTL_SECONDS,
                    maxTtlSec = ADMIN_VERIFICATION_TTL_SECONDS,
                ] = params;
                const found = [...elevations]
                    .reverse()
                    .find(
                        (e) =>
                            e.user_id === uId &&
                            e.session_id === sId &&
                            e.revoked_at === null &&
                            e.expires_at.getTime() > Date.now() &&
                            e.expires_at.getTime() <=
                                e.granted_at.getTime() + Number(maxTtlSec) * 1000 &&
                            e.last_activity_at.getTime() + Number(idleSec) * 1000 > Date.now() &&
                            activeSessions.has(`${uId}:${sId}`),
                    );
                if (!found) return [];
                return [
                    {
                        method: found.method,
                        credential_id: found.credential_id,
                        granted_at: found.granted_at,
                        last_activity_at: found.last_activity_at,
                        expires_at: found.expires_at,
                        remaining_seconds: Math.max(
                            0,
                            Math.floor(
                                (Math.min(
                                    found.expires_at.getTime(),
                                    found.last_activity_at.getTime() + Number(idleSec) * 1000,
                                ) -
                                    Date.now()) /
                                    1000,
                            ),
                        ),
                    },
                ];
            }
            if (sql.includes('SELECT 1 FROM refresh_tokens')) {
                const [uId, sId] = params;
                return activeSessions.has(`${uId}:${sId}`) ? [{ '?column?': 1 }] : [];
            }
            if (sql.includes('UPDATE refresh_tokens') && sql.includes('SET revoked_at = now()')) {
                const [uId, sId] = params;
                if (sId) {
                    activeSessions.delete(`${uId}:${sId}`);
                } else {
                    for (const key of Array.from(activeSessions)) {
                        if (key.startsWith(`${uId}:`)) activeSessions.delete(key);
                    }
                }
                return [];
            }
            if (sql.includes('UPDATE admin_mfa_elevations')) {
                if (sql.includes('SET last_activity_at = now()')) {
                    const [uId, sId] = params;
                    for (const row of elevations) {
                        if (
                            row.user_id === uId &&
                            row.session_id === sId &&
                            row.revoked_at === null &&
                            row.expires_at.getTime() > Date.now()
                        ) {
                            row.last_activity_at = new Date();
                        }
                    }
                    return [];
                }
                const [uId, param2, reason] = params;
                for (const row of elevations) {
                    if (
                        row.user_id === uId &&
                        row.revoked_at === null &&
                        (sql.includes('session_id = $2::uuid') ? row.session_id === param2 : true)
                    ) {
                        row.revoked_at = new Date();
                        row.revoked_reason = reason ?? param2 ?? 'revoked';
                    }
                }
                return [];
            }
            if (sql.includes('INSERT INTO admin_mfa_elevations')) {
                const [uId, sId, method, credId, ttlSec] = params;
                const now = new Date();
                const expiresAt = new Date(now.getTime() + Number(ttlSec) * 1000);
                const row = {
                    id: `elev-${elevations.length + 1}`,
                    user_id: uId,
                    session_id: sId,
                    method,
                    credential_id: credId,
                    granted_at: now,
                    last_activity_at: now,
                    expires_at: expiresAt,
                    revoked_at: null,
                    revoked_reason: null,
                };
                elevations.push(row);
                return [
                    {
                        method: row.method,
                        credential_id: row.credential_id,
                        granted_at: row.granted_at,
                        expires_at: row.expires_at,
                        remaining_seconds: Math.floor((expiresAt.getTime() - Date.now()) / 1000),
                    },
                ];
            }
            if (sql.includes('SELECT 1 FROM admin_mfa_elevations')) {
                const [uId, sId] = params;
                return elevations.some((e) => e.user_id === uId && e.session_id === sId)
                    ? [{ '?column?': 1 }]
                    : [];
            }
            if (sql.includes('INSERT INTO audit_logs')) {
                auditInserts.push({ action: params[1], newValues: params[5] });
                return [];
            }
            return [];
        });

        mockDataSource = {
            query: queryFn,
            transaction: async (cb: any) => cb({ query: queryFn }),
        } as unknown as DataSource;

        stepUpService = new AdminStepUpService(mockDataSource);
    });

    it('clamps elevation TTL strictly to <= 1800 seconds (30 minutes max)', async () => {
        expect(ADMIN_VERIFICATION_TTL_SECONDS).toBe(1800);
        expect(ADMIN_ELEVATION_TTL_SECONDS).toBe(1800);

        const res = await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
            credentialId: 'cred-1',
            ttlSeconds: 999999,
        });

        expect(res.elevated).toBe(true);
        expect(res.maxDurationSeconds).toBe(ADMIN_VERIFICATION_TTL_SECONDS);
        expect(res.remainingSeconds).toBeLessThanOrEqual(1800);
        expect(res.remainingSeconds).toBeGreaterThan(1790);
    });

    it('binds elevation strictly to owning (userId, sessionId) and rejects other sessions', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'recovery_code',
        });

        const otherSession = '00000000-0000-4000-8000-0000000000b2';
        activeSessions.add(`${adminId}:${otherSession}`);

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId: otherSession },
                httpMethod: 'PATCH',
                path: '/admin/pricing/toggle',
            }),
        ).rejects.toThrow(ForbiddenException);

        expect(auditInserts.some((a) => a.action === 'ADMIN_MUTATION_DENIED')).toBe(true);
    });

    it('rejects elevation once 30-minute TTL expires and logs ADMIN_MUTATION_DENIED', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
        });

        elevations[0].granted_at = new Date(Date.now() - 31 * 60_000);
        elevations[0].expires_at = new Date(Date.now() - 60_000);

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'POST',
                path: '/vehicles',
            }),
        ).rejects.toMatchObject({
            response: {
                code: ADMIN_STEP_UP_REQUIRED_CODE,
                stepUpRequired: true,
                elevationExpired: true,
            },
        });
    });

    it('enforces fresh Passkey proof (webauthn) on sensitive security actions', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'recovery_code',
        });

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'POST',
                path: '/auth/mfa/recovery-codes/regenerate',
                requireMethod: 'webauthn',
                maxAgeSeconds: 120,
            }),
        ).rejects.toMatchObject({
            response: {
                code: FRESH_PASSKEY_REQUIRED_CODE,
                passkeyStepUpRequired: true,
            },
        });
    });

    it('immediately invalidates elevation on session revocation / logout', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
        });

        await stepUpService.revokeSession(adminId, sessionId, 'logout');

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'DELETE',
                path: '/vehicles/by-plate/LUX-1',
            }),
        ).rejects.toThrow(UnauthorizedException);
    });

    it('generates high-entropy Base32 recovery codes and normalizes legacy + new formats', () => {
        const codes = Array.from({ length: 10 }, () => generateHighEntropyRecoveryCode());
        expect(new Set(codes).size).toBe(10);
        for (const code of codes) {
            expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}(-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}){3}$/);
            expect(normalizeRecoveryCodeInput(code.replace(/-/g, '').toLowerCase())).toBe(code);
        }
        expect(normalizeRecoveryCodeInput('ab12-cd34')).toBe('AB12-CD34');
        expect(normalizeRecoveryCodeInput('short')).toBeNull();
    });

    it('redacts sensitive secrets/recovery codes from audit logs and sanitizes IPs', () => {
        const sanitized = sanitizeAuditPayload({
            code: 'SECRET-CODE-1234',
            recoveryCode: 'ABCD-EFGH-IJKL-MNOP',
            nested: { refreshToken: 'tok_abc', safeField: 'kept' },
        }) as Record<string, any>;

        expect(sanitized.code).toBe('[REDACTED]');
        expect(sanitized.recoveryCode).toBe('[REDACTED]');
        expect(sanitized.nested.refreshToken).toBe('[REDACTED]');
        expect(sanitized.nested.safeField).toBe('kept');

        expect(normalizeIpAddress('::ffff:127.0.0.1')).toBe('127.0.0.1');
        expect(normalizeIpAddress('not-an-ip')).toBeNull();
    });

    it('MfaGuard + AdminZeroTrustInterceptor enforce server-side elevation across admin mutations', async () => {
        const reflector = { getAllAndOverride: vi.fn().mockReturnValue(true) } as unknown as Reflector;
        const guard = new MfaGuard(reflector, stepUpService);
        const interceptor = new AdminZeroTrustInterceptor(stepUpService);

        const req: any = {
            method: 'PATCH',
            originalUrl: '/reservations/admin/by-number/RES-1/approve',
            ip: '127.0.0.1',
            user: { id: adminId, role: UserRole.ADMIN, sessionId },
        };
        const ctx = {
            getType: () => 'http',
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({ getRequest: () => req }),
        } as unknown as ExecutionContext;

        await expect(guard.canActivate(ctx) as Promise<boolean>).rejects.toThrow(ForbiddenException);
        await expect(
            interceptor.intercept(ctx, { handle: () => ({ subscribe: vi.fn() }) as any }),
        ).rejects.toThrow(ForbiddenException);

        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
        });

        await expect(guard.canActivate(ctx) as Promise<boolean>).resolves.toBe(true);
        expect(req.adminElevationVerified).toBe(true);
    });

    it('enforces 30-minute idle expiration independently of hard cap and resolves session states cleanly', async () => {
        const stateBefore = await stepUpService.resolveAdminSessionState(adminId, sessionId);
        expect(stateBefore.state).toBe('ADMIN_READ_ONLY');

        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
        });

        const stateElevated = await stepUpService.resolveAdminSessionState(adminId, sessionId);
        expect(stateElevated.state).toBe('ADMIN_VERIFIED');

        // Simulate 31 minutes idle even though expires_at is still in future
        elevations[0].granted_at = new Date(Date.now() - 25 * 60_000);
        elevations[0].expires_at = new Date(Date.now() + 5 * 60_000);
        elevations[0].last_activity_at = new Date(Date.now() - 31 * 60_000);

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'PATCH',
                path: '/admin/pricing/toggle',
            }),
        ).rejects.toMatchObject({
            response: {
                code: ADMIN_STEP_UP_REQUIRED_CODE,
                adminSessionState: 'ADMIN_READ_ONLY',
            },
        });
    });

    it('permits mutations throughout the 30-minute window without extending expiration on normal activity', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
        });

        // Simulate 20 minutes elapsed (10 minutes remaining)
        const originalGrantedAt = new Date(Date.now() - 20 * 60_000);
        const originalExpiresAt = new Date(originalGrantedAt.getTime() + 1800 * 1000);
        elevations[0].granted_at = originalGrantedAt;
        elevations[0].expires_at = originalExpiresAt;
        elevations[0].last_activity_at = originalGrantedAt;

        // Normal admin mutation succeeds at 20 minutes elapsed
        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'POST',
                path: '/vehicles',
            }),
        ).resolves.toMatchObject({
            elevated: true,
        });

        // Page refresh / status check confirms expiresAt was NOT extended
        const refreshedStatus = await stepUpService.getElevationStatus(adminId, sessionId);
        expect(refreshedStatus.elevated).toBe(true);
        expect(new Date(refreshedStatus.expiresAt!).getTime()).toBe(originalExpiresAt.getTime());
        expect(refreshedStatus.remainingSeconds).toBeLessThanOrEqual(600);
        expect(refreshedStatus.remainingSeconds).toBeGreaterThan(590);
    });

    it('revokes access immediately on manual lock and allows re-verification for a new 30-minute window', async () => {
        await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'recovery_code',
        });

        await stepUpService.revokeElevations(adminId, {
            sessionId,
            reason: 'manual_lock',
        });

        const afterLock = await stepUpService.resolveAdminSessionState(adminId, sessionId);
        expect(afterLock.state).toBe('ADMIN_READ_ONLY');
        expect(afterLock.elevation.elevated).toBe(false);

        await expect(
            stepUpService.assertValidElevation({
                user: { id: adminId, role: UserRole.ADMIN, sessionId },
                httpMethod: 'DELETE',
                path: '/vehicles/by-plate/LUX-1',
            }),
        ).rejects.toMatchObject({
            response: {
                code: ADMIN_STEP_UP_REQUIRED_CODE,
            },
        });

        // Re-verification starts a fresh 30-minute session
        const reVerified = await stepUpService.grantElevation({
            userId: adminId,
            sessionId,
            method: 'webauthn',
            credentialId: 'cred-1',
        });
        expect(reVerified.elevated).toBe(true);
        expect(reVerified.maxDurationSeconds).toBe(1800);
        expect(reVerified.remainingSeconds).toBeGreaterThan(1790);
        expect(reVerified.remainingSeconds).toBeLessThanOrEqual(1800);
    });

    it('detects State C setupRequired and validates single-use enrollment invitations', async () => {
        passkeyCountMock = 0;
        recoveryCountMock = 0;

        const stateC = await stepUpService.resolveAdminSessionState(adminId, sessionId);
        expect(stateC.state).toBe('ADMIN_SECURITY_SETUP_REQUIRED');
        expect(stateC.capabilities.availableMethods).toEqual({
            passkey: false,
            recoveryCode: false,
            setupRequired: true,
        });

        const invite = await stepUpService.issueEnrollmentInvitation({
            targetUserId: adminId,
            issuedByUserId: adminId,
            verificationNote: 'Helpdesk verified ID card',
        });
        expect(invite.token).toMatch(/^LUX-ENROLL-/);

        await stepUpService.consumeEnrollmentInvitation({
            userId: adminId,
            token: invite.token,
        });

        // Reusing same token fails cleanly
        await expect(
            stepUpService.consumeEnrollmentInvitation({
                userId: adminId,
                token: invite.token,
            }),
        ).rejects.toThrow(UnauthorizedException);
    });
});
