import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { sanitizeOutboxError } from './email-outbox.security.js';
import type {
    CustomerNotificationInput,
    RentalDetailsContext,
    ReservationDetailsContext,
    ReservationSummaryDetailsContext,
    SmtpConfigSnapshot,
} from './email-outbox.types.js';

export async function loadReservationDetails(
    db: DataSource,
    reservationId: string,
): Promise<ReservationDetailsContext | null> {
    const rows = await db.query(
        `SELECT r.id AS "reservationId",
                r.customer_id AS "customerId",
                u.email AS "customerEmail",
                TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS "customerName",
                r.reservation_number AS "reservationNumber",
                TRIM(CONCAT(b.name, ' ', m.name)) AS "vehicleName",
                r.pickup_at AS "pickupAt",
                r.return_at AS "returnAt",
                r.total_amount AS "totalAmount",
                r.deposit_amount AS "depositAmount",
                r.deposit_refunded_amount AS "depositRefundedAmount",
                r.deposit_retained_amount AS "depositRetainedAmount",
                r.deposit_retention_reason AS "depositRetentionReason",
                r.deposit_refund_status AS "depositRefundStatus",
                r.decision_reason AS "decisionReason",
                COALESCE(pl.name, vl.name) AS "pickupLocation",
                COALESCE(rl.name, pl.name, vl.name) AS "returnLocation",
                img.storage_path AS "vehiclePhoto"
         FROM reservations r
         LEFT JOIN users u ON u.id = r.customer_id
         LEFT JOIN vehicles v ON v.id = r.vehicle_id
         LEFT JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN brands b ON b.id = m.brand_id
         LEFT JOIN LATERAL (
             SELECT storage_path FROM vehicle_images
             WHERE vehicle_id = v.id
             ORDER BY is_primary DESC, sort_order ASC
             LIMIT 1
         ) img ON true
         LEFT JOIN reservation_preferences p ON p.reservation_id = r.id
         LEFT JOIN rental_locations pl ON pl.id = p.pickup_location_id
         LEFT JOIN rental_locations rl ON rl.id = p.dropoff_location_id
         LEFT JOIN rental_locations vl ON vl.id = v.home_location_id
         WHERE r.id = $1::uuid
         LIMIT 1`,
        [reservationId],
    );
    return rows?.[0] ?? null;
}

export async function loadReservationDetailsByNumber(
    db: DataSource,
    reservationNumber: string,
): Promise<ReservationSummaryDetailsContext | null> {
    const rows = await db.query(
        `SELECT r.id AS "reservationId",
                r.customer_id AS "customerId",
                u.email AS "customerEmail",
                TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS "customerName",
                r.reservation_number AS "reservationNumber",
                TRIM(CONCAT(b.name, ' ', m.name)) AS "vehicleName",
                r.pickup_at AS "pickupAt",
                r.return_at AS "returnAt",
                r.total_amount AS "totalAmount",
                r.decision_reason AS "decisionReason",
                COALESCE(pl.name, vl.name) AS "pickupLocation",
                COALESCE(rl.name, pl.name, vl.name) AS "returnLocation",
                img.storage_path AS "vehiclePhoto"
         FROM reservations r
         LEFT JOIN users u ON u.id = r.customer_id
         LEFT JOIN vehicles v ON v.id = r.vehicle_id
         LEFT JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN brands b ON b.id = m.brand_id
         LEFT JOIN LATERAL (
             SELECT storage_path FROM vehicle_images
             WHERE vehicle_id = v.id
             ORDER BY is_primary DESC, sort_order ASC
             LIMIT 1
         ) img ON true
         LEFT JOIN reservation_preferences p ON p.reservation_id = r.id
         LEFT JOIN rental_locations pl ON pl.id = p.pickup_location_id
         LEFT JOIN rental_locations rl ON rl.id = p.dropoff_location_id
         LEFT JOIN rental_locations vl ON vl.id = v.home_location_id
         WHERE r.reservation_number = $1
         LIMIT 1`,
        [reservationNumber],
    );
    return rows?.[0] ?? null;
}

