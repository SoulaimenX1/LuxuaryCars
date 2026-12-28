import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type {
    FinishMaintenanceDto,
    StartMaintenanceDto,
} from './dto/maintenance.dto.js';
import { extractQueryRows } from '../auth/mfa/admin-step-up.service.js';
import { VehicleStatus } from './entities/vehicle.entity.js';
import {
    buildLocalPhotoLookup,
    resolveLocalPhotoUrl,
} from './vehicle-media.queries.js';

/** Per-service-instance flag tracking whether maintenance schema DDL already ran. */
export interface MaintenanceSchemaState {
    ready: boolean;
}

type QueryExecutor = {
    query: (sql: string, parameters?: unknown[]) => Promise<unknown>;
};

async function ensureMaintenanceSchema(
    executor: QueryExecutor,
    state: MaintenanceSchemaState,
): Promise<void> {
    if (state.ready) {
        return;
    }

    const readyRows = (await executor.query(`
        SELECT
            to_regclass('public.vehicle_maintenance_logs') IS NOT NULL
            AND EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'vehicle_maintenance_logs'
                  AND column_name = 'completion_notes'
            ) AS ready
    `)) as Array<{ ready?: boolean }>;
    if (readyRows?.[0]?.ready) {
        state.ready = true;
        return;
    }

    await executor.query(`
        CREATE TABLE IF NOT EXISTS vehicle_maintenance_logs (
            id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            vehicle_id              uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            reason                  varchar(200) NOT NULL,
            notes                   text,
            completion_notes        text,
            started_at              timestamptz NOT NULL DEFAULT now(),
            started_by              uuid REFERENCES users(id) ON DELETE SET NULL,
            ended_at                timestamptz,
            ended_by                uuid REFERENCES users(id) ON DELETE SET NULL,
            repairs_confirmed       boolean NOT NULL DEFAULT false,
            safety_checks_confirmed boolean NOT NULL DEFAULT false
        )
    `);

    await executor.query(`
        ALTER TABLE vehicle_maintenance_logs
            ADD COLUMN IF NOT EXISTS notes text,
            ADD COLUMN IF NOT EXISTS completion_notes text
    `);

    await executor.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_maintenance_active
            ON vehicle_maintenance_logs (vehicle_id)
            WHERE ended_at IS NULL
    `);

    await executor.query(`
        CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_vehicle_history
            ON vehicle_maintenance_logs (vehicle_id, started_at DESC)
    `);

    state.ready = true;
}

async function findAffectedReservations(
    executor: QueryExecutor,
    vehicleId: string,
): Promise<
    Array<{
        id: string;
        pickupAt: string;
        returnAt: string;
        status: string;
        customerName: string;
        customerEmail: string | null;
    }>
> {
    const rows = (await executor.query(
        `SELECT r.id,
                r.pickup_at AS "pickupAt",
                r.return_at AS "returnAt",
                r.status,
                COALESCE(NULLIF(btrim(concat(u.first_name, ' ', u.last_name)), ''), u.email, 'Customer') AS "customerName",
                u.email AS "customerEmail"
           FROM reservations r
           LEFT JOIN users u ON u.id = r.customer_id
          WHERE r.vehicle_id = $1
            AND r.return_at > now()
            AND (
                r.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental')
                OR (
                    r.status = 'converted'
                    AND EXISTS (
                        SELECT 1
                          FROM rentals rt
                         WHERE rt.reservation_id = r.id
                           AND rt.status = 'active'
                    )
                )
            )
          ORDER BY r.pickup_at ASC`,
        [vehicleId],
    )) as Array<{
        id: string;
        pickupAt: Date | string;
        returnAt: Date | string;
        status: string;
        customerName: string;
        customerEmail: string | null;
    }>;

    return rows.map((r) => ({
        id: r.id,
        pickupAt: r.pickupAt instanceof Date ? r.pickupAt.toISOString() : String(r.pickupAt),
        returnAt: r.returnAt instanceof Date ? r.returnAt.toISOString() : String(r.returnAt),
        status: r.status,
        customerName: r.customerName,
        customerEmail: r.customerEmail ?? null,
    }));
}

/**
 * A preparation can only be released while its rental is 'returned'. Once the
 * rental is closed, a leftover preparation row can never be released, so it
 * must not keep the vehicle blocked.
 */
const PREPARATION_STILL_OPEN = `NOT EXISTS (
                    SELECT 1 FROM rentals l
                     WHERE l.reservation_id = p.reservation_id
                       AND l.status = 'closed'
                )`;

/**
 * Check that optional tables exist BEFORE querying them. Inside a transaction,
 * a query on a missing table aborts the whole transaction in PostgreSQL, even
 * when the error is caught, so try/catch alone is not enough.
 */
async function tablesExist(
    executor: QueryExecutor,
    tables: string[],
): Promise<boolean> {
    const rows = extractQueryRows<{ present: boolean }>(
        await executor.query(
            `SELECT bool_and(to_regclass('public.' || t) IS NOT NULL) AS present
               FROM unnest($1::text[]) AS t`,
            [tables],
        ),
    );
    return rows[0]?.present === true;
}

async function detectOtherActiveBlocks(
    executor: QueryExecutor,
    vehicleId: string,
): Promise<string[]> {
    const blocks: string[] = [];

    const unavailRows = (await executor.query(
        `SELECT id
           FROM vehicle_unavailability
          WHERE vehicle_id = $1
            AND starts_at <= now()
            AND ends_at > now()
          LIMIT 1`,
        [vehicleId],
    )) as Array<{ id: string }>;

    if (unavailRows.length > 0) {
        blocks.push('active_unavailability_block');
    }

    const rentalRows = (await executor.query(
        `SELECT r.id
           FROM reservations r
           LEFT JOIN rentals rt ON rt.reservation_id = r.id
          WHERE r.vehicle_id = $1
            AND (r.status = 'active_rental' OR rt.status = 'active')
          LIMIT 1`,
        [vehicleId],
    )) as Array<{ id: string }>;

    if (rentalRows.length > 0) {
        blocks.push('active_rental_in_progress');
    }

    // Optional table from patch 027; ignore if absent.
    if (await tablesExist(executor, ['vehicle_preparations'])) {
        const prepRows = (await executor.query(
            `SELECT p.id
               FROM vehicle_preparations p
              WHERE p.vehicle_id = $1
                AND p.status NOT IN ('ready_for_service', 'cancelled')
                AND ${PREPARATION_STILL_OPEN}
              LIMIT 1`,
            [vehicleId],
        )) as Array<{ id: string }>;

        if (prepRows.length > 0) {
            blocks.push('active_return_preparation');
        }
    }

    // Optional incidents tables; ignore if absent.
    if (await tablesExist(executor, ['incidents', 'incident_vehicle_actions'])) {
        const incidentRows = (await executor.query(
            `SELECT i.id
               FROM incidents i
               INNER JOIN incident_vehicle_actions iva ON iva.incident_id = i.id
              WHERE i.vehicle_id = $1
                AND i.status NOT IN ('resolved', 'closed', 'rejected')
                AND iva.action = 'block_handover'
              LIMIT 1`,
            [vehicleId],
        )) as Array<{ id: string }>;

        if (incidentRows.length > 0) {
            blocks.push('active_incident_handover_block');
        }
    }

    return blocks;
}

/** Return fleet-wide maintenance overview, active vehicles, review queue, and history. */
export async function getFleetMaintenanceOverview(
    manager: EntityManager,
    state: MaintenanceSchemaState,
) {
    await ensureMaintenanceSchema(manager, state);

    let prepVehicleIds = new Set<string>();
    try {
        const prepRows = (await manager.query(
            `SELECT DISTINCT p.vehicle_id AS "vehicleId"
               FROM vehicle_preparations p
              WHERE p.status NOT IN ('ready_for_service', 'cancelled')
                AND ${PREPARATION_STILL_OPEN}`,
        )) as Array<{ vehicleId: string }>;
        prepVehicleIds = new Set(prepRows.map((r) => r.vehicleId));
    } catch {
        // Optional table from patch 027; ignore if absent.
    }

    let incidentBlockVehicleIds = new Set<string>();
    // Optional incidents tables; ignore if absent.
    if (await tablesExist(manager, ['incidents', 'incident_vehicle_actions'])) {
        const incidentRows = (await manager.query(
            `SELECT DISTINCT i.vehicle_id AS "vehicleId"
               FROM incidents i
               INNER JOIN incident_vehicle_actions iva ON iva.incident_id = i.id
              WHERE i.status NOT IN ('resolved', 'closed', 'rejected')
                AND iva.action = 'block_handover'`,
        )) as Array<{ vehicleId: string }>;
        incidentBlockVehicleIds = new Set(incidentRows.map((r) => r.vehicleId));
    }

    const activeVehicleRows = (await manager.query(
        `SELECT v.id,
                v.license_plate AS "licensePlate",
                v.vin,
                v.manufacture_year AS "manufactureYear",
                v.status,
                m.name AS "modelName",
                b.id AS "brandId",
                b.name AS "brandName",
                b.logo_url AS "brandLogoUrl",
                img.storage_path AS "imageUrl",
                ml.id AS "maintenanceId",
                ml.reason AS "maintenanceReason",
                ml.notes AS "maintenanceNotes",
                ml.started_at AS "startedAt",
                ml.started_by AS "startedBy",
                CASE
                    WHEN ml.id IS NOT NULL THEN COALESCE(NULLIF(btrim(concat(su.first_name, ' ', su.last_name)), ''), su.email, 'Admin')
                    ELSE NULL
                END AS "startedByName",
                (
                    SELECT COUNT(*)::int
                      FROM reservations r
                     WHERE r.vehicle_id = v.id
                       AND r.return_at > now()
                       AND (
                           r.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental')
                           OR (
                               r.status = 'converted'
                               AND EXISTS (
                                   SELECT 1
                                     FROM rentals rt_act
                                    WHERE rt_act.reservation_id = r.id
                                      AND rt_act.status = 'active'
                               )
                           )
                       )
                ) AS "affectedReservationsCount",
                EXISTS (
                    SELECT 1
                      FROM vehicle_unavailability vu
                     WHERE vu.vehicle_id = v.id
                       AND vu.starts_at <= now()
                       AND vu.ends_at > now()
                ) AS "hasUnavailabilityBlock",
                EXISTS (
                    SELECT 1
                      FROM reservations r2
                      LEFT JOIN rentals rt ON rt.reservation_id = r2.id
                     WHERE r2.vehicle_id = v.id
                       AND (r2.status = 'active_rental' OR rt.status = 'active')
                ) AS "hasActiveRental"
           FROM vehicles v
           INNER JOIN vehicle_models m ON m.id = v.model_id
           INNER JOIN brands b ON b.id = m.brand_id
           LEFT JOIN LATERAL (
               SELECT vi.storage_path
                 FROM vehicle_images vi
                WHERE vi.vehicle_id = v.id
                  AND vi.media_type = 'image'
                ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC
                LIMIT 1
           ) img ON true
           LEFT JOIN vehicle_maintenance_logs ml
             ON ml.vehicle_id = v.id
            AND ml.ended_at IS NULL
           LEFT JOIN users su ON su.id = ml.started_by
          WHERE v.status = 'maintenance'
             OR ml.id IS NOT NULL
          ORDER BY COALESCE(ml.started_at, v.updated_at, v.created_at) DESC`,
    )) as Array<{
        id: string;
        licensePlate: string;
        vin: string;
        manufactureYear: number;
        status: VehicleStatus;
        modelName: string;
        brandId: string;
        brandName: string;
        brandLogoUrl: string | null;
        imageUrl: string | null;
        maintenanceId: string | null;
        maintenanceReason: string | null;
        maintenanceNotes: string | null;
        startedAt: Date | string | null;
        startedBy: string | null;
        startedByName: string | null;
        affectedReservationsCount: number;
        hasUnavailabilityBlock: boolean;
        hasActiveRental: boolean;
    }>;

    const { photoDir, matches } = await buildLocalPhotoLookup();

    const allMaintenanceVehicles = await Promise.all(
        activeVehicleRows.map(async (row) => {
            const otherActiveBlocks: string[] = [];
            if (row.hasUnavailabilityBlock) {
                otherActiveBlocks.push('active_unavailability_block');
            }
            if (row.hasActiveRental) {
                otherActiveBlocks.push('active_rental_in_progress');
            }
            if (prepVehicleIds.has(row.id)) {
                otherActiveBlocks.push('active_return_preparation');
            }
            if (incidentBlockVehicleIds.has(row.id)) {
                otherActiveBlocks.push('active_incident_handover_block');
            }

            const resolvedImageUrl = await resolveLocalPhotoUrl(
                photoDir,
                matches,
                row.licensePlate,
                row.imageUrl ?? null,
            );

            return {
                id: row.id,
                licensePlate: row.licensePlate,
                vin: row.vin,
                manufactureYear: Number(row.manufactureYear),
                status: row.status,
                brandId: row.brandId,
                brandName: row.brandName,
                brandLogoUrl: row.brandLogoUrl ?? null,
                modelName: row.modelName,
                imageUrl: resolvedImageUrl,
                isManual: Boolean(row.maintenanceId),
                activeMaintenance: row.maintenanceId
                    ? {
                          id: row.maintenanceId,
                          reason: row.maintenanceReason ?? '',
                          notes: row.maintenanceNotes ?? null,
                          startedAt:
                              row.startedAt instanceof Date
                                  ? row.startedAt.toISOString()
                                  : String(row.startedAt ?? ''),
                          startedBy: row.startedBy,
                          startedByName: row.startedByName ?? 'Admin',
                      }
                    : null,
                affectedReservationsCount: Number(row.affectedReservationsCount ?? 0),
                otherActiveBlocks,
            };
        }),
    );

    const activeVehicles = allMaintenanceVehicles.filter((v) => v.isManual);
    const needsReviewVehicles = allMaintenanceVehicles.filter((v) => !v.isManual);

    const completedCountRows = (await manager.query(
        `SELECT COUNT(*)::int AS "completedCount"
           FROM vehicle_maintenance_logs
          WHERE ended_at IS NOT NULL`,
    )) as Array<{ completedCount: number }>;

    const completedCount = Number(completedCountRows[0]?.completedCount ?? 0);
    const affectedReservationsTotal = activeVehicles.reduce(
        (sum, v) => sum + v.affectedReservationsCount,
        0,
    );

    const historyRows = (await manager.query(
        `SELECT ml.id,
                ml.vehicle_id AS "vehicleId",
                v.license_plate AS "licensePlate",
                v.manufacture_year AS "manufactureYear",
                b.id AS "brandId",
                b.name AS "brandName",
                b.logo_url AS "brandLogoUrl",
                m.name AS "modelName",
                img.storage_path AS "imageUrl",
                ml.reason,
                ml.notes,
                ml.completion_notes AS "completionNotes",
                ml.started_at AS "startedAt",
                ml.started_by AS "startedBy",
                COALESCE(NULLIF(btrim(concat(su.first_name, ' ', su.last_name)), ''), su.email, 'Admin') AS "startedByName",
                ml.ended_at AS "endedAt",
                ml.ended_by AS "endedBy",
                CASE
                    WHEN ml.ended_by IS NOT NULL THEN COALESCE(NULLIF(btrim(concat(eu.first_name, ' ', eu.last_name)), ''), eu.email, 'Admin')
                    ELSE NULL
                END AS "endedByName",
                ml.repairs_confirmed AS "repairsConfirmed",
                ml.safety_checks_confirmed AS "safetyChecksConfirmed"
           FROM vehicle_maintenance_logs ml
           INNER JOIN vehicles v ON v.id = ml.vehicle_id
           INNER JOIN vehicle_models m ON m.id = v.model_id
           INNER JOIN brands b ON b.id = m.brand_id
           LEFT JOIN LATERAL (
               SELECT vi.storage_path
                 FROM vehicle_images vi
                WHERE vi.vehicle_id = v.id
                  AND vi.media_type = 'image'
                ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC
                LIMIT 1
           ) img ON true
           LEFT JOIN users su ON su.id = ml.started_by
           LEFT JOIN users eu ON eu.id = ml.ended_by
          WHERE ml.ended_at IS NOT NULL
          ORDER BY ml.ended_at DESC
          LIMIT 100`,
    )) as Array<{
        id: string;
        vehicleId: string;
        licensePlate: string;
        manufactureYear: number;
        brandId: string;
        brandName: string;
        brandLogoUrl: string | null;
        modelName: string;
        imageUrl: string | null;
        reason: string;
        notes: string | null;
        completionNotes: string | null;
        startedAt: Date | string;
        startedBy: string | null;
        startedByName: string;
        endedAt: Date | string;
        endedBy: string | null;
        endedByName: string | null;
        repairsConfirmed: boolean;
        safetyChecksConfirmed: boolean;
    }>;

    const history = await Promise.all(
        historyRows.map(async (row) => ({
            id: row.id,
            vehicleId: row.vehicleId,
            licensePlate: row.licensePlate,
            manufactureYear: Number(row.manufactureYear),
            brandId: row.brandId,
            brandName: row.brandName,
            brandLogoUrl: row.brandLogoUrl ?? null,
            modelName: row.modelName,
            imageUrl: await resolveLocalPhotoUrl(
                photoDir,
                matches,
                row.licensePlate,
                row.imageUrl ?? null,
            ),
            reason: row.reason,
            notes: row.notes ?? null,
            completionNotes: row.completionNotes ?? null,
            startedAt:
                row.startedAt instanceof Date
                    ? row.startedAt.toISOString()
                    : String(row.startedAt),
            startedBy: row.startedBy,
            startedByName: row.startedByName,
            endedAt:
                row.endedAt instanceof Date
                    ? row.endedAt.toISOString()
                    : String(row.endedAt),
            endedBy: row.endedBy,
            endedByName: row.endedByName,
            repairsConfirmed: Boolean(row.repairsConfirmed),
            safetyChecksConfirmed: Boolean(row.safetyChecksConfirmed),
        })),
    );

    const fleetRows = (await manager.query(
        `SELECT v.id,
                v.license_plate AS "licensePlate",
                v.vin,
                v.manufacture_year AS "manufactureYear",
                v.status,
                b.id AS "brandId",
                b.name AS "brandName",
                b.logo_url AS "brandLogoUrl",
                m.name AS "modelName",
                img.storage_path AS "imageUrl",
                EXISTS (
                    SELECT 1
                      FROM vehicle_maintenance_logs ml
                     WHERE ml.vehicle_id = v.id
                       AND ml.ended_at IS NULL
                ) AS "hasActiveManualMaintenance",
                EXISTS (
                    SELECT 1
                      FROM reservations r
                      LEFT JOIN rentals rt ON rt.reservation_id = r.id
                     WHERE r.vehicle_id = v.id
                       AND (r.status = 'active_rental' OR rt.status = 'active')
                ) AS "hasActiveRental"
           FROM vehicles v
           INNER JOIN vehicle_models m ON m.id = v.model_id
           INNER JOIN brands b ON b.id = m.brand_id
           LEFT JOIN LATERAL (
               SELECT vi.storage_path
                 FROM vehicle_images vi
                WHERE vi.vehicle_id = v.id
                  AND vi.media_type = 'image'
                ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC
                LIMIT 1
           ) img ON true
          ORDER BY b.name ASC, m.name ASC, v.license_plate ASC`,
    )) as Array<{
        id: string;
        licensePlate: string;
        vin: string;
        manufactureYear: number;
        status: VehicleStatus;
        brandId: string;
        brandName: string;
        brandLogoUrl: string | null;
        modelName: string;
        imageUrl: string | null;
        hasActiveManualMaintenance: boolean;
        hasActiveRental: boolean;
    }>;

    const fleetVehicles = await Promise.all(
        fleetRows.map(async (row) => ({
            id: row.id,
            licensePlate: row.licensePlate,
            vin: row.vin,
            manufactureYear: Number(row.manufactureYear),
            status: row.status,
            brandId: row.brandId,
            brandName: row.brandName,
            brandLogoUrl: row.brandLogoUrl ?? null,
            modelName: row.modelName,
            imageUrl: await resolveLocalPhotoUrl(
                photoDir,
                matches,
                row.licensePlate,
                row.imageUrl ?? null,
            ),
            hasActiveManualMaintenance: Boolean(row.hasActiveManualMaintenance),
            hasActiveRental: Boolean(row.hasActiveRental),
        })),
    );

    return {
        stats: {
            inMaintenance: activeVehicles.length,
            affectedReservations: affectedReservationsTotal,
            completed: completedCount,
            needsReview: needsReviewVehicles.length,
        },
        activeVehicles,
        needsReviewVehicles,
        history,
        fleetVehicles,
    };
}

/** Return maintenance history, current status, and affected reservations for one vehicle. */
export async function getVehicleMaintenanceSummary(
    manager: EntityManager,
    state: MaintenanceSchemaState,
    vehicleId: string,
) {
    await ensureMaintenanceSchema(manager, state);

    const vehicleRows = (await manager.query(
        `SELECT id, license_plate AS "licensePlate", status
           FROM vehicles
          WHERE id = $1`,
        [vehicleId],
    )) as Array<{ id: string; licensePlate: string; status: VehicleStatus }>;

    if (vehicleRows.length === 0) {
        throw new NotFoundException('Vehicle not found');
    }

    const vehicle = vehicleRows[0];

    const historyRows = (await manager.query(
        `SELECT m.id,
                m.vehicle_id AS "vehicleId",
                m.reason,
                m.notes,
                m.completion_notes AS "completionNotes",
                m.started_at AS "startedAt",
                m.started_by AS "startedBy",
                COALESCE(NULLIF(btrim(concat(su.first_name, ' ', su.last_name)), ''), su.email, 'Admin') AS "startedByName",
                m.ended_at AS "endedAt",
                m.ended_by AS "endedBy",
                CASE
                    WHEN m.ended_by IS NOT NULL THEN COALESCE(NULLIF(btrim(concat(eu.first_name, ' ', eu.last_name)), ''), eu.email, 'Admin')
                    ELSE NULL
                END AS "endedByName",
                m.repairs_confirmed AS "repairsConfirmed",
                m.safety_checks_confirmed AS "safetyChecksConfirmed"
           FROM vehicle_maintenance_logs m
           LEFT JOIN users su ON su.id = m.started_by
           LEFT JOIN users eu ON eu.id = m.ended_by
          WHERE m.vehicle_id = $1
          ORDER BY m.started_at DESC
          LIMIT 20`,
        [vehicleId],
    )) as Array<{
        id: string;
        vehicleId: string;
        reason: string;
        notes?: string | null;
        completionNotes?: string | null;
        startedAt: Date | string;
        startedBy: string | null;
        startedByName: string;
        endedAt: Date | string | null;
        endedBy: string | null;
        endedByName: string | null;
        repairsConfirmed: boolean;
        safetyChecksConfirmed: boolean;
    }>;

    const history = historyRows.map((row) => ({
        id: row.id,
        vehicleId: row.vehicleId,
        reason: row.reason,
        notes: row.notes ?? null,
        completionNotes: row.completionNotes ?? null,
        startedAt: row.startedAt instanceof Date ? row.startedAt.toISOString() : String(row.startedAt),
        startedBy: row.startedBy,
        startedByName: row.startedByName,
        endedAt: row.endedAt
            ? row.endedAt instanceof Date
                ? row.endedAt.toISOString()
                : String(row.endedAt)
            : null,
        endedBy: row.endedBy,
        endedByName: row.endedByName,
        repairsConfirmed: Boolean(row.repairsConfirmed),
        safetyChecksConfirmed: Boolean(row.safetyChecksConfirmed),
    }));

    const activeMaintenance = history.find((item) => item.endedAt === null) ?? null;
    const affectedReservations = await findAffectedReservations(manager, vehicleId);
    const otherActiveBlocks = await detectOtherActiveBlocks(manager, vehicleId);

    return {
        vehicleId: vehicle.id,
        licensePlate: vehicle.licensePlate,
        status: vehicle.status,
        activeMaintenance,
        affectedReservations,
        otherActiveBlocks,
        history,
    };
}

/** Place a vehicle into manual maintenance atomically while preserving existing reservations. */
export async function startVehicleMaintenance(
    manager: EntityManager,
    state: MaintenanceSchemaState,
    vehicleId: string,
    dto: StartMaintenanceDto,
    adminId: string,
) {
    const reason = dto.reason?.trim() ?? '';
    if (reason.length < 3 || reason.length > 200) {
        throw new BadRequestException(
            'Maintenance reason must be between 3 and 200 characters',
        );
    }
    const notes = dto.notes?.trim() ? dto.notes.trim().slice(0, 1000) : null;

    await ensureMaintenanceSchema(manager, state);

    return manager.transaction(async (txManager) => {
        const vehicleRows = (await txManager.query(
            `SELECT id, license_plate AS "licensePlate", status
               FROM vehicles
              WHERE id = $1
                FOR UPDATE`,
            [vehicleId],
        )) as Array<{ id: string; licensePlate: string; status: VehicleStatus }>;

        if (vehicleRows.length === 0) {
            throw new NotFoundException('Vehicle not found');
        }

        const vehicle = vehicleRows[0];

        if (vehicle.status === VehicleStatus.RETIRED) {
            throw new ConflictException(
                'Retired vehicles cannot be placed in maintenance',
            );
        }

        const activeRentalRows = (await txManager.query(
            `SELECT r.id
               FROM reservations r
               LEFT JOIN rentals rt ON rt.reservation_id = r.id
              WHERE r.vehicle_id = $1
                AND (r.status = 'active_rental' OR rt.status = 'active')
              LIMIT 1`,
            [vehicleId],
        )) as Array<{ id: string }>;

        if (activeRentalRows.length > 0) {
            throw new ConflictException(
                'Cannot put this vehicle into maintenance while it has an active rental.',
            );
        }

        const activeRows = (await txManager.query(
            `SELECT id
               FROM vehicle_maintenance_logs
              WHERE vehicle_id = $1
                AND ended_at IS NULL
                FOR UPDATE`,
            [vehicleId],
        )) as Array<{ id: string }>;

        if (activeRows.length > 0) {
            throw new ConflictException('Vehicle is already in manual maintenance');
        }

        await txManager.query(
            `UPDATE vehicles
                SET status = $2,
                    updated_at = now()
              WHERE id = $1`,
            [vehicleId, VehicleStatus.MAINTENANCE],
        );

        const insertedLogs = (await txManager.query(
            `INSERT INTO vehicle_maintenance_logs (
                vehicle_id,
                reason,
                notes,
                started_at,
                started_by
            ) VALUES ($1, $2, $3, now(), $4)
            RETURNING id,
                      vehicle_id AS "vehicleId",
                      reason,
                      notes,
                      completion_notes AS "completionNotes",
                      started_at AS "startedAt",
                      started_by AS "startedBy",
                      ended_at AS "endedAt",
                      ended_by AS "endedBy",
                      repairs_confirmed AS "repairsConfirmed",
                      safety_checks_confirmed AS "safetyChecksConfirmed"`,
            [vehicleId, reason, notes, adminId],
        )) as Array<{
            id: string;
            vehicleId: string;
            reason: string;
            notes?: string | null;
            completionNotes?: string | null;
            startedAt: Date | string;
            startedBy: string | null;
            endedAt: Date | string | null;
            endedBy: string | null;
            repairsConfirmed: boolean;
            safetyChecksConfirmed: boolean;
        }>;

        const log = insertedLogs[0];

        await txManager.query(
            `INSERT INTO audit_logs (
                actor_id,
                action,
                entity_type,
                entity_id,
                old_values,
                new_values
            ) VALUES ($1, $2, 'vehicle', $3, $4::jsonb, $5::jsonb)`,
            [
                adminId,
                'VEHICLE_MAINTENANCE_STARTED',
                vehicleId,
                JSON.stringify({ status: vehicle.status }),
                JSON.stringify({
                    status: VehicleStatus.MAINTENANCE,
                    maintenanceId: log.id,
                    reason,
                    notes,
                }),
            ],
        );

        const affectedReservations = await findAffectedReservations(
            txManager,
            vehicleId,
        );

        return {
            vehicleId: vehicle.id,
            licensePlate: vehicle.licensePlate,
            status: VehicleStatus.MAINTENANCE,
            maintenance: {
                ...log,
                notes: log.notes ?? null,
                completionNotes: log.completionNotes ?? null,
                startedAt:
                    log.startedAt instanceof Date
                        ? log.startedAt.toISOString()
                        : String(log.startedAt),
                endedAt: null,
            },
            affectedReservations,
            warning:
                affectedReservations.length > 0
                    ? `${affectedReservations.length} existing reservation(s) are affected and remain preserved (never auto-cancelled).`
                    : null,
        };
    });
}

/** Close active manual maintenance and restore the vehicle to active when unblocked. */
export async function finishVehicleMaintenance(
    manager: EntityManager,
    state: MaintenanceSchemaState,
    vehicleId: string,
    dto: FinishMaintenanceDto,
    adminId: string,
) {
    if (dto.repairsConfirmed !== true || dto.safetyChecksConfirmed !== true) {
        throw new BadRequestException(
            'Both repairs and safety checks must be confirmed to finish maintenance',
        );
    }
    const completionNotes = dto.completionNotes?.trim()
        ? dto.completionNotes.trim().slice(0, 1000)
        : null;

    await ensureMaintenanceSchema(manager, state);

    return manager.transaction(async (txManager) => {
        const vehicleRows = (await txManager.query(
            `SELECT id, license_plate AS "licensePlate", status
               FROM vehicles
              WHERE id = $1
                FOR UPDATE`,
            [vehicleId],
        )) as Array<{ id: string; licensePlate: string; status: VehicleStatus }>;

        if (vehicleRows.length === 0) {
            throw new NotFoundException('Vehicle not found');
        }

        const vehicle = vehicleRows[0];

        if (vehicle.status !== VehicleStatus.MAINTENANCE) {
            throw new ConflictException(
                'Vehicle is not currently in maintenance',
            );
        }

        // UPDATE ... RETURNING yields [rows, count] with TypeORM.
        const closedLogs = extractQueryRows<{
            id: string;
            vehicleId: string;
            reason: string;
            notes?: string | null;
            completionNotes?: string | null;
            startedAt: Date | string;
            startedBy: string | null;
            endedAt: Date | string;
            endedBy: string | null;
            repairsConfirmed: boolean;
            safetyChecksConfirmed: boolean;
        }>(await txManager.query(
            `UPDATE vehicle_maintenance_logs
                SET ended_at = now(),
                    ended_by = $2,
                    repairs_confirmed = true,
                    safety_checks_confirmed = true,
                    completion_notes = $3
              WHERE vehicle_id = $1
                AND ended_at IS NULL
            RETURNING id,
                      vehicle_id AS "vehicleId",
                      reason,
                      notes,
                      completion_notes AS "completionNotes",
                      started_at AS "startedAt",
                      started_by AS "startedBy",
                      ended_at AS "endedAt",
                      ended_by AS "endedBy",
                      repairs_confirmed AS "repairsConfirmed",
                      safety_checks_confirmed AS "safetyChecksConfirmed"`,
            [vehicleId, adminId, completionNotes],
        ));

        if (closedLogs.length === 0) {
            throw new ConflictException(
                'No active manual maintenance record found for this vehicle',
            );
        }

        const closedLog = closedLogs[0];
        const blockingReasons = await detectOtherActiveBlocks(
            txManager,
            vehicleId,
        );
        const restored = blockingReasons.length === 0;
        const nextStatus = restored
            ? VehicleStatus.ACTIVE
            : VehicleStatus.MAINTENANCE;

        if (restored) {
            await txManager.query(
                `UPDATE vehicles
                    SET status = $2,
                        updated_at = now()
                  WHERE id = $1`,
                [vehicleId, VehicleStatus.ACTIVE],
            );
        }

        await txManager.query(
            `INSERT INTO audit_logs (
                actor_id,
                action,
                entity_type,
                entity_id,
                old_values,
                new_values
            ) VALUES ($1, $2, 'vehicle', $3, $4::jsonb, $5::jsonb)`,
            [
                adminId,
                'VEHICLE_MAINTENANCE_FINISHED',
                vehicleId,
                JSON.stringify({ status: vehicle.status }),
                JSON.stringify({
                    status: nextStatus,
                    restored,
                    blockingReasons,
                    maintenanceId: closedLog.id,
                    repairsConfirmed: true,
                    safetyChecksConfirmed: true,
                    completionNotes,
                }),
            ],
        );

        return {
            vehicleId: vehicle.id,
            licensePlate: vehicle.licensePlate,
            status: nextStatus,
            restored,
            blockingReasons,
            maintenance: {
                ...closedLog,
                notes: closedLog.notes ?? null,
                completionNotes: closedLog.completionNotes ?? null,
                startedAt:
                    closedLog.startedAt instanceof Date
                        ? closedLog.startedAt.toISOString()
                        : String(closedLog.startedAt),
                endedAt:
                    closedLog.endedAt instanceof Date
                        ? closedLog.endedAt.toISOString()
                        : String(closedLog.endedAt),
            },
        };
    });
}
