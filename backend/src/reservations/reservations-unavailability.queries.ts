import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { QueryFailedError, type DataSource } from 'typeorm';
import type {
    CreateVehicleBlockDto,
    UpdateVehicleBlockDto,
} from './dto/vehicle-block.dto.js';

/** Translate PostgreSQL exclusion GiST / reservation trigger conflicts into HTTP 409. */
export function rethrowBlockConflict(error: unknown): never {
    if (error instanceof QueryFailedError) {
        const code = (
            error.driverError as { code?: string } | undefined
        )?.code;
        if (code === '23P01') {
            throw new ConflictException(
                'This period overlaps an existing reservation or another maintenance block.',
            );
        }
    }
    throw error;
}

/** Return active maintenance/unavailability calendar blocks overlapping the given YYYY-MM month. */
export async function listUnavailabilityByMonth(
    dataSource: DataSource,
    month: string,
): Promise<unknown[]> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new BadRequestException('Invalid month. Expected YYYY-MM.');
    }
    const [year, index] = month.split('-').map(Number);
    const start = new Date(Date.UTC(year, index - 1, 1));
    const end = new Date(Date.UTC(year, index, 1));
    return dataSource.query(
        `SELECT u.id AS "id", u.vehicle_id AS "vehicleId", u.starts_at AS "startsAt",
                u.ends_at AS "endsAt", u.reason, u.notes,
                u.created_at AS "createdAt"
         FROM vehicle_unavailability u
         WHERE u.starts_at < $2::timestamptz
           AND u.ends_at > $1::timestamptz
         ORDER BY u.starts_at ASC`,
        [start.toISOString(), end.toISOString()],
    );
}

/** Create a maintenance/unavailability block after validating dates and vehicle existence. */
export async function createVehicleUnavailability(
    dataSource: DataSource,
    adminId: string,
    dto: CreateVehicleBlockDto,
): Promise<unknown> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (
        Number.isNaN(startsAt.getTime()) ||
        Number.isNaN(endsAt.getTime())
    ) {
        throw new BadRequestException('Invalid maintenance period');
    }
    if (endsAt <= startsAt) {
        throw new BadRequestException('The end must be after the start');
    }

    const vehicles: { id: string }[] = await dataSource.query(
        `SELECT id FROM vehicles WHERE id = $1::uuid`,
        [dto.vehicleId],
    );
    if (!vehicles[0]) {
        throw new NotFoundException('Vehicle not found');
    }

    try {
        const rows = await dataSource.query(
            `INSERT INTO vehicle_unavailability
               (vehicle_id, starts_at, ends_at, reason, notes, created_by)
             VALUES ($1::uuid, $2::timestamptz, $3::timestamptz, $4::unavailability_reason, $5, $6::uuid)
             RETURNING id, vehicle_id AS "vehicleId", starts_at AS "startsAt",
                       ends_at AS "endsAt", reason, notes`,
            [
                dto.vehicleId,
                startsAt.toISOString(),
                endsAt.toISOString(),
                dto.reason,
                dto.notes?.trim() || null,
                adminId,
            ],
        );
        return rows[0];
    } catch (error) {
        rethrowBlockConflict(error);
    }
}

/** Patch an existing unavailability block while preserving omitted fields. */
export async function updateVehicleUnavailability(
    dataSource: DataSource,
    id: string,
    dto: UpdateVehicleBlockDto,
): Promise<unknown> {
    const existing: {
        id: string;
        startsAt: Date;
        endsAt: Date;
    }[] = await dataSource.query(
        `SELECT id, starts_at AS "startsAt", ends_at AS "endsAt"
         FROM vehicle_unavailability WHERE id = $1::uuid`,
        [id],
    );
    if (!existing[0]) {
        throw new NotFoundException('Maintenance block not found');
    }

    const startsAt = dto.startsAt
        ? new Date(dto.startsAt)
        : new Date(existing[0].startsAt);
    const endsAt = dto.endsAt
        ? new Date(dto.endsAt)
        : new Date(existing[0].endsAt);
    if (
        Number.isNaN(startsAt.getTime()) ||
        Number.isNaN(endsAt.getTime())
    ) {
        throw new BadRequestException('Invalid maintenance period');
    }
    if (endsAt <= startsAt) {
        throw new BadRequestException('The end must be after the start');
    }

    try {
        const notesProvided = dto.notes !== undefined;
        const notesValue =
            typeof dto.notes === 'string'
                ? dto.notes.trim() || null
                : null;
        const result = await dataSource.query(
            `UPDATE vehicle_unavailability
             SET starts_at = $2::timestamptz,
                 ends_at = $3::timestamptz,
                 reason = COALESCE($4::unavailability_reason, reason),
                 notes = CASE WHEN $6::boolean THEN $5 ELSE notes END
             WHERE id = $1::uuid
             RETURNING id, vehicle_id AS "vehicleId", starts_at AS "startsAt",
                       ends_at AS "endsAt", reason, notes`,
            [
                id,
                startsAt.toISOString(),
                endsAt.toISOString(),
                dto.reason ?? null,
                notesValue,
                notesProvided,
            ],
        );
        // TypeORM 1.x returns [rows, affectedCount] on UPDATE ... RETURNING.
        const rows: {
            id: string;
            vehicleId: string;
            startsAt: Date;
            endsAt: Date;
            reason: string;
            notes: string | null;
        }[] = Array.isArray(result?.[0]) ? result[0] : result;
        if (!rows[0]) {
            throw new NotFoundException('Maintenance block not found');
        }
        return rows[0];
    } catch (error) {
        rethrowBlockConflict(error);
    }
}

