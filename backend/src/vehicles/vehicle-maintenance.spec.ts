import {
    BadRequestException,
    ConflictException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { UserRole } from '../users/entities/user.entity.js';
import { VehicleStatus } from './entities/vehicle.entity.js';
import { VehiclesController } from './vehicles.controller.js';
import { VehiclesService } from './vehicles.service.js';

describe('Mini Maintenance Management — Manual Vehicle Maintenance', () => {
    const vehicleId = '844f84bf-60a6-4762-a9ea-ba99f8198a6d';
    const adminId = '99999999-9999-4999-8999-999999999999';
    const licensePlate = 'LC-0001';

    let service: VehiclesService;
    let mockQuery: ReturnType<typeof vi.fn>;
    let mockManager: {
        query: ReturnType<typeof vi.fn>;
        transaction: ReturnType<typeof vi.fn>;
    };
    let mockVehiclesRepo: {
        findOne: ReturnType<typeof vi.fn>;
        save: ReturnType<typeof vi.fn>;
        manager: typeof mockManager;
    };

    beforeEach(() => {
        mockQuery = vi.fn();
        mockManager = {
            query: mockQuery,
            transaction: vi.fn(async (cb: (mgr: typeof mockManager) => Promise<unknown>) =>
                cb(mockManager),
            ),
        };
        mockVehiclesRepo = {
            findOne: vi.fn(),
            save: vi.fn(),
            manager: mockManager,
        };

        service = new VehiclesService(
            {} as never,
            {} as never,
            {} as never,
            mockVehiclesRepo as never,
            {} as never,
            {} as never,
        );
    });

    it('1. Enter maintenance: transitions vehicle to maintenance atomically and records audit log', async () => {
        const auditCalls: unknown[][] = [];

        mockQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
            if (sql.includes('CREATE TABLE') || sql.includes('CREATE UNIQUE INDEX') || sql.includes('CREATE INDEX')) {
                return [];
            }
            if (sql.includes('FROM vehicles') && sql.includes('FOR UPDATE')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.ACTIVE }];
            }
            if (sql.includes('FROM vehicle_maintenance_logs') && sql.includes('FOR UPDATE')) {
                return [];
            }
            if (sql.includes('UPDATE vehicles')) {
                return [];
            }
            if (sql.includes('INSERT INTO vehicle_maintenance_logs')) {
                return [
                    {
                        id: 'maint-1',
                        vehicleId,
                        reason: 'Brake & Tire Check',
                        startedAt: new Date('2026-11-15T10:00:00.000Z'),
                        startedBy: adminId,
                        endedAt: null,
                        endedBy: null,
                        repairsConfirmed: false,
                        safetyChecksConfirmed: false,
                    },
                ];
            }
            if (sql.includes('INSERT INTO audit_logs')) {
                auditCalls.push(params ?? []);
                return [];
            }
            if (sql.includes('FROM reservations r')) {
                return [];
            }
            return [];
        });

        const result = await service.startMaintenance(
            vehicleId,
            { reason: 'Brake & Tire Check', notes: 'Front pads replacement' },
            adminId,
        );

        expect(result.status).toBe(VehicleStatus.MAINTENANCE);
        expect(result.maintenance.reason).toBe('Brake & Tire Check');
        expect(result.maintenance.startedBy).toBe(adminId);
        expect(result.warning).toBeNull();
        expect(auditCalls.length).toBe(1);
        expect(auditCalls[0][1]).toBe('VEHICLE_MAINTENANCE_STARTED');

        // Reject starting maintenance if an active rental or checked-out reservation exists
        mockQuery.mockImplementation(async (sql: string) => {
            if (sql.includes('FROM vehicles') && sql.includes('FOR UPDATE')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.ACTIVE }];
            }
            if (sql.includes("r.status = 'active_rental'")) {
                return [{ id: 'active-rental-1' }];
            }
            return [];
        });

        await expect(
            service.startMaintenance(vehicleId, { reason: 'Periodic Service' }, adminId),
        ).rejects.toThrow('Cannot put this vehicle into maintenance while it has an active rental.');
    });

    it('2. Reservation blocked: rejects new overlapping reservations while vehicle is in maintenance', async () => {
        const availabilityService = new AvailabilityService(
            {
                query: vi.fn().mockResolvedValue([{ id: vehicleId, status: VehicleStatus.MAINTENANCE }]),
            } as never,
            {
                assignedAgencyForVehicle: vi.fn().mockResolvedValue({
                    id: '11111111-1111-4111-8111-111111111111',
                    code: 'BUD-01',
                    name: 'Budapest Flagship',
                    category: 'flagship',
                    city: 'Budapest',
                    country: 'Hungary',
                    address: 'Andrássy út 10',
                    timezone: 'Europe/Budapest',
                    opensAt: '08:00',
                    closesAt: '20:00',
                    turnaroundMinutes: 60,
                }),
            } as never,
        );

        const checkResult = await availabilityService.check({
            vehicleId,
            pickupAt: '2026-12-01T10:00:00.000Z',
            returnAt: '2026-12-03T16:00:00.000Z',
        });

        expect(checkResult.available).toBe(false);
        expect(checkResult.reason).toBe('vehicle_inactive');
    });

    it('3. Existing reservation warning: warns about affected reservations and never cancels them automatically', async () => {
        const executedSql: string[] = [];

        mockQuery.mockImplementation(async (sql: string) => {
            executedSql.push(sql);
            if (sql.includes('FROM vehicles') && sql.includes('FOR UPDATE')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.ACTIVE }];
            }
            if (sql.includes('FROM vehicle_maintenance_logs') && sql.includes('FOR UPDATE')) {
                return [];
            }
            if (sql.includes('INSERT INTO vehicle_maintenance_logs')) {
                return [
                    {
                        id: 'maint-2',
                        vehicleId,
                        reason: 'Custom engine diagnostic',
                        startedAt: new Date('2026-11-15T10:00:00.000Z'),
                        startedBy: adminId,
                        endedAt: null,
                        endedBy: null,
                        repairsConfirmed: false,
                        safetyChecksConfirmed: false,
                    },
                ];
            }
            if (sql.includes("r.status = 'active_rental'")) {
                return [];
            }
            if (sql.includes('FROM reservations r')) {
                return [
                    {
                        id: 'res-existing-1',
                        pickupAt: new Date('2026-11-20T09:00:00.000Z'),
                        returnAt: new Date('2026-11-22T18:00:00.000Z'),
                        status: 'confirmed',
                        customerName: 'Jean Dupont',
                        customerEmail: 'jean@example.com',
                    },
                ];
            }
            return [];
        });

        const result = await service.startMaintenance(
            vehicleId,
            { reason: 'Custom engine diagnostic' },
            adminId,
        );

        expect(result.affectedReservations).toHaveLength(1);
        expect(result.affectedReservations[0].id).toBe('res-existing-1');
        expect(result.affectedReservations[0].status).toBe('confirmed');
        expect(result.warning).toContain('1 existing reservation(s) are affected');
        expect(
            executedSql.some((q) => /UPDATE\s+reservations/i.test(q) || /DELETE\s+FROM\s+reservations/i.test(q)),
        ).toBe(false);
    });

    it('4. Finish and safe release: requires confirmations and restores availability ONLY if no other block exists', async () => {
        await expect(
            service.finishMaintenance(
                vehicleId,
                { repairsConfirmed: true, safetyChecksConfirmed: false },
                adminId,
            ),
        ).rejects.toThrow(BadRequestException);

        // Also block raw updateVehicle bypass into or out of maintenance
        mockVehiclesRepo.findOne.mockResolvedValueOnce({
            id: vehicleId,
            licensePlate,
            status: VehicleStatus.ACTIVE,
            mileageKm: 1000,
        });
        await expect(
            service.updateVehicle(licensePlate, { status: VehicleStatus.MAINTENANCE }),
        ).rejects.toThrow(ConflictException);

        mockVehiclesRepo.findOne.mockResolvedValue({
            id: vehicleId,
            licensePlate,
            status: VehicleStatus.MAINTENANCE,
            mileageKm: 1000,
        });
        await expect(
            service.updateVehicle(licensePlate, { status: VehicleStatus.ACTIVE }),
        ).rejects.toThrow(ConflictException);
        await expect(
            service.updateVehicle(licensePlate, { status: VehicleStatus.INACTIVE }),
        ).rejects.toThrow(ConflictException);

        // Case 4A: Another block exists (e.g., active unavailability block) -> stays in maintenance
        mockQuery.mockImplementation(async (sql: string) => {
            if (sql.includes('FROM vehicles') && sql.includes('FOR UPDATE')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.MAINTENANCE }];
            }
            if (sql.includes('UPDATE vehicle_maintenance_logs')) {
                return [
                    {
                        id: 'maint-3',
                        vehicleId,
                        reason: 'Periodic Service',
                        startedAt: new Date('2026-11-15T10:00:00.000Z'),
                        startedBy: adminId,
                        endedAt: new Date('2026-11-15T12:00:00.000Z'),
                        endedBy: adminId,
                        repairsConfirmed: true,
                        safetyChecksConfirmed: true,
                    },
                ];
            }
            if (sql.includes('FROM vehicle_unavailability')) {
                return [{ id: 'unavail-block-1' }];
            }
            if (sql.includes('to_regclass')) {
                return [{ present: true }];
            }
            if (sql.includes('FROM incidents i')) {
                return [{ id: 'inc-block-1' }];
            }
            return [];
        });

        const blockedRelease = await service.finishMaintenance(
            vehicleId,
            { repairsConfirmed: true, safetyChecksConfirmed: true },
            adminId,
        );
        expect(blockedRelease.restored).toBe(false);
        expect(blockedRelease.status).toBe(VehicleStatus.MAINTENANCE);
        expect(blockedRelease.blockingReasons).toContain('active_unavailability_block');
        expect(blockedRelease.blockingReasons).toContain('active_incident_handover_block');

        // Case 4B: No other block exists -> restores status to 'active'
        // The optional incidents tables are absent here: they must never be
        // queried, or PostgreSQL would abort the whole transaction.
        mockQuery.mockClear();
        mockQuery.mockImplementation(async (sql: string) => {
            if (sql.includes('FROM vehicles') && sql.includes('FOR UPDATE')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.MAINTENANCE }];
            }
            if (sql.includes('UPDATE vehicle_maintenance_logs')) {
                return [
                    {
                        id: 'maint-4',
                        vehicleId,
                        reason: 'Safety Inspection',
                        startedAt: new Date('2026-11-15T10:00:00.000Z'),
                        startedBy: adminId,
                        endedAt: new Date('2026-11-15T13:00:00.000Z'),
                        endedBy: adminId,
                        repairsConfirmed: true,
                        safetyChecksConfirmed: true,
                    },
                ];
            }
            return [];
        });

        const safeRelease = await service.finishMaintenance(
            vehicleId,
            { repairsConfirmed: true, safetyChecksConfirmed: true },
            adminId,
        );
        expect(safeRelease.restored).toBe(true);
        expect(safeRelease.status).toBe(VehicleStatus.ACTIVE);
        expect(
            mockQuery.mock.calls.some(([sql]) => String(sql).includes('FROM incidents')),
        ).toBe(false);
        expect(safeRelease.blockingReasons).toHaveLength(0);
    });

    it('5. History and permissions: preserves maintenance history and enforces ADMIN role on endpoints', async () => {
        mockQuery.mockImplementation(async (sql: string) => {
            if (sql.includes('SELECT id, license_plate')) {
                return [{ id: vehicleId, licensePlate, status: VehicleStatus.ACTIVE }];
            }
            if (sql.includes('FROM vehicle_maintenance_logs m')) {
                return [
                    {
                        id: 'maint-hist-1',
                        vehicleId,
                        reason: 'Periodic Service',
                        startedAt: new Date('2026-11-14T08:00:00.000Z'),
                        startedBy: adminId,
                        startedByName: 'Master Admin',
                        endedAt: new Date('2026-11-14T16:00:00.000Z'),
                        endedBy: adminId,
                        endedByName: 'Master Admin',
                        repairsConfirmed: true,
                        safetyChecksConfirmed: true,
                    },
                ];
            }
            return [];
        });

        const summary = await service.getMaintenanceSummary(vehicleId);
        expect(summary.history).toHaveLength(1);
        expect(summary.history[0].reason).toBe('Periodic Service');
        expect(summary.history[0].startedByName).toBe('Master Admin');
        expect(summary.history[0].endedByName).toBe('Master Admin');
        expect(summary.history[0].repairsConfirmed).toBe(true);
        expect(summary.history[0].safetyChecksConfirmed).toBe(true);

        // Verify ADMIN role metadata on controller endpoints
        const getHandler = (key: keyof VehiclesController) =>
            Object.getOwnPropertyDescriptor(VehiclesController.prototype, key)?.value as object;
        const startRoles = Reflect.getMetadata(
            ROLES_KEY,
            getHandler('startVehicleMaintenance'),
        );
        const finishRoles = Reflect.getMetadata(
            ROLES_KEY,
            getHandler('finishVehicleMaintenance'),
        );
        const getRoles = Reflect.getMetadata(
            ROLES_KEY,
            getHandler('getVehicleMaintenance'),
        );
        const overviewRoles = Reflect.getMetadata(
            ROLES_KEY,
            getHandler('getMaintenanceOverview'),
        );

        expect(startRoles).toEqual([UserRole.ADMIN]);
        expect(finishRoles).toEqual([UserRole.ADMIN]);
        expect(getRoles).toEqual([UserRole.ADMIN]);
        expect(overviewRoles).toEqual([UserRole.ADMIN]);
    });

    it('6. Overview & legacy maintenance: distinguishes manual vs legacy maintenance and return-prep blocks', async () => {
        mockQuery.mockImplementation(async (sql: string) => {
            if (sql.includes('FROM vehicle_preparations')) {
                return [{ vehicleId: 'veh-legacy-1' }];
            }
            if (sql.includes('WHERE v.status = \'maintenance\'')) {
                return [
                    {
                        id: vehicleId,
                        licensePlate: 'LC-0001',
                        vin: 'VIN0001',
                        manufactureYear: 2025,
                        status: VehicleStatus.MAINTENANCE,
                        modelName: '911 GT3',
                        brandName: 'Porsche',
                        imageUrl: '/vehicles/lc-0001.png',
                        maintenanceId: 'maint-active-1',
                        maintenanceReason: 'Brakes',
                        maintenanceNotes: 'Ceramic rotor inspection',
                        startedAt: new Date('2026-11-15T09:00:00.000Z'),
                        startedBy: adminId,
                        startedByName: 'Master Admin',
                        affectedReservationsCount: 2,
                        hasUnavailabilityBlock: false,
                        hasActiveRental: false,
                    },
                    {
                        id: 'veh-legacy-1',
                        licensePlate: 'LC-0002',
                        vin: 'VIN0002',
                        manufactureYear: 2024,
                        status: VehicleStatus.MAINTENANCE,
                        modelName: 'SF90',
                        brandName: 'Ferrari',
                        imageUrl: null,
                        maintenanceId: null,
                        maintenanceReason: null,
                        maintenanceNotes: null,
                        startedAt: null,
                        startedBy: null,
                        startedByName: null,
                        affectedReservationsCount: 0,
                        hasUnavailabilityBlock: false,
                        hasActiveRental: false,
                    },
                ];
            }
            if (sql.includes('SELECT COUNT(*)::int AS "completedCount"')) {
                return [{ completedCount: 4 }];
            }
            if (sql.includes('WHERE ml.ended_at IS NOT NULL')) {
                return [];
            }
            return [];
        });

        const overview = await service.getMaintenanceOverview();
        expect(overview.stats.inMaintenance).toBe(1);
        expect(overview.stats.affectedReservations).toBe(2);
        expect(overview.stats.completed).toBe(4);
        expect(overview.stats.needsReview).toBe(1);
        expect(overview.activeVehicles).toHaveLength(1);
        expect(overview.activeVehicles[0].isManual).toBe(true);
        expect(overview.activeVehicles[0].activeMaintenance?.reason).toBe('Brakes');
        expect(overview.needsReviewVehicles).toHaveLength(1);
        expect(overview.needsReviewVehicles[0].isManual).toBe(false);
        expect(overview.needsReviewVehicles[0].activeMaintenance).toBeNull();
        expect(overview.needsReviewVehicles[0].otherActiveBlocks).toContain('active_return_preparation');
    });
});
