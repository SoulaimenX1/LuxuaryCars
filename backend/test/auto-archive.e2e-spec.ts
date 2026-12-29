import Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import type { Client } from 'pg';
import {
    closeDisposableDatabase,
    openDisposableDatabase,
    type DisposableDatabase,
} from './support/itest-database.js';
import { ReservationAutoArchiveService } from '../src/reservations/reservation-auto-archive.service.js';
import { ReservationsService } from '../src/reservations/reservations.service.js';
import { ReservationsAdminService } from '../src/reservations/reservations-admin.service.js';
import { StripePaymentService } from '../src/finance/stripe-payment.service.js';
import { OperationsRiskMonitorService } from '../src/dashboard/operations-risk-monitor.service.js';

dotenv.config();

const TEST_DB = `luxury_car_auto_archive_itest_${process.pid}_${randomUUID().slice(0, 6)}`;
process.env.DB_DATABASE = TEST_DB;
process.env.NODE_ENV = 'test';
process.env.STRIPE_TEST_MODE = 'true';
process.env.STRIPE_SECRET_KEY = '';
const WEBHOOK_SECRET = 'whsec_itest_signing_secret';
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.DISABLE_AUTO_ARCHIVE_SCHEDULER = 'true';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    process.env.JWT_SECRET = 'integration-test-secret-key-0123456789abcdef';
}

const IDS = {
    admin: '00000000-0000-4000-8000-0000000001a1',
    customer: '00000000-0000-4000-8000-0000000001c1',
    location: '11111111-1111-4000-8000-000000000101',
    brand: 'f0000000-0000-4000-8000-0000000001f1',
    category: 'c0000000-0000-4000-8000-0000000001c1',
    model: 'd0000000-0000-4000-8000-0000000001d1',
    vehicle: 'a0000000-0000-4000-8000-000000000101',
};

let seqCounter = 1;
let windowOffsetDays = 30;

function nextResNumber(): string {
    const n = String(seqCounter++).padStart(6, '0');
    return `RES-2099-${n}`;
}

function nextWindow(futureDays?: number): { pickupAt: string; returnAt: string } {
    const startOffset = futureDays ?? (windowOffsetDays += 10);
    const pickup = new Date(Date.now() + startOffset * 86_400_000);
    const ret = new Date(pickup.getTime() + 3 * 86_400_000);
    return {
        pickupAt: pickup.toISOString(),
        returnAt: ret.toISOString(),
    };
}

async function insertReservation(
    db: Client,
    opts: {
        id?: string;
        reservationNumber?: string;
        status: string;
        pickupAt?: string;
        returnAt?: string;
        totalAmount?: number;
        depositAmount?: number;
        paidAt?: Date | null;
        handoverAt?: Date | null;
        returnConfirmedAt?: Date | null;
        paymentDeadlineAt?: Date | null;
        depositRefundStatus?: string;
        agencyPaymentStatus?: string | null;
        isDemoPayment?: boolean;
        stripePaymentIntentId?: string | null;
        stripeRefundId?: string | null;
    },
): Promise<{ id: string; reservationNumber: string }> {
    const id = opts.id ?? randomUUID();
    const reservationNumber = opts.reservationNumber ?? nextResNumber();
    const win =
        opts.pickupAt && opts.returnAt
            ? { pickupAt: opts.pickupAt, returnAt: opts.returnAt }
            : nextWindow();

    await db.query(
        `INSERT INTO reservations (
            id,
            reservation_number,
            customer_id,
            vehicle_id,
            pickup_at,
            return_at,
            rental_days,
            daily_price,
            deposit_amount,
            total_amount,
            status,
            paid_at,
            handover_at,
            return_confirmed_at,
            payment_deadline_at,
            deposit_refund_status,
            agency_payment_status,
            is_demo_payment,
            stripe_payment_intent_id,
            stripe_refund_id
        ) VALUES (
            $1, $2, $3, $4, $5::timestamptz, $6::timestamptz, 3, 400, $7, $8,
            $9::reservation_status, $10, $11, $12, $13, $14, $15, $16, $17, $18
        )`,
        [
            id,
            reservationNumber,
            IDS.customer,
            IDS.vehicle,
            win.pickupAt,
            win.returnAt,
            opts.depositAmount ?? 1500,
            opts.totalAmount ?? 1200,
            opts.status,
            opts.paidAt ?? null,
            opts.handoverAt ?? null,
            opts.returnConfirmedAt ?? null,
            opts.paymentDeadlineAt ?? null,
            opts.depositRefundStatus ?? 'none',
            opts.agencyPaymentStatus ?? null,
            opts.isDemoPayment ?? false,
            opts.stripePaymentIntentId ?? null,
            opts.stripeRefundId ?? null,
        ],
    );

    return { id, reservationNumber };
}