export async function loadRentalDetails(
    db: DataSource,
    rentalId: string,
): Promise<RentalDetailsContext | null> {
    const rows = await db.query(
        `SELECT l.id AS "rentalId",
                l.contract_number AS "contractNumber",
                r.id AS "reservationId",
                r.reservation_number AS "reservationNumber",
                r.customer_id AS "customerId",
                u.email AS "customerEmail",
                TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS "customerName",
                TRIM(CONCAT(b.name, ' ', m.name)) AS "vehicleName",
                COALESCE(agency.name, pl.name, vl.name, 'LUXUAR Agency') AS "pickupAgencyName",
                COALESCE(ret_loc.name, rl.name, agency.name, pl.name, vl.name, 'LUXUAR Agency') AS "returnAgencyName",
                l.started_at AS "startedAt",
                l.expected_return_at AS "expectedReturnAt",
                l.returned_at AS "returnedAt",
                pi.mileage_km AS "pickupMileageKm",
                pi.fuel_level_pct AS "pickupFuelPct",
                COALESCE(ri.mileage_km, ret_i.mileage_km) AS "returnMileageKm",
                COALESCE(ri.fuel_level_pct, ret_i.fuel_level_pct) AS "returnFuelPct",
                vr.reference AS "returnReference",
                img.storage_path AS "vehiclePhoto"
         FROM rentals l
         JOIN reservations r ON r.id = l.reservation_id
         LEFT JOIN users u ON u.id = r.customer_id
         LEFT JOIN vehicles v ON v.id = r.vehicle_id
         LEFT JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN brands b ON b.id = m.brand_id
         LEFT JOIN LATERAL (
             SELECT storage_path FROM vehicle_images
             WHERE vehicle_id = v.id
             ORDER BY is_primary DESC, sort_order ASC
             LIMIT 1
         ) img ON true
         LEFT JOIN reservation_preferences p ON p.reservation_id = r.id
         LEFT JOIN rental_locations pl ON pl.id = p.pickup_location_id
         LEFT JOIN rental_locations rl ON rl.id = p.dropoff_location_id
         LEFT JOIN rental_locations vl ON vl.id = v.home_location_id
         LEFT JOIN reservation_checkin_credentials credential ON credential.reservation_id = r.id
         LEFT JOIN rental_locations agency ON agency.id = credential.agency_id
         LEFT JOIN inspections pi ON pi.rental_id = l.id AND pi.type = 'handover'
         LEFT JOIN vehicle_returns vr ON vr.rental_id = l.id
         LEFT JOIN rental_locations ret_loc ON ret_loc.id = vr.return_location_id
         LEFT JOIN return_inspections ri ON ri.return_id = vr.id
         LEFT JOIN inspections ret_i ON ret_i.id = vr.inspection_id
         WHERE l.id = $1::uuid
         LIMIT 1`,
        [rentalId],
    );
    const row = rows?.[0];
    if (!row) return null;
    return {
        rentalId: row.rentalId,
        contractNumber: row.contractNumber,
        reservationId: row.reservationId,
        reservationNumber: row.reservationNumber,
        customerId: row.customerId,
        customerEmail: row.customerEmail ?? null,
        customerName: row.customerName?.trim() || 'Valued Client',
        vehicleName: row.vehicleName?.trim() || 'your vehicle',
        pickupAgencyName: row.pickupAgencyName || 'LUXUAR Agency',
        returnAgencyName: row.returnAgencyName || 'LUXUAR Agency',
        startedAtIso: row.startedAt
            ? new Date(row.startedAt).toISOString()
            : new Date().toISOString(),
        expectedReturnAtIso: row.expectedReturnAt
            ? new Date(row.expectedReturnAt).toISOString()
            : '',
        returnedAtIso: row.returnedAt
            ? new Date(row.returnedAt).toISOString()
            : null,
        pickupMileageKm: row.pickupMileageKm ?? null,
        pickupFuelPct: row.pickupFuelPct ?? null,
        returnMileageKm: row.returnMileageKm ?? null,
        returnFuelPct: row.returnFuelPct ?? null,
        returnReference: row.returnReference ?? null,
        vehiclePhoto: row.vehiclePhoto ?? null,
    };
}

export async function findNotificationId(
    db: DataSource,
    recipientId: string,
    eventKey: string,
): Promise<string | null> {
    const rows: { id: string }[] = await db.query(
        `SELECT id FROM user_notifications
         WHERE recipient_id = $1::uuid AND event_key = $2
         LIMIT 1`,
        [recipientId, eventKey],
    );
    return rows?.[0]?.id ?? null;
}

export async function ensureCustomerNotification(
    db: DataSource,
    input: CustomerNotificationInput,
): Promise<string | null> {
    const inserted: { id: string }[] = await db.query(
        `INSERT INTO user_notifications
            (recipient_id, category, priority, title, message, action_url,
             event_key, entity_type, entity_id)
         SELECT u.id, $2::varchar, $3::varchar, $4::varchar, $5::text,
                $6::varchar, $7::varchar, $8::varchar, $9::uuid
         FROM users u
         WHERE u.id = $1::uuid AND u.status = 'active'
         ON CONFLICT (recipient_id, event_key) DO NOTHING
         RETURNING id`,
        [
            input.recipientId,
            input.category,
            input.priority,
            input.title,
            input.message,
            input.actionUrl,
            input.eventKey,
            input.entityType,
            input.entityId,
        ],
    );
    if (inserted?.[0]?.id) {
        return inserted[0].id;
    }
    return findNotificationId(db, input.recipientId, input.eventKey);
}