/** Atomically audit and delete an unavailability block under a pessimistic row lock. */
export async function releaseVehicleUnavailability(
    dataSource: DataSource,
    id: string,
    adminId: string,
    reason?: string,
): Promise<{ released: number }> {
    return dataSource.transaction(async (manager) => {
        const rows: {
            id: string;
            vehicleId: string;
            startsAt: Date;
            endsAt: Date;
            reason: string;
            notes: string | null;
            createdBy: string | null;
            createdAt: Date | null;
        }[] = await manager.query(
            `SELECT id,
                    vehicle_id AS "vehicleId",
                    starts_at AS "startsAt",
                    ends_at AS "endsAt",
                    reason,
                    notes,
                    created_by AS "createdBy",
                    created_at AS "createdAt"
             FROM vehicle_unavailability
             WHERE id = $1::uuid
             FOR UPDATE`,
            [id],
        );
        const block = rows[0];
        if (!block) {
            throw new NotFoundException('Maintenance block not found');
        }

        await manager.query(
            `INSERT INTO vehicle_unavailability_audit
               (unavailability_id, vehicle_id, starts_at, ends_at,
                reason, notes, created_by, created_at,
                released_by, release_reason)
             VALUES ($1::uuid, $2::uuid, $3::timestamptz,
                     $4::timestamptz, $5::unavailability_reason,
                     $6, $7::uuid, $8::timestamptz, $9::uuid, $10)
             ON CONFLICT (unavailability_id) DO NOTHING`,
            [
                block.id,
                block.vehicleId,
                block.startsAt,
                block.endsAt,
                block.reason,
                block.notes,
                block.createdBy,
                block.createdAt,
                adminId,
                reason?.trim() || null,
            ],
        );

        const deletedResult = await manager.query(
            `DELETE FROM vehicle_unavailability
             WHERE id = $1::uuid
             RETURNING id`,
            [id],
        );
        // TypeORM 1.x returns [rows, affectedCount] on DELETE ... RETURNING.
        const deleted: { id: string }[] = Array.isArray(deletedResult?.[0])
            ? deletedResult[0]
            : deletedResult;
        if (!deleted[0]) {
            throw new NotFoundException('Maintenance block not found');
        }
        return { released: 1 };
    });
}

/** Query immutable audit history of released maintenance blocks (optionally by YYYY-MM month). */
export async function listUnavailabilityHistory(
    dataSource: DataSource,
    month?: string,
): Promise<unknown[]> {
    let start: string | null = null;
    let end: string | null = null;

    if (month !== undefined && month !== null && month !== '') {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
            throw new BadRequestException(
                'Invalid month. Expected YYYY-MM.',
            );
        }
        const [year, index] = month.split('-').map(Number);
        start = new Date(Date.UTC(year, index - 1, 1)).toISOString();
        end = new Date(Date.UTC(year, index, 1)).toISOString();
    }

    const params: string[] = start && end ? [start, end] : [];
    const overlap =
        start && end
            ? `WHERE a.starts_at < $2::timestamptz
                 AND a.ends_at > $1::timestamptz`
            : '';

    return dataSource.query(
        `SELECT a.id AS "id",
                a.unavailability_id AS "unavailabilityId",
                a.vehicle_id AS "vehicleId",
                a.starts_at AS "startsAt",
                a.ends_at AS "endsAt",
                a.reason,
                a.notes,
                a.created_at AS "createdAt",
                a.released_at AS "releasedAt",
                a.release_reason AS "releaseReason",
                TRIM(CONCAT(u.first_name, ' ', u.last_name))
                    AS "releasedByName"
         FROM vehicle_unavailability_audit a
         LEFT JOIN users u ON u.id = a.released_by
         ${overlap}
         ORDER BY a.released_at DESC
         LIMIT 200`,
        params,
    );
}
