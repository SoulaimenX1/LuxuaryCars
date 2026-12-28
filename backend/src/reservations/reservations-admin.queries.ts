import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import {
    QueryFailedError,
    type DataSource,
    type EntityManager,
} from 'typeorm';
import { zonedParts } from '../zones/zones.queries.js';
import {
    Reservation,
    ReservationStatus,
} from './entities/reservation.entity.js';
import {
    AUTO_ARCHIVE_TARGET_STATUSES,
    type ReservationAutoArchiveService,
} from './reservation-auto-archive.service.js';

function isForeignKeyViolation(error: unknown): boolean {
    return (
        error instanceof QueryFailedError &&
        (
            error as QueryFailedError & {
                driverError?: { code?: string };
            }
        ).driverError?.code === '23503'
    );
}

/** Attach showroom snapshots, customer/vehicle display metadata, and primary images to reservation rows. */
export async function enrichReservationsWithLocationDetails(
    dataSource: DataSource,
    rows: Reservation[],
): Promise<Reservation[]> {
    if (!rows.length) return rows;
    const details: {
        reservationId: string;
        pickupLocation: string | null;
        dropoffLocation: string | null;
        customerName: string;
        vehicleName: string;
        brandId: string | null;
        brandName: string | null;
        modelName: string | null;
        brandLogoUrl: string | null;
        categoryName: string | null;
        vehicleYear: number | null;
        imageUrl: string | null;
        licensePlate: string;
    }[] = await dataSource.query(
        `SELECT r.id AS "reservationId",
            p.pickup_location_snapshot AS "pickupLocation",
            p.dropoff_location_snapshot AS "dropoffLocation",
            concat_ws(' ',u.first_name,u.last_name) AS "customerName",
            concat_ws(' ',b.name,m.name) AS "vehicleName",
            b.id AS "brandId",
            b.name AS "brandName",
            m.name AS "modelName",
            b.logo_url AS "brandLogoUrl",
            c.name AS "categoryName",
            v.manufacture_year AS "vehicleYear",
            (SELECT vi.storage_path FROM vehicle_images vi
             WHERE vi.vehicle_id = v.id AND vi.media_type = 'image'
             ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC
             LIMIT 1) AS "imageUrl",
            v.license_plate AS "licensePlate"
            FROM reservations r
            LEFT JOIN reservation_preferences p ON p.reservation_id=r.id
            JOIN users u ON u.id=r.customer_id
            JOIN vehicles v ON v.id=r.vehicle_id
            JOIN vehicle_models m ON m.id=v.model_id
            JOIN brands b ON b.id=m.brand_id
            LEFT JOIN categories c ON c.id=m.category_id
            WHERE r.id=ANY($1::uuid[])`,
        [rows.map((r) => r.id)],
    );
    const map = new Map(details.map((x) => [x.reservationId, x]));
    for (const r of rows) {
        Object.assign(r, {
            pickupLocation: map.get(r.id)?.pickupLocation ?? null,
            dropoffLocation: map.get(r.id)?.dropoffLocation ?? null,
            customerName: map.get(r.id)?.customerName ?? null,
            vehicleName: map.get(r.id)?.vehicleName ?? null,
            brandId: map.get(r.id)?.brandId ?? null,
            brandName: map.get(r.id)?.brandName ?? null,
            modelName: map.get(r.id)?.modelName ?? null,
            brandLogoUrl: map.get(r.id)?.brandLogoUrl ?? null,
            categoryName: map.get(r.id)?.categoryName ?? null,
            vehicleYear: map.get(r.id)?.vehicleYear ?? null,
            imageUrl: map.get(r.id)?.imageUrl ?? null,
            licensePlate: map.get(r.id)?.licensePlate ?? null,
        });
    }
    return rows;
}