export async function recordDeliveryLog(
    db: DataSource,
    notificationId: string,
    status: 'queued' | 'sent' | 'failed',
    errorMessage: string | null,
): Promise<void> {
    try {
        await db.query(
            `INSERT INTO notification_delivery_logs
                (notification_id, channel, status, error_message)
             VALUES ($1::uuid, 'email', $2::varchar, $3::text)`,
            [notificationId, status, errorMessage],
        );
    } catch {
        // Non-blocking audit log insert
    }
}

export async function queryOutboxMetrics(
    db: DataSource,
    smtp: SmtpConfigSnapshot,
): Promise<{
    totalCount: number;
    pendingCount: number;
    sentCount: number;
    failedCount: number;
    deliverySlaRate: number;
    smtpConfig: {
        isConfigured: boolean;
        host: string | null;
        port: number;
        secure: boolean;
        from: string;
    };
}> {
    const counts = await db.query(`
        SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
            COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
            COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
        FROM customer_email_outbox;
    `);

    const row = counts?.[0] ?? { total: 0, pending: 0, sent: 0, failed: 0 };
    const total = Number(row.total || 0);
    const pending = Number(row.pending || 0);
    const sent = Number(row.sent || 0);
    const failed = Number(row.failed || 0);

    const deliveredAndFailed = sent + failed;
    const deliverySlaRate = deliveredAndFailed > 0
        ? Math.round((sent / deliveredAndFailed) * 1000) / 10
        : 100;

    return {
        totalCount: total,
        pendingCount: pending,
        sentCount: sent,
        failedCount: failed,
        deliverySlaRate,
        smtpConfig: {
            isConfigured: smtp.configured,
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            from: smtp.from,
        },
    };
}

export async function queryOutboxItems(
    db: DataSource,
    configService?: ConfigService,
    options?: {
        status?: string;
        search?: string;
        limit?: number;
        offset?: number;
    },
): Promise<{
    items: Array<{
        id: string;
        customerId: string;
        recipientEmail: string;
        subject: string;
        templateType: string | null;
        status: string;
        attemptCount: number;
        maxAttempts: number;
        nextAttemptAt: string | null;
        lastError: string | null;
        createdAt: string;
        sentAt: string | null;
    }>;
    total: number;
}> {
    const limit = Math.min(Math.max(1, options?.limit ?? 30), 100);
    const offset = Math.max(0, options?.offset ?? 0);

    const conditions: string[] = ['1=1'];
    const params: unknown[] = [];
    let pIndex = 1;

    if (options?.status && ['pending', 'sent', 'failed'].includes(options.status)) {
        conditions.push(`o.status = $${pIndex++}`);
        params.push(options.status);
    }

    if (options?.search && options.search.trim().length > 0) {
        conditions.push(
            `(o.subject ILIKE $${pIndex} OR o.recipient_email ILIKE $${pIndex} OR u.email ILIKE $${pIndex})`,
        );
        params.push(`%${options.search.trim()}%`);
        pIndex++;
    }

    const whereSql = conditions.join(' AND ');

    const countRes = await db.query(
        `SELECT COUNT(*)::int AS count
         FROM customer_email_outbox o
         LEFT JOIN users u ON u.id = o.customer_id
         WHERE ${whereSql}`,
        params,
    );
    const total = Number(countRes?.[0]?.count || 0);

    const rows = await db.query(
        `SELECT o.id,
                o.customer_id AS "customerId",
                COALESCE(o.recipient_email, u.email, 'unknown') AS "recipientEmail",
                o.subject,
                o.template_type AS "templateType",
                o.status,
                COALESCE(o.attempt_count, 0) AS "attemptCount",
                COALESCE(o.max_attempts, 3) AS "maxAttempts",
                o.next_attempt_at AS "nextAttemptAt",
                o.last_error AS "lastError",
                o.created_at AS "createdAt",
                o.sent_at AS "sentAt"
         FROM customer_email_outbox o
         LEFT JOIN users u ON u.id = o.customer_id
         WHERE ${whereSql}
         ORDER BY o.created_at DESC
         LIMIT $${pIndex++} OFFSET $${pIndex++}`,
        [...params, limit, offset],
    );

    const sanitizedRows = (rows as Array<Record<string, unknown> & { lastError?: string | null }>).map((r) => ({
        ...(r as {
            id: string;
            customerId: string;
            recipientEmail: string;
            subject: string;
            templateType: string | null;
            status: string;
            attemptCount: number;
            maxAttempts: number;
            nextAttemptAt: string | null;
            createdAt: string;
            sentAt: string | null;
        }),
        lastError: r.lastError ? sanitizeOutboxError(r.lastError, configService) : null,
    }));

    return { items: sanitizedRows, total };
}