describe('Automatic Reservation Archiving (Disposable DB Integration)', () => {
    let database: DisposableDatabase;
    let db: Client;
    let app: INestApplication;
    let dataSource: DataSource;
    let autoArchive: ReservationAutoArchiveService;
    let reservationsService: ReservationsService;
    let reservationsAdminService: ReservationsAdminService;
    let stripePaymentService: StripePaymentService;
    let riskMonitor: OperationsRiskMonitorService;

    beforeAll(async () => {
        database = await openDisposableDatabase(TEST_DB);
        db = database.db;

        const hash = await argon2.hash('AutoArchiveTest123!');
        await db.query(
            `INSERT INTO users (id, email, password_hash, role, status, first_name, last_name)
             VALUES
               ($1, 'admin.archive@luxury.test', $3, 'admin', 'active', 'Admin', 'Tester'),
               ($2, 'cust.archive@luxury.test', $3, 'customer', 'active', 'Client', 'Tester')`,
            [IDS.admin, IDS.customer, hash],
        );
        await db.query(
            `INSERT INTO customer_profiles (user_id, date_of_birth, license_number, license_country, license_issued_on, license_expires_on)
             VALUES ($1, '1991-04-12', 'HU-ARC-001', 'HU', '2018-01-01', '2035-01-01')`,
            [IDS.customer],
        );
        await db.query(
            `INSERT INTO rental_locations (id, code, name, category, city, country, can_pickup, can_dropoff, enabled, address)
             VALUES ($1, 'BUD-ARC', 'Budapest Flagship', 'showroom', 'Budapest', 'Hongrie', true, true, true, '{"city":"Budapest","street":"Andrassy 1"}')`,
            [IDS.location],
        );
        await db.query(`INSERT INTO brands (id, name) VALUES ($1, 'Porsche')`, [IDS.brand]);
        await db.query(`INSERT INTO categories (id, name) VALUES ($1, 'Supercar')`, [IDS.category]);
        await db.query(
            `INSERT INTO vehicle_models (id, brand_id, category_id, name) VALUES ($1, $2, $3, '911 GT3')`,
            [IDS.model, IDS.brand, IDS.category],
        );
        await db.query(
            `INSERT INTO vehicles (id, model_id, manufacture_year, license_plate, vin, transmission, fuel_type, daily_price, security_deposit, vehicle_value, status, home_location_id)
             VALUES ($1, $2, 2025, 'LUX-ARC-01', 'VINARCHIVE0000001', 'automatic', 'petrol', 400, 1500, 220000, 'active', $3)`,
            [IDS.vehicle, IDS.model, IDS.location],
        );

        const { AppModule } = await import('../src/app.module.js');
        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();

        dataSource = moduleRef.get(DataSource);
        // Safety assertion: verify Nest connected exclusively to the disposable DB.
        expect((dataSource.options as { database?: string }).database).toBe(TEST_DB);

        autoArchive = moduleRef.get(ReservationAutoArchiveService);
        reservationsService = moduleRef.get(ReservationsService);
        reservationsAdminService = moduleRef.get(ReservationsAdminService);
        stripePaymentService = moduleRef.get(StripePaymentService);
        riskMonitor = moduleRef.get(OperationsRiskMonitorService);
    }, 240_000);

    afterAll(async () => {
        await app?.close();
        if (database) await closeDisposableDatabase(database);
    });

    it('1. automatically archives an unpaid awaiting_payment reservation upon automatic deadline expiration', async () => {
        const overdue = await insertReservation(db, {
            status: 'awaiting_payment',
            paymentDeadlineAt: new Date(Date.now() - 15 * 60_000),
        });

        const { expiredCount } = await stripePaymentService.expireOverdueAwaitingPayments();
        expect(expiredCount).toBeGreaterThanOrEqual(1);

        const rowRes = await db.query(
            `SELECT status::text AS status, archived_at, archived_by, total_amount::text AS total_amount
             FROM reservations WHERE id = $1`,
            [overdue.id],
        );
        expect(rowRes.rows[0].status).toBe('cancelled_unpaid');
        expect(rowRes.rows[0].archived_at).not.toBeNull();
        expect(rowRes.rows[0].archived_by).toBeNull();
        expect(rowRes.rows[0].total_amount).toBe('1200.00');

        const auditRes = await db.query(
            `SELECT action, new_values->>'source' AS source
             FROM audit_logs
             WHERE entity_type = 'reservation' AND entity_id = $1 AND action = 'RESERVATION_AUTO_ARCHIVED'`,
            [overdue.id],
        );
        expect(auditRes.rows.length).toBe(1);
    });

    it('2. immediately auto-archives when admin rejects a pending reservation', async () => {
        const pending = await insertReservation(db, { status: 'pending' });

        const rejected = await reservationsAdminService.rejectReservation(
            pending.reservationNumber,
            IDS.admin,
            'Driver documentation incomplete',
        );

        expect(rejected.status).toBe('rejected');
        expect(rejected.archivedAt).not.toBeNull();
        expect(rejected.archivedBy).toBeNull();

        const dbRow = await db.query(
            `SELECT status::text AS status, archived_at, archived_by, decision_reason
             FROM reservations WHERE id = $1`,
            [pending.id],
        );
        expect(dbRow.rows[0].status).toBe('rejected');
        expect(dbRow.rows[0].archived_at).not.toBeNull();
        expect(dbRow.rows[0].archived_by).toBeNull();
        expect(dbRow.rows[0].decision_reason).toBe('Driver documentation incomplete');
    });

    it('3. automatically archives clean finalized expired reservations even when pickup dates are in 2027, without changing status', async () => {
        const expired2027 = await insertReservation(db, {
            status: 'expired',
            pickupAt: '2027-03-10T10:00:00Z',
            returnAt: '2027-03-14T10:00:00Z',
            paymentDeadlineAt: new Date(Date.now() - 2 * 3600_000),
        });

        const sweep = await autoArchive.reconcileFinalizedReservations();
        expect(
            sweep.results.some((r) => r.reservationId === expired2027.id && r.archived),
        ).toBe(true);

        const dbRow = await db.query(
            `SELECT status::text AS status, archived_at, archived_by
             FROM reservations WHERE id = $1`,
            [expired2027.id],
        );
        expect(dbRow.rows[0].status).toBe('expired');
        expect(dbRow.rows[0].archived_at).not.toBeNull();
        expect(dbRow.rows[0].archived_by).toBeNull();
    });

    it('4. immediately auto-archives when customer cancels an unpaid pending reservation', async () => {
        const unpaidPending = await insertReservation(db, { status: 'pending' });

        const cancelled = await reservationsService.cancelMyReservation(
            IDS.customer,
            unpaidPending.reservationNumber,
        );

        expect(cancelled.status).toBe('cancelled');
        expect(cancelled.archivedAt).not.toBeNull();
        expect(cancelled.archivedBy).toBeNull();
    });

    it('5. executes OperationsRiskMonitorService.executeCancelExpired and auto-archives clean expired unpaid bookings', async () => {
        const overdueAwaiting = await insertReservation(db, {
            status: 'awaiting_payment',
            paymentDeadlineAt: new Date(Date.now() - 3600_000),
        });

        const outcome = await riskMonitor.executeCancelExpired(
            {
                reservationNumber: overdueAwaiting.reservationNumber,
                confirmed: true,
                reason: 'Risk monitor cleanup of overdue awaiting_payment booking',
            },
            IDS.admin,
        );

        expect(outcome.success).toBe(true);
        expect(outcome.newStatus).toBe('cancelled_unpaid');

        const dbRow = await db.query(
            `SELECT status::text AS status, archived_at FROM reservations WHERE id = $1`,
            [overdueAwaiting.id],
        );
        expect(dbRow.rows[0].status).toBe('cancelled_unpaid');
        expect(dbRow.rows[0].archived_at).not.toBeNull();
    });

    it('6. blocks auto-archiving when a cancelled reservation has unsettled payment or pending/failed refund', async () => {
        const unsettled = await insertReservation(db, {
            status: 'cancelled',
            paidAt: new Date(),
            depositRefundStatus: 'pending',
            stripePaymentIntentId: 'pi_test_unsettled_01',
        });

        await db.query(
            `INSERT INTO payments (reservation_id, type, method, amount, reference, recorded_by, provider)
             VALUES ($1, 'rental_payment', 'card', 1200.00, 'pi_test_unsettled_01', $2, 'stripe')`,
            [unsettled.id, IDS.customer],
        );

        const evalRes = await dataSource.transaction((manager) =>
            autoArchive.archiveIfEligibleInManager(manager, unsettled.id, {
                source: 'test_unsettled',
            }),
        );
        expect(evalRes.eligible).toBe(false);
        expect(evalRes.archived).toBe(false);
        expect(evalRes.blockers).toContain('unsettled_payment_or_pending_refund');

        // Confirm preview reports the exclusion accurately and row stays unarchived.
        const preview = await autoArchive.previewUnarchivedFinalized();
        const item = preview.excluded.find((e) => e.reservationId === unsettled.id);
        expect(item).toBeDefined();
        expect(item?.blockers).toContain('unsettled_payment_or_pending_refund');

        // Also stays unarchived when refundStatus is refund_failed even before sweep.
        await db.query(
            `UPDATE reservations SET deposit_refund_status = 'refund_failed' WHERE id = $1`,
            [unsettled.id],
        );
        await autoArchive.reconcileFinalizedReservations();
        const stillOpen = await db.query(
            `SELECT archived_at FROM reservations WHERE id = $1`,
            [unsettled.id],
        );
        expect(stillOpen.rows[0].archived_at).toBeNull();
    });

    it('7. blocks auto-archiving on unresolved chargeback/dispute and auto-archives automatically once refunded and dispute closes won', async () => {
        const pi = 'pi_dispute_lifecycle_01';
        const disputed = await insertReservation(db, {
            status: 'cancelled',
            paidAt: new Date(),
            depositRefundStatus: 'pending',
            stripePaymentIntentId: pi,
        });

        await db.query(
            `INSERT INTO payments (reservation_id, type, method, amount, reference, recorded_by, provider)
             VALUES ($1, 'rental_payment', 'card', 1200.00, $2, $3, 'stripe')`,
            [disputed.id, `${pi}_rental`, IDS.customer],
        );
        await db.query(
            `INSERT INTO stripe_processed_events (event_id, event_type, reservation_id, payload)
             VALUES ($1, 'charge.dispute.created', $2, $3::jsonb)`,
            [
                `evt_dispute_open_${randomUUID()}`,
                disputed.id,
                JSON.stringify({
                    id: 'evt_open',
                    type: 'charge.dispute.created',
                    data: {
                        object: {
                            id: 'dp_test_01',
                            payment_intent: pi,
                            status: 'needs_response',
                            metadata: { reservationId: disputed.id },
                        },
                    },
                }),
            ],
        );

        const blockedOutcome = await autoArchive.tryAutoArchiveReservation(disputed.id);
        expect(blockedOutcome?.eligible).toBe(false);
        expect(blockedOutcome?.archived).toBe(false);
        expect(blockedOutcome?.blockers).toContain('unresolved_chargeback_or_dispute');

        // Settle the refund in the append-only ledger and deliver a dispute.closed (won) webhook.
        await db.query(
            `INSERT INTO payments (reservation_id, type, method, amount, reference, recorded_by, provider)
             VALUES ($1, 'refund', 'card', 1200.00, $2, $3, 'stripe')`,
            [disputed.id, `${pi}_refund`, IDS.admin],
        );
        await db.query(
            `UPDATE reservations SET deposit_refund_status = 'refunded', stripe_refund_id = 're_test_01' WHERE id = $1`,
            [disputed.id],
        );

        const payload = JSON.stringify({
            id: `evt_dispute_closed_${randomUUID()}`,
            type: 'charge.dispute.closed',
            data: {
                object: {
                    id: 'dp_test_01',
                    payment_intent: pi,
                    status: 'won',
                    metadata: { reservationId: disputed.id },
                },
            },
        });
        await stripePaymentService.handleWebhookEvent(
            payload,
            Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }),
        );

        const resolvedRow = await db.query(
            `SELECT archived_at, archived_by FROM reservations WHERE id = $1`,
            [disputed.id],
        );
        expect(resolvedRow.rows[0].archived_at).not.toBeNull();
        expect(resolvedRow.rows[0].archived_by).toBeNull();
    });

    it('8. blocks auto-archiving for held security deposits, active rentals, unconfirmed handover, ongoing transport missions, agency payment review, unresolved returns, and pending preparations', async () => {
        // 8a. Held security deposit
        const heldDep = await insertReservation(db, { status: 'cancelled' });
        await db.query(
            `INSERT INTO payments (reservation_id, type, method, amount, reference, recorded_by, provider)
             VALUES ($1, 'deposit_payment', 'card', 1500.00, 'dep_held_01', $2, 'stripe')`,
            [heldDep.id, IDS.customer],
        );
        await db.query(
            `INSERT INTO security_deposits (reservation_id, amount, status, held_at)
             VALUES ($1, 1500.00, 'held', now())`,
            [heldDep.id],
        );

        // 8b. Active rental
        const activeRental = await insertReservation(db, { status: 'cancelled_unpaid' });
        await db.query(
            `INSERT INTO rentals (reservation_id, status, started_at, expected_return_at, opened_by)
             VALUES ($1, 'active', now() - interval '1 day', now() + interval '2 days', $2)`,
            [activeRental.id, IDS.admin],
        );

        // 8c. Unconfirmed handover
        const unconfirmedHandover = await insertReservation(db, {
            status: 'cancelled_unpaid',
            handoverAt: new Date(Date.now() - 3600_000),
            returnConfirmedAt: null,
        });

        // 8d. Ongoing transport mission
        const activeMission = await insertReservation(db, { status: 'cancelled' });
        await db.query(
            `INSERT INTO transport_missions (
                type, reservation_id, vehicle_id, origin_kind, origin_location_id,
                destination_kind, destination_address, planned_start, planned_end, state, created_by
             ) VALUES (
                'DELIVERY', $1, $2, 'LOCATION', $3,
                'ADDRESS', '{"city":"Budapest","street":"Kossuth 5"}',
                now(), now() + interval '2 hours', 'in_progress', $4
             )`,
            [activeMission.id, IDS.vehicle, IDS.location, IDS.admin],
        );

        // 8e. Pending agency manual payment review
        const pendingAgency = await insertReservation(db, {
            status: 'expired',
            agencyPaymentStatus: 'agency_payment_requested',
        });

        // 8f. Unresolved return obligation
        const unresolvedReturn = await insertReservation(db, { status: 'cancelled' });
        const closedRentalRes = await db.query(
            `INSERT INTO rentals (reservation_id, status, started_at, expected_return_at, returned_at, closed_at, opened_by, closed_by)
             VALUES ($1, 'closed', now() - interval '3 days', now() - interval '1 day', now() - interval '1 day', now() - interval '1 day', $2, $2)
             RETURNING id`,
            [unresolvedReturn.id, IDS.admin],
        );
        await db.query(
            `INSERT INTO vehicle_returns (
                rental_id, reservation_id, vehicle_id, customer_id, scenario,
                scheduled_return_at, return_location_id, status, awaiting_preparation, created_by
             ) VALUES (
                $1, $2, $3, $4, 'AGENCY', now(), $5, 'pending', true, $6
             )`,
            [closedRentalRes.rows[0].id, unresolvedReturn.id, IDS.vehicle, IDS.customer, IDS.location, IDS.admin],
        );

        // 8g. Pending vehicle preparation
        const pendingPrep = await insertReservation(db, { status: 'rejected' });
        await db.query(
            `INSERT INTO vehicle_preparations (vehicle_id, reservation_id, status, created_by)
             VALUES ($1, $2, 'cleaning', $3)`,
            [IDS.vehicle, pendingPrep.id, IDS.admin],
        );

        await autoArchive.reconcileFinalizedReservations();
        const preview = await autoArchive.previewUnarchivedFinalized();

        const blockerFor = (resId: string) =>
            preview.excluded.find((x) => x.reservationId === resId)?.blockers ?? [];

        expect(blockerFor(heldDep.id)).toContain('pending_deposit_settlement');
        expect(blockerFor(activeRental.id)).toContain('active_rental');
        expect(blockerFor(unconfirmedHandover.id)).toContain('unconfirmed_handover');
        expect(blockerFor(activeMission.id)).toContain('ongoing_transport_mission');
        expect(blockerFor(pendingAgency.id)).toContain('pending_agency_payment_review');
        expect(blockerFor(unresolvedReturn.id)).toContain('unresolved_return_obligation');
        expect(blockerFor(pendingPrep.id)).toContain('pending_vehicle_preparation');
    });

    it('9. never auto-archives non-finalized active reservations (pending, awaiting_payment, confirmed, active_rental, converted)', async () => {
        const activeIds: string[] = [];
        for (const status of [
            'pending',
            'awaiting_payment',
            'confirmed',
            'active_rental',
            'converted',
        ]) {
            const res = await insertReservation(db, {
                status,
                paymentDeadlineAt: new Date(Date.now() + 7200_000),
            });
            activeIds.push(res.id);
        }

        await autoArchive.reconcileFinalizedReservations();

        const rows = await db.query(
            `SELECT id, archived_at FROM reservations WHERE id = ANY($1::uuid[])`,
            [activeIds],
        );
        expect(rows.rows.every((r) => r.archived_at === null)).toBe(true);
    });

    it('10. reconciliation is strictly idempotent under repeated and concurrent executions without duplicate audit logs', async () => {
        const cleanRejected = await insertReservation(db, { status: 'rejected' });
        const cleanExpired = await insertReservation(db, { status: 'expired' });

        // Concurrent parallel reconciliation calls must safely lock rows with FOR UPDATE SKIP LOCKED.
        await Promise.all([
            autoArchive.reconcileFinalizedReservations(),
            autoArchive.reconcileFinalizedReservations(),
            autoArchive.tryAutoArchiveReservation(cleanRejected.id),
            autoArchive.tryAutoArchiveReservation(cleanExpired.id),
        ]);

        // Run a second sequential sweep immediately afterward.
        const secondSweep = await autoArchive.reconcileFinalizedReservations();
        expect(
            secondSweep.results.filter(
                (r) =>
                    (r.reservationId === cleanRejected.id || r.reservationId === cleanExpired.id) &&
                    r.archived,
            ).length,
        ).toBe(0);

        const logs = await db.query(
            `SELECT entity_id, COUNT(*)::int AS cnt
             FROM audit_logs
             WHERE entity_type = 'reservation'
               AND entity_id = ANY($1::uuid[])
               AND action = 'RESERVATION_AUTO_ARCHIVED'
             GROUP BY entity_id`,
            [[cleanRejected.id, cleanExpired.id]],
        );
        expect(logs.rows).toHaveLength(2);
        for (const r of logs.rows) {
            expect(r.cnt).toBe(1);
        }
    });

    it('11. respects manual restoreReservation from scheduled sweeps while allowing manual archiveReservation and preserving status/financials', async () => {
        const cleanExp = await insertReservation(db, { status: 'expired' });
        await autoArchive.reconcileFinalizedReservations();

        const beforeRestore = await db.query(
            `SELECT archived_at, archived_by FROM reservations WHERE id = $1`,
            [cleanExp.id],
        );
        expect(beforeRestore.rows[0].archived_at).not.toBeNull();
        expect(beforeRestore.rows[0].archived_by).toBeNull();

        // Admin manually restores the auto-archived record -> moves back to Current (archived_at = NULL).
        const restored = await reservationsAdminService.restoreReservation(
            cleanExp.reservationNumber,
            IDS.admin,
        );
        expect(restored.archivedAt).toBeNull();
        expect(restored.status).toBe('expired');

        // Scheduled reconciliation must NOT fight admin's manual restore decision.
        await autoArchive.reconcileFinalizedReservations();
        const afterSweep = await db.query(
            `SELECT archived_at, status::text AS status FROM reservations WHERE id = $1`,
            [cleanExp.id],
        );
        expect(afterSweep.rows[0].archived_at).toBeNull();
        expect(afterSweep.rows[0].status).toBe('expired');

        // Admin can still manually re-archive a clean finalized expired record.
        const reArchived = await reservationsAdminService.archiveReservation(
            cleanExp.reservationNumber,
            IDS.admin,
        );
        expect(reArchived.archivedAt).not.toBeNull();
        expect(reArchived.archivedBy).toBe(IDS.admin);
        expect(reArchived.status).toBe('expired');
    });
});