/** Snapshot and replace agency pickup/dropoff service points during an admin reservation update. */
export async function replaceAgencyHandoverPoints(
    manager: EntityManager,
    reservationId: string,
    agencyId: string,
    pickupAt: Date,
    returnAt: Date,
): Promise<void> {
    const agencies: { name: string; city: string; timezone: string }[] =
        await manager.query(
            `SELECT name, city, timezone FROM rental_locations
             WHERE id = $1::uuid AND enabled = true AND category = 'showroom'
               AND can_pickup = true AND can_dropoff = true`,
            [agencyId],
        );
    const agency = agencies[0];
    if (!agency) {
        throw new ConflictException(
            'The selected vehicle has no active assigned agency',
        );
    }

    const currentPoints: { direction: string; frozen: boolean }[] =
        await manager.query(
            `SELECT direction, frozen FROM reservation_service_points
             WHERE reservation_id = $1::uuid FOR UPDATE`,
            [reservationId],
        );
    if (currentPoints.some((point) => point.frozen)) {
        throw new ConflictException(
            'Frozen agency handover records cannot be changed',
        );
    }

    await manager.query(
        `INSERT INTO reservation_service_point_revisions
           (reservation_id, direction, revision, snapshot, reason)
         SELECT point.reservation_id,
                point.direction,
                COALESCE((
                  SELECT MAX(revision.revision)
                  FROM reservation_service_point_revisions revision
                  WHERE revision.reservation_id = point.reservation_id
                    AND revision.direction = point.direction
                ), 0) + 1,
                to_jsonb(point),
                'Administrative agency-only reservation edit'
         FROM reservation_service_points point
         WHERE point.reservation_id = $1::uuid`,
        [reservationId],
    );

    const timezone = agency.timezone || 'Europe/Paris';
    const canonical = `${agency.name} \u2014 ${agency.city}`;
    for (const { direction, scheduledAt } of [
        { direction: 'pickup', scheduledAt: pickupAt },
        { direction: 'dropoff', scheduledAt: returnAt },
    ] as const) {
        const parts = zonedParts(scheduledAt, timezone);
        const localTime = `${String(Math.floor(parts.minutes / 60)).padStart(2, '0')}:${String(parts.minutes % 60).padStart(2, '0')}`;
        await manager.query(
            `INSERT INTO reservation_service_points
               (reservation_id, direction, method, location_id, address,
                scheduled_at, local_date, local_time, timezone, canonical)
             VALUES ($1, $2, 'APPROVED_POINT', $3::uuid, NULL, $4, $5, $6, $7, $8)
             ON CONFLICT (reservation_id, direction) DO UPDATE SET
               method = 'APPROVED_POINT',
               location_id = EXCLUDED.location_id,
               address = NULL,
               scheduled_at = EXCLUDED.scheduled_at,
               local_date = EXCLUDED.local_date,
               local_time = EXCLUDED.local_time,
               timezone = EXCLUDED.timezone,
               meeting_instructions = NULL,
               entry_notes = NULL,
               canonical = EXCLUDED.canonical`,
            [
                reservationId,
                direction,
                agencyId,
                scheduledAt.toISOString(),
                parts.date,
                localTime,
                timezone,
                canonical,
            ],
        );
    }
}

