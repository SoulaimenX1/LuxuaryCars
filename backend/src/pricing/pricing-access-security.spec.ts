import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MfaGuard } from '../auth/guards/mfa.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { DashboardController } from '../dashboard/dashboard.controller.js';
import { PricingDemandIntelligenceService } from '../dashboard/pricing-demand-intelligence.service.js';
import { UserRole } from '../users/entities/user.entity.js';
import { AdminPricingController } from './admin-pricing.controller.js';

function createContext(
    handler: (...args: never[]) => unknown,
    ctrlClass: new (...args: never[]) => unknown,
    user?: { id: string; role: UserRole; mfaVerified: boolean } | null,
): ExecutionContext {
    return {
        getHandler: () => handler,
        getClass: () => ctrlClass,
        switchToHttp: () => ({
            getRequest: () => (user === undefined ? {} : { user, headers: {} }),
        }),
    } as unknown as ExecutionContext;
}

describe('Pricing & Intelligence Access Control (RBAC + MFA)', () => {
    const reflector = new Reflector();
    let rolesGuard: RolesGuard;
    let mfaGuard: MfaGuard;

    const originalMandatoryMfa = process.env.ENABLE_MANDATORY_ADMIN_MFA;

    const adminPasswordUser = {
        id: '11111111-1111-1111-1111-111111111111',
        role: UserRole.ADMIN,
        mfaVerified: false,
    };

    const adminMfaUser = {
        id: '11111111-1111-1111-1111-111111111111',
        role: UserRole.ADMIN,
        mfaVerified: true,
    };

    const customerUser = {
        id: '22222222-2222-2222-2222-222222222222',
        role: UserRole.CUSTOMER,
        mfaVerified: true,
    };

    const staffUser = {
        id: '33333333-3333-3333-3333-333333333333',
        role: UserRole.STAFF,
        mfaVerified: true,
    };

    beforeEach(() => {
        delete process.env.ENABLE_MANDATORY_ADMIN_MFA;
        rolesGuard = new RolesGuard(reflector);
        mfaGuard = new MfaGuard(reflector);
    });

    afterEach(() => {
        if (originalMandatoryMfa === undefined) {
            delete process.env.ENABLE_MANDATORY_ADMIN_MFA;
        } else {
            process.env.ENABLE_MANDATORY_ADMIN_MFA = originalMandatoryMfa;
        }
    });

    describe('1. Unauthenticated & Non-Admin Access Denial (401 / 403)', () => {
        it('rejects unauthenticated requests at JwtAuthGuard with 401 Unauthorized', async () => {
            const jwtGuard = new JwtAuthGuard(
                new JwtService({ secret: 'test-secret' }),
                { findById: vi.fn() } as never,
            );
            const ctx = {
                switchToHttp: () => ({
                    getRequest: () => ({ headers: {} }),
                }),
            } as unknown as ExecutionContext;

            await expect(jwtGuard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
        });

        const methodHandler = <T extends object>(
            proto: T,
            key: keyof T,
        ): ((...args: never[]) => unknown) =>
            Object.getOwnPropertyDescriptor(proto, key)?.value as (
                ...args: never[]
            ) => unknown;

        it.each([
            ['AdminPricingController.getStatus', methodHandler(AdminPricingController.prototype, 'getStatus'), AdminPricingController],
            ['AdminPricingController.getApprovedRules', methodHandler(AdminPricingController.prototype, 'getApprovedRules'), AdminPricingController],
            ['AdminPricingController.toggle', methodHandler(AdminPricingController.prototype, 'toggle'), AdminPricingController],
            ['DashboardController.getPricingDemandOverview', methodHandler(DashboardController.prototype, 'getPricingDemandOverview'), DashboardController],
            ['DashboardController.getApprovedPricingRules', methodHandler(DashboardController.prototype, 'getApprovedPricingRules'), DashboardController],
            ['DashboardController.applyPricingRecommendation', methodHandler(DashboardController.prototype, 'applyPricingRecommendation'), DashboardController],
        ] as const)('denies CUSTOMER and STAFF roles on %s via RolesGuard', (_label, handler, ctrlClass) => {
            for (const nonAdmin of [customerUser, staffUser]) {
                const ctx = createContext(handler, ctrlClass, nonAdmin);
                expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
            }
        });
    });

    describe('2. Authenticated Admin Read Access on /admin/pricing', () => {
        const methodHandler = <T extends object>(
            proto: T,
            key: keyof T,
        ): ((...args: never[]) => unknown) =>
            Object.getOwnPropertyDescriptor(proto, key)?.value as (
                ...args: never[]
            ) => unknown;

        it.each([
            ['GET /admin/pricing/status', methodHandler(AdminPricingController.prototype, 'getStatus'), AdminPricingController],
            ['GET /admin/pricing/rules', methodHandler(AdminPricingController.prototype, 'getApprovedRules'), AdminPricingController],
            ['GET /dashboard/admin/pricing-demand/overview', methodHandler(DashboardController.prototype, 'getPricingDemandOverview'), DashboardController],
            ['GET /dashboard/admin/pricing-demand/rules', methodHandler(DashboardController.prototype, 'getApprovedPricingRules'), DashboardController],
            ['POST /dashboard/admin/pricing-demand/recommendations/:id/simulate', methodHandler(DashboardController.prototype, 'simulatePricingRecommendation'), DashboardController],
        ] as const)('permits authenticated Admin on read endpoint %s when mandatory global MFA flag is off', (_label, handler, ctrlClass) => {
            const ctx = createContext(handler, ctrlClass, adminPasswordUser);
            expect(rolesGuard.canActivate(ctx)).toBe(true);
            expect(mfaGuard.canActivate(ctx)).toBe(true);
        });

        it('still blocks read endpoints if ENABLE_MANDATORY_ADMIN_MFA=true without verified MFA', () => {
            process.env.ENABLE_MANDATORY_ADMIN_MFA = 'true';
            const ctx = createContext(
                methodHandler(AdminPricingController.prototype, 'getStatus'),
                AdminPricingController,
                adminPasswordUser,
            );
            expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
            expect(() => mfaGuard.canActivate(ctx)).toThrow(ForbiddenException);
        });
    });

    describe('3. Mandatory MFA Preservation on Sensitive Pricing Mutations', () => {
        const methodHandler = <T extends object>(
            proto: T,
            key: keyof T,
        ): ((...args: never[]) => unknown) =>
            Object.getOwnPropertyDescriptor(proto, key)?.value as (
                ...args: never[]
            ) => unknown;

        it.each([
            ['PATCH /admin/pricing/toggle', methodHandler(AdminPricingController.prototype, 'toggle'), AdminPricingController],
            ['POST /admin/pricing/rules/apply', methodHandler(AdminPricingController.prototype, 'applyRule'), AdminPricingController],
            ['POST /admin/pricing/rules/:id/rollback', methodHandler(AdminPricingController.prototype, 'rollbackRule'), AdminPricingController],
            ['POST /dashboard/admin/pricing-demand/recommendations/:id/apply', methodHandler(DashboardController.prototype, 'applyPricingRecommendation'), DashboardController],
            ['POST /dashboard/admin/pricing-demand/recommendations/:id/dismiss', methodHandler(DashboardController.prototype, 'dismissPricingRecommendation'), DashboardController],
            ['POST /dashboard/admin/pricing-demand/rules/:id/rollback', methodHandler(DashboardController.prototype, 'rollbackPricingRule'), DashboardController],
        ] as const)('blocks Admin without MFA (mfaVerified=false) on %s with 403 Forbidden', (_label, handler, ctrlClass) => {
            const ctx = createContext(handler, ctrlClass, adminPasswordUser);
            expect(rolesGuard.canActivate(ctx)).toBe(true);
            expect(() => mfaGuard.canActivate(ctx)).toThrow(ForbiddenException);
        });

        it.each([
            ['PATCH /admin/pricing/toggle', methodHandler(AdminPricingController.prototype, 'toggle'), AdminPricingController],
            ['POST /admin/pricing/rules/apply', methodHandler(AdminPricingController.prototype, 'applyRule'), AdminPricingController],
            ['POST /admin/pricing/rules/:id/rollback', methodHandler(AdminPricingController.prototype, 'rollbackRule'), AdminPricingController],
            ['POST /dashboard/admin/pricing-demand/recommendations/:id/apply', methodHandler(DashboardController.prototype, 'applyPricingRecommendation'), DashboardController],
            ['POST /dashboard/admin/pricing-demand/recommendations/:id/dismiss', methodHandler(DashboardController.prototype, 'dismissPricingRecommendation'), DashboardController],
            ['POST /dashboard/admin/pricing-demand/rules/:id/rollback', methodHandler(DashboardController.prototype, 'rollbackPricingRule'), DashboardController],
        ] as const)('permits Admin with verified MFA (mfaVerified=true) on %s', (_label, handler, ctrlClass) => {
            const ctx = createContext(handler, ctrlClass, adminMfaUser);
            expect(rolesGuard.canActivate(ctx)).toBe(true);
            expect(mfaGuard.canActivate(ctx)).toBe(true);
        });
    });

    describe('4. Grounded DB Metrics Without Fabricated Constants', () => {
        it('returns 0 forecast range when database has no reservations', async () => {
            const dataSource = {
                query: vi.fn().mockImplementation((sql: string) => {
                    if (sql.includes('FROM vehicles')) return Promise.resolve([]);
                    if (sql.includes('FROM rental_locations')) return Promise.resolve([{ cnt: 2 }]);
                    return Promise.resolve([]);
                }),
            };
            const service = new PricingDemandIntelligenceService(dataSource as never, { updateVehicle: vi.fn() } as never);
            const overview = await service.getPricingDemandOverview();

            expect(overview.dataReadiness.historicalBookingsCount).toBe(0);
            expect(overview.dataReadiness.historicalDaysObserved).toBe(0);
            for (const fc of overview.forecasts) {
                expect(fc.predictedBookingVolume).toBe(0);
                expect(fc.predictedRange.min).toBe(0);
                expect(fc.predictedRange.max).toBe(0);
            }
            expect(overview.seasonality.historicalSampleWarning).toContain('0 calendar days');
        });

        it('computes category demand and revenue shares from real database rows', async () => {
            const dataSource = {
                query: vi.fn().mockImplementation((sql: string) => {
                    if (sql.includes('FROM vehicles')) {
                        return Promise.resolve([
                            {
                                id: 'v-hyper',
                                license_plate: 'LUX-CHIRON-99',
                                daily_price: '20000.00',
                                status: 'active',
                                manufacture_year: 2025,
                                model_name: 'Chiron',
                                brand_name: 'Bugatti',
                                category_id: 'c-1',
                                category_name: 'Hypercar',
                            },
                            {
                                id: 'v-suv-1',
                                license_plate: 'LUX-URUS-1',
                                daily_price: '1500.00',
                                status: 'active',
                                manufacture_year: 2025,
                                model_name: 'Urus',
                                brand_name: 'Lamborghini',
                                category_id: 'c-2',
                                category_name: 'Luxury SUV',
                            },
                            {
                                id: 'v-suv-2',
                                license_plate: 'LUX-URUS-2',
                                daily_price: '1500.00',
                                status: 'active',
                                manufacture_year: 2025,
                                model_name: 'Urus',
                                brand_name: 'Lamborghini',
                                category_id: 'c-2',
                                category_name: 'Luxury SUV',
                            },
                        ]);
                    }
                    if (sql.includes('FROM reservations')) {
                        return Promise.resolve([
                            {
                                id: 'r-1',
                                reservation_number: 'RES-1',
                                vehicle_id: 'v-hyper',
                                pickup_at: new Date('2026-10-01T10:00:00Z'),
                                return_at: new Date('2026-10-03T10:00:00Z'),
                                rental_days: 2,
                                daily_price: '20000.00',
                                total_amount: '40000.00',
                                status: 'completed',
                                created_at: new Date('2026-09-20T10:00:00Z'),
                            },
                            {
                                id: 'r-2',
                                reservation_number: 'RES-2',
                                vehicle_id: 'v-suv-1',
                                pickup_at: new Date('2026-10-10T10:00:00Z'),
                                return_at: new Date('2026-10-12T10:00:00Z'),
                                rental_days: 2,
                                daily_price: '5000.00',
                                total_amount: '10000.00',
                                status: 'completed',
                                created_at: new Date('2026-10-10T10:00:00Z'),
                            },
                        ]);
                    }
                    if (sql.includes('FROM rental_locations')) return Promise.resolve([{ cnt: 1 }]);
                    return Promise.resolve([]);
                }),
            };
            const service = new PricingDemandIntelligenceService(dataSource as never, { updateVehicle: vi.fn() } as never);
            const overview = await service.getPricingDemandOverview();

            const hyperRec = overview.recommendations.find((r) => r.category === 'Hypercar');
            const suvRec = overview.recommendations.find((r) => r.category === 'Luxury SUV');

            // 1/2 bookings = 50%, 40000/50000 revenue = 80% (not hardcoded 26.7% / 68%)
            expect(hyperRec?.evidence).toContain('50%');
            expect(hyperRec?.evidence).toContain('80%');
            expect(hyperRec?.evidence).not.toContain('68%');

            // 1 booking across 2 SUV units = 50% turnover rate (not hardcoded 7 of 8 / 12.5%)
            expect(suvRec?.evidence).toContain('1 booking across 2 active units');
            expect(suvRec?.evidence).toContain('50%');
            expect(suvRec?.evidence).not.toContain('7 of 8');
        });
    });
});