/** Idempotently archive (`archivedAt != null`) or restore (`archivedAt == null`) a reservation. */
export async function toggleReservationArchived(
    dataSource: DataSource,
    autoArchive: ReservationAutoArchiveService | undefined,
    reservationNumber: string,
    archivedAt: Date | null,
    adminId: string | null,
): Promise<Reservation> {
    const number = reservationNumber.trim().toUpperCase();

    return dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(Reservation);

        const reservation = await repository.findOne({
            where: {
                reservationNumber: number,
            },
            lock: {
                mode: 'pessimistic_write',
            },
        });

        if (!reservation) {
            throw new NotFoundException('Reservation not found');
        }

        const alreadyArchived = Boolean(reservation.archivedAt);

        if (archivedAt && alreadyArchived) {
            return reservation;
        }

        if (!archivedAt && !alreadyArchived) {
            return reservation;
        }

        const archivableStatuses = [
            ReservationStatus.CONFIRMED,
            ReservationStatus.REJECTED,
            ReservationStatus.COMPLETED,
            ReservationStatus.CANCELLED,
            ReservationStatus.CANCELLED_UNPAID,
            ReservationStatus.EXPIRED,
            ReservationStatus.NO_SHOW,
        ];

        if (
            archivedAt &&
            !archivableStatuses.includes(reservation.status)
        ) {
            throw new BadRequestException(
                'Only confirmed, completed, rejected, expired, or cancelled reservations can be archived',
            );
        }

        if (
            archivedAt &&
            autoArchive &&
            (AUTO_ARCHIVE_TARGET_STATUSES as readonly string[]).includes(
                reservation.status,
            )
        ) {
            const blockers = await autoArchive.getOperationalBlockersInManager(
                manager,
                reservation.id,
            );
            if (blockers.length > 0) {
                throw new ConflictException(
                    `This reservation cannot be archived yet due to pending obligations: ${blockers.join(', ')}.`,
                );
            }
        }

        if (
            archivedAt &&
            reservation.status === ReservationStatus.CONFIRMED
        ) {
            if (reservation.returnAt > new Date()) {
                throw new ConflictException(
                    'A confirmed reservation cannot be archived before its scheduled return date.',
                );
            }

            const activeRentals: { id: string }[] = await manager.query(
                `SELECT id FROM rentals
                 WHERE reservation_id = $1::uuid
                   AND status = 'active'
                 LIMIT 1`,
                [reservation.id],
            );
            if (activeRentals[0]) {
                throw new ConflictException(
                    'This reservation still has an active rental and cannot be archived.',
                );
            }
        }

        const previousArchivedAt = reservation.archivedAt;
        reservation.archivedAt = archivedAt;
        reservation.archivedBy = archivedAt ? adminId : null;

        const saved = await repository.save(reservation);

        if (autoArchive) {
            const auditAction = archivedAt
                ? 'RESERVATION_ARCHIVED'
                : 'RESERVATION_RESTORED';
            await manager.query(
                `INSERT INTO audit_logs
                    (actor_id, action, entity_type, entity_id, old_values, new_values)
                 VALUES ($1::uuid, $2, 'reservation', $3::uuid, $4::jsonb, $5::jsonb)`,
                [
                    adminId ?? null,
                    auditAction,
                    saved.id,
                    JSON.stringify({
                        archivedAt: previousArchivedAt
                            ? previousArchivedAt.toISOString()
                            : null,
                        status: saved.status,
                    }),
                    JSON.stringify(
                        archivedAt
                            ? {
                                  archivedAt:
                                      saved.archivedAt?.toISOString() ??
                                      archivedAt.toISOString(),
                                  reservationNumber: saved.reservationNumber,
                                  status: saved.status,
                                  source: 'manual_archive',
                              }
                            : {
                                  archivedAt: null,
                                  restoredAt: new Date().toISOString(),
                                  reservationNumber: saved.reservationNumber,
                                  statusAtRestore: saved.status,
                                  source: 'manual_restore',
                              },
                    ),
                ],
            );
        }

        return saved;
    });
}

/** Permanently delete a cancelled reservation that has no linked rental record. */
export async function deleteCancelledReservation(
    dataSource: DataSource,
    reservationNumber: string,
): Promise<{ deleted: true }> {
    const number = reservationNumber.trim().toUpperCase();

    return dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(Reservation);

        const reservation = await repository.findOne({
            where: {
                reservationNumber: number,
            },
            lock: {
                mode: 'pessimistic_write',
            },
        });

        if (!reservation) {
            throw new NotFoundException('Reservation not found');
        }

        if (reservation.status !== ReservationStatus.CANCELLED) {
            throw new ConflictException(
                'Only cancelled reservations can be deleted',
            );
        }

        try {
            // A delivery quote is only a price estimate: detach it so it does not
            // block the deletion. Rolled back if any other record is linked.
            await manager.query(
                `UPDATE delivery_quotes
                    SET accepted_reservation_id = NULL, status = 'superseded'
                  WHERE accepted_reservation_id = $1::uuid`,
                [reservation.id],
            );
            await repository.remove(reservation);
        } catch (error) {
            if (isForeignKeyViolation(error)) {
                throw new ConflictException(
                    'This reservation has a linked contract, payment or deposit and cannot be deleted. Archive it instead.',
                );
            }

            throw error;
        }

        return { deleted: true };
    });
}
