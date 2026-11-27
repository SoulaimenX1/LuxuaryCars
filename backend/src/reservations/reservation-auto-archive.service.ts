import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';

export const AUTO_ARCHIVE_TARGET_STATUSES = [
    'cancelled',
    'cancelled_unpaid',
    'rejected',
    'expired',
] as const;

export type AutoArchiveTargetStatus = (typeof AUTO_ARCHIVE_TARGET_STATUSES)[number];

export type ArchiveBlockerCode =
    | 'already_archived'
    | 'ineligible_status'
    | 'manually_restored'
    | 'active_rental'
    | 'unclosed_rental'
    | 'unconfirmed_handover'
    | 'ongoing_transport_mission'
    | 'open_handover_record'
    | 'open_collection_request'
    | 'open_operational_delay'
    | 'open_incident'
    | 'pending_agency_payment_review'
    | 'unsettled_payment_or_pending_refund'
    | 'pending_deposit_settlement'
    | 'unresolved_chargeback_or_dispute'
    | 'unresolved_return_obligation'
    | 'pending_vehicle_preparation'
    | 'draft_invoice_pending';

export interface ArchiveEvaluationResult {
    reservationId: string;
    reservationNumber: string;
    status: string;
    archivedAt: Date | null;
    eligible: boolean;
    archived: boolean;
    blockers: ArchiveBlockerCode[];
}

export interface AutoArchiveContext {
    source?: string;
    reason?: string;
    respectManualRestore?: boolean;
}

export interface ReconciliationSummary {
    scannedCount: number;
    archivedCount: number;
    skippedCount: number;
    results: ArchiveEvaluationResult[];
}

export interface ArchivePreviewSummary {
    totalCandidates: number;
    eligibleCount: number;
    excludedCount: number;
    exclusionReasonCounts: Record<string, number>;
    eligible: ArchiveEvaluationResult[];
    excluded: ArchiveEvaluationResult[];
}

interface LockedReservationRow {
    id: string;
    reservation_number: string;
    status: string;
    archived_at: Date | null;
    archived_by: string | null;
    paid_at: Date | null;
    handover_at: Date | null;
    return_confirmed_at: Date | null;
    total_amount: string;
    deposit_amount: string;
    deposit_refund_status: string | null;
    agency_payment_status: string | null;
    is_demo_payment: boolean | null;
    stripe_payment_intent_id: string | null;
    stripe_refund_id: string | null;
}

interface OptionalTablesAvailability {
    transportMissions: boolean;
    vehicleReturns: boolean;
    vehiclePreparations: boolean;
    stripeProcessedEvents: boolean;
    incidents: boolean;
    operationalDelays: boolean;
    customerHandovers: boolean;
    collectionRequests: boolean;
}

function cents(value: unknown): number {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed)) return 0;
    return Math.round(parsed * 100);
}

@Injectable()
export class ReservationAutoArchiveService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(ReservationAutoArchiveService.name);
    private readonly scanIntervalMs: number;
    private timer: ReturnType<typeof setInterval> | undefined;
    private activeSweep: Promise<ReconciliationSummary> | undefined;

    constructor(
        private readonly dataSource: DataSource,
        @Optional() private readonly config?: ConfigService,
    ) {
        const configured = Number(
            this.config?.get<number>('AUTO_ARCHIVE_SCAN_INTERVAL_MS', 30_000) ??
                process.env.AUTO_ARCHIVE_SCAN_INTERVAL_MS ??
                30_000,
        );
        this.scanIntervalMs =
            Number.isFinite(configured) && configured >= 1_000 ? configured : 30_000;
    }

    onModuleInit(): void {
        if (
            process.env.NODE_ENV === 'test' ||
            process.env.DISABLE_AUTO_ARCHIVE_SCHEDULER === 'true'
        ) {
            return;
        }
        this.startScheduler();
    }

    async onModuleDestroy(): Promise<void> {
        await this.stopScheduler();
    }

    startScheduler(intervalMs = this.scanIntervalMs): void {
        if (this.timer) return;
        void this.runScheduledTick();
        this.timer = setInterval(() => {
            void this.runScheduledTick();
        }, intervalMs);
        this.timer.unref?.();
        this.logger.log(
            `Automatic reservation archive reconciliation active (interval: ${intervalMs}ms).`,
        );
    }

    async stopScheduler(): Promise<void> {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
        await this.activeSweep?.catch(() => undefined);
    }

    private async runScheduledTick(): Promise<void> {
        if (this.activeSweep) return;
        await this.reconcileFinalizedReservations().catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error(`Scheduled reservation auto-archive scan failed: ${msg}`);
        });
    }

    /**
     * Evaluate and automatically archive a single reservation inside an existing transaction.
     * Reuses reservations.archived_at / archived_by (NULL for system) and records an audit entry.
     */
    async archiveIfEligibleInManager(
        manager: EntityManager,
        reservationId: string,
        context: AutoArchiveContext = {},
    ): Promise<ArchiveEvaluationResult> {
        return this.processSingleReservation(manager, reservationId, {
            commitArchive: true,
            respectManualRestore: context.respectManualRestore ?? false,
            skipLocked: false,
            source: context.source ?? 'lifecycle_transition',
            reason:
                context.reason ??
                'Reservation automatically archived upon entering an eligible finalized state.',
        });
    }

    /**
     * Check pure operational eligibility (used before manual archiving of finalized statuses).
     */
    async getOperationalBlockersInManager(
        manager: EntityManager,
        reservationId: string,
    ): Promise<ArchiveBlockerCode[]> {
        const result = await this.processSingleReservation(manager, reservationId, {
            commitArchive: false,
            respectManualRestore: false,
            skipLocked: false,
            source: 'eligibility_check',
            reason: 'Operational eligibility check',
        });
        return result.blockers.filter((b) => b !== 'already_archived');
    }

    /**
     * Safely attempt automatic archiving in a standalone ACID transaction after a committed state transition.
     */
    async tryAutoArchiveReservation(
        reservationId: string,
        context: AutoArchiveContext = {},
    ): Promise<ArchiveEvaluationResult | null> {
        try {
            return await this.dataSource.transaction((manager) =>
                this.archiveIfEligibleInManager(manager, reservationId, context),
            );
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.warn(
                `Auto-archive evaluation skipped/failed for reservation ${reservationId}: ${msg}`,
            );
            return null;
        }
    }

    /**
     * Trigger reconciliation for any finalized unarchived reservations associated with a payment intent.
     */
    async tryAutoArchiveByPaymentIntent(
        paymentIntentId: string,
        context: AutoArchiveContext = {},
    ): Promise<number> {
        if (!paymentIntentId) return 0;
        const rows: { id: string }[] = await this.dataSource.query(
            `SELECT id
             FROM reservations
             WHERE stripe_payment_intent_id = $1
               AND archived_at IS NULL
               AND status = ANY($2::reservation_status[])`,
            [paymentIntentId, [...AUTO_ARCHIVE_TARGET_STATUSES]],
        );
        let archivedCount = 0;
        for (const row of rows) {
            const res = await this.tryAutoArchiveReservation(row.id, {
                source: context.source ?? 'stripe_settlement_webhook',
                reason:
                    context.reason ??
                    'Finalized reservation automatically archived after settlement/dispute update.',
                respectManualRestore: true,
            });
            if (res?.archived) archivedCount += 1;
        }
        return archivedCount;
    }

    /**
     * Scheduled & manual idempotent batch reconciliation for finalized unarchived reservations.
     * Uses row-level FOR UPDATE SKIP LOCKED inside per-reservation transactions so concurrent runs
     * never race or duplicate audit logs.
     */
    async reconcileFinalizedReservations(limit = 200): Promise<ReconciliationSummary> {
        if (this.activeSweep) {
            return this.activeSweep;
        }

        const run = async (): Promise<ReconciliationSummary> => {
            const candidates: { id: string }[] = await this.dataSource.query(
                `SELECT id
                 FROM reservations
                 WHERE archived_at IS NULL
                   AND status = ANY($1::reservation_status[])
                 ORDER BY updated_at ASC, created_at ASC
                 LIMIT $2`,
                [[...AUTO_ARCHIVE_TARGET_STATUSES], limit],
            );

            const results: ArchiveEvaluationResult[] = [];
            let archivedCount = 0;
            let skippedCount = 0;

            for (const candidate of candidates) {
                const outcome = await this.dataSource.transaction((manager) =>
                    this.processSingleReservation(manager, candidate.id, {
                        commitArchive: true,
                        respectManualRestore: true,
                        skipLocked: true,
                        source: 'scheduled_reconciliation',
                        reason:
                            'Automatically archived during finalized reservation reconciliation sweep.',
                    }),
                );

                results.push(outcome);
                if (outcome.archived) {
                    archivedCount += 1;
                } else {
                    skippedCount += 1;
                }
            }

            if (archivedCount > 0) {
                this.logger.log(
                    `Auto-archived ${archivedCount} finalized reservation(s) (${skippedCount} excluded/skipped out of ${candidates.length} candidates).`,
                );
            }

            return {
                scannedCount: candidates.length,
                archivedCount,
                skippedCount,
                results,
            };
        };

        this.activeSweep = run();
        try {
            return await this.activeSweep;
        } finally {
            this.activeSweep = undefined;
        }
    }

    /**
     * Read-only diagnostic preview reporting which currently unarchived finalized reservations
     * are eligible for archiving vs excluded (and why), without modifying any records.
     */
    async previewUnarchivedFinalized(limit = 500): Promise<ArchivePreviewSummary> {
        const candidates: { id: string }[] = await this.dataSource.query(
            `SELECT id
             FROM reservations
             WHERE archived_at IS NULL
               AND status = ANY($1::reservation_status[])
             ORDER BY created_at ASC
             LIMIT $2`,
            [[...AUTO_ARCHIVE_TARGET_STATUSES], limit],
        );

        const eligible: ArchiveEvaluationResult[] = [];
        const excluded: ArchiveEvaluationResult[] = [];
        const exclusionReasonCounts: Record<string, number> = {};

        for (const candidate of candidates) {
            const evaluation = await this.dataSource.transaction((manager) =>
                this.processSingleReservation(manager, candidate.id, {
                    commitArchive: false,
                    respectManualRestore: false,
                    skipLocked: false,
                    source: 'read_only_preview',
                    reason: 'Read-only preview evaluation',
                }),
            );
            if (evaluation.eligible) {
                eligible.push(evaluation);
            } else {
                excluded.push(evaluation);
                for (const blocker of evaluation.blockers) {
                    exclusionReasonCounts[blocker] =
                        (exclusionReasonCounts[blocker] ?? 0) + 1;
                }
            }
        }

        return {
            totalCandidates: candidates.length,
            eligibleCount: eligible.length,
            excludedCount: excluded.length,
            exclusionReasonCounts,
            eligible,
            excluded,
        };
    }

    private async processSingleReservation(
        manager: EntityManager,
        reservationId: string,
        opts: {
            commitArchive: boolean;
            respectManualRestore: boolean;
            skipLocked: boolean;
            source: string;
            reason: string;
        },
    ): Promise<ArchiveEvaluationResult> {
        const lockClause = opts.skipLocked ? 'FOR UPDATE SKIP LOCKED' : 'FOR UPDATE';
        const rows: LockedReservationRow[] = await manager.query(
            `SELECT id, reservation_number, status::text AS status, archived_at, archived_by,
                    paid_at, handover_at, return_confirmed_at,
                    total_amount::text AS total_amount, deposit_amount::text AS deposit_amount,
                    deposit_refund_status, agency_payment_status, is_demo_payment,
                    stripe_payment_intent_id, stripe_refund_id
             FROM reservations
             WHERE id = $1::uuid
             ${lockClause}`,
            [reservationId],
        );

        const row = rows[0];
        if (!row) {
            return {
                reservationId,
                reservationNumber: '',
                status: 'unknown',
                archivedAt: null,
                eligible: false,
                archived: false,
                blockers: ['ineligible_status'],
            };
        }

        const blockers = await this.evaluateBlockers(manager, row, opts.respectManualRestore);
        const eligible = blockers.length === 0;

        if (!eligible || !opts.commitArchive) {
            return {
                reservationId: row.id,
                reservationNumber: row.reservation_number,
                status: row.status,
                archivedAt: row.archived_at,
                eligible,
                archived: false,
                blockers,
            };
        }

        const updateResult = await manager.query(
            `UPDATE reservations
             SET archived_at = COALESCE(archived_at, now()),
                 archived_by = NULL
             WHERE id = $1::uuid
               AND archived_at IS NULL
             RETURNING archived_at`,
            [row.id],
        );

        // TypeORM 1.x returns [[rows], affectedCount] for UPDATE ... RETURNING.
        const updateRows: { archived_at: Date }[] = Array.isArray(updateResult?.[0])
            ? updateResult[0]
            : updateResult;
        const rawArchivedAt = updateRows?.[0]?.archived_at ?? null;
        const archivedAt =
            rawArchivedAt instanceof Date
                ? rawArchivedAt
                : rawArchivedAt
                  ? new Date(rawArchivedAt)
                  : row.archived_at;
        const newlyArchived = Boolean(rawArchivedAt);

        if (newlyArchived) {
            await manager.query(
                `INSERT INTO audit_logs
                    (actor_id, action, entity_type, entity_id, old_values, new_values)
                 VALUES ($1::uuid, 'RESERVATION_AUTO_ARCHIVED', 'reservation', $2::uuid, $3::jsonb, $4::jsonb)`,
                [
                    null,
                    row.id,
                    JSON.stringify({
                        archivedAt: null,
                        status: row.status,
                    }),
                    JSON.stringify({
                        archivedAt: archivedAt instanceof Date ? archivedAt.toISOString() : archivedAt,
                        reservationNumber: row.reservation_number,
                        status: row.status,
                        source: opts.source,
                        reason: opts.reason,
                    }),
                ],
            );
        }

        return {
            reservationId: row.id,
            reservationNumber: row.reservation_number,
            status: row.status,
            archivedAt,
            eligible: true,
            archived: newlyArchived,
            blockers: [],
        };
    }

    private async evaluateBlockers(
        manager: EntityManager,
        row: LockedReservationRow,
        respectManualRestore: boolean,
    ): Promise<ArchiveBlockerCode[]> {
        const blockers: ArchiveBlockerCode[] = [];

        if (row.archived_at !== null) {
            blockers.push('already_archived');
        }

        if (
            !(AUTO_ARCHIVE_TARGET_STATUSES as readonly string[]).includes(row.status)
        ) {
            blockers.push('ineligible_status');
            return blockers;
        }

        if (respectManualRestore) {
            const latestArchiveEvent: {
                action: string;
                statusAtRestore?: string | null;
            }[] = await manager.query(
                `SELECT action, new_values->>'statusAtRestore' AS "statusAtRestore"
                 FROM audit_logs
                 WHERE entity_type = 'reservation'
                   AND entity_id = $1::uuid
                   AND action IN ('RESERVATION_AUTO_ARCHIVED', 'RESERVATION_ARCHIVED', 'RESERVATION_RESTORED')
                 ORDER BY id DESC
                 LIMIT 1`,
                [row.id],
            );
            const latest = latestArchiveEvent[0];
            if (
                latest?.action === 'RESERVATION_RESTORED' &&
                latest.statusAtRestore === row.status
            ) {
                blockers.push('manually_restored');
            }
        }

        if (row.agency_payment_status === 'agency_payment_requested') {
            blockers.push('pending_agency_payment_review');
        }

        if (row.handover_at !== null && row.return_confirmed_at === null) {
            blockers.push('unconfirmed_handover');
        }

        const tables = await this.getOptionalTables(manager);

        await this.checkRentalAndInvoiceBlockers(manager, row.id, blockers);
        await this.checkFinancialBlockers(manager, row, blockers);
        await this.checkDepositBlockers(manager, row.id, blockers);
        await this.checkOperationalTableBlockers(manager, row, tables, blockers);

        return Array.from(new Set(blockers));
    }

    private async getOptionalTables(
        manager: EntityManager,
    ): Promise<OptionalTablesAvailability> {
        const rows: OptionalTablesAvailability[] = await manager.query(`
            SELECT
                to_regclass('public.transport_missions') IS NOT NULL AS "transportMissions",
                to_regclass('public.vehicle_returns') IS NOT NULL AS "vehicleReturns",
                to_regclass('public.vehicle_preparations') IS NOT NULL AS "vehiclePreparations",
                to_regclass('public.stripe_processed_events') IS NOT NULL AS "stripeProcessedEvents",
                to_regclass('public.incidents') IS NOT NULL AS "incidents",
                to_regclass('public.operational_delays') IS NOT NULL AS "operationalDelays",
                to_regclass('public.customer_handovers') IS NOT NULL AS "customerHandovers",
                to_regclass('public.collection_requests') IS NOT NULL AS "collectionRequests"
        `);
        return (
            rows[0] ?? {
                transportMissions: false,
                vehicleReturns: false,
                vehiclePreparations: false,
                stripeProcessedEvents: false,
                incidents: false,
                operationalDelays: false,
                customerHandovers: false,
                collectionRequests: false,
            }
        );
    }

    private async checkRentalAndInvoiceBlockers(
        manager: EntityManager,
        reservationId: string,
        blockers: ArchiveBlockerCode[],
    ): Promise<void> {
        const rentals: { id: string; status: string }[] = await manager.query(
            `SELECT id, status::text AS status
             FROM rentals
             WHERE reservation_id = $1::uuid`,
            [reservationId],
        );

        for (const rental of rentals) {
            if (rental.status === 'active') {
                blockers.push('active_rental');
            } else if (rental.status !== 'closed') {
                blockers.push('unclosed_rental');
            }
        }

        if (rentals.length > 0) {
            const rentalIds = rentals.map((r) => r.id);
            const draftInvoices: { id: string }[] = await manager.query(
                `SELECT id
                 FROM invoices
                 WHERE rental_id = ANY($1::uuid[])
                   AND status = 'draft'
                 LIMIT 1`,
                [rentalIds],
            );
            if (draftInvoices[0]) {
                blockers.push('draft_invoice_pending');
            }
        }
    }

    private async checkFinancialBlockers(
        manager: EntityManager,
        row: LockedReservationRow,
        blockers: ArchiveBlockerCode[],
    ): Promise<void> {
        const payments: {
            type: string;
            method: string;
            provider: string | null;
            amount: string;
            reference: string | null;
            is_demo: boolean | null;
        }[] = await manager.query(
            `SELECT type::text AS type,
                    method::text AS method,
                    provider,
                    amount::text AS amount,
                    reference,
                    is_demo
             FROM payments
             WHERE reservation_id = $1::uuid`,
            [row.id],
        );

        const validPayments = payments.filter((p) => {
            const refLower = String(p.reference ?? '').toLowerCase();
            const isDemoEntry =
                Boolean(p.is_demo) ||
                p.method === 'manual_agency_demo' ||
                p.provider === 'manual_agency_demo' ||
                refLower.startsWith('demo-agency');
            if (isDemoEntry && row.agency_payment_status !== 'approved') {
                return false;
            }
            return true;
        });

        let rentalPaidCents = 0;
        let rentalRefundedCents = 0;
        let depositPaidCents = 0;
        let depositRefundedCents = 0;

        for (const p of validPayments) {
            const amountCents = cents(p.amount);
            if (p.type === 'rental_payment' || p.type === 'charge_payment') {
                rentalPaidCents += amountCents;
            } else if (p.type === 'refund') {
                rentalRefundedCents += amountCents;
            } else if (p.type === 'deposit_payment') {
                depositPaidCents += amountCents;
            } else if (p.type === 'deposit_refund') {
                depositRefundedCents += amountCents;
            }
        }

        const chargeRows: { total: string }[] = await manager.query(
            `SELECT COALESCE(SUM(ac.amount), 0)::text AS total
             FROM additional_charges ac
             JOIN rentals l ON l.id = ac.rental_id
             WHERE l.reservation_id = $1::uuid`,
            [row.id],
        );
        const rentalChargesCents = cents(chargeRows[0]?.total);

        const netRentalBalanceCents = rentalPaidCents - rentalRefundedCents;
        const netDepositBalanceCents = depositPaidCents - depositRefundedCents;

        if (netRentalBalanceCents !== rentalChargesCents) {
            blockers.push('unsettled_payment_or_pending_refund');
        }

        if (netDepositBalanceCents !== 0) {
            blockers.push('pending_deposit_settlement');
        }

        if (
            row.paid_at !== null &&
            rentalPaidCents === 0 &&
            !row.is_demo_payment &&
            !row.stripe_refund_id &&
            !['refunded', 'none'].includes(String(row.deposit_refund_status ?? 'none'))
        ) {
            blockers.push('unsettled_payment_or_pending_refund');
        }

        const refundStatus = String(row.deposit_refund_status ?? 'none').toLowerCase();
        if (
            ['pending', 'processing', 'refund_failed', 'disputed', 'chargeback'].includes(
                refundStatus,
            )
        ) {
            blockers.push('unsettled_payment_or_pending_refund');
        }
    }

    private async checkDepositBlockers(
        manager: EntityManager,
        reservationId: string,
        blockers: ArchiveBlockerCode[],
    ): Promise<void> {
        const deposits: {
            status: string;
            held_at: Date | null;
            released_at: Date | null;
        }[] = await manager.query(
            `SELECT status::text AS status, held_at, released_at
             FROM security_deposits
             WHERE reservation_id = $1::uuid`,
            [reservationId],
        );

        for (const dep of deposits) {
            if (dep.status === 'held') {
                blockers.push('pending_deposit_settlement');
            } else if (
                dep.status === 'pending' &&
                dep.held_at !== null &&
                dep.released_at === null
            ) {
                blockers.push('pending_deposit_settlement');
            }
        }
    }

    private async checkOperationalTableBlockers(
        manager: EntityManager,
        row: LockedReservationRow,
        tables: OptionalTablesAvailability,
        blockers: ArchiveBlockerCode[],
    ): Promise<void> {
        if (tables.transportMissions) {
            const activeMissions: { id: string }[] = await manager.query(
                `SELECT id
                 FROM transport_missions
                 WHERE reservation_id = $1::uuid
                   AND state IN ('created', 'assigned', 'accepted', 'in_progress', 'paused')
                 LIMIT 1`,
                [row.id],
            );
            if (activeMissions[0]) {
                blockers.push('ongoing_transport_mission');
            }
        }

        if (tables.vehicleReturns) {
            const openReturns: { id: string }[] = await manager.query(
                `SELECT id
                 FROM vehicle_returns
                 WHERE reservation_id = $1::uuid
                   AND (
                       status <> 'closed'
                       OR dispute = true
                       OR management_review = true
                       OR financial_review_flag = true
                       OR awaiting_preparation = true
                   )
                 LIMIT 1`,
                [row.id],
            );
            if (openReturns[0]) {
                blockers.push('unresolved_return_obligation');
            }
        }

        if (tables.vehiclePreparations) {
            const openPreparations: { id: string }[] = await manager.query(
                `SELECT id
                 FROM vehicle_preparations
                 WHERE reservation_id = $1::uuid
                   AND status NOT IN ('ready_for_service', 'cancelled')
                 LIMIT 1`,
                [row.id],
            );
            if (openPreparations[0]) {
                blockers.push('pending_vehicle_preparation');
            }
        }

        if (tables.incidents) {
            const openIncidents: { id: string }[] = await manager.query(
                `SELECT i.id
                 FROM incidents i
                 LEFT JOIN rentals l ON l.id = i.rental_id
                 WHERE (i.reservation_id = $1::uuid OR l.reservation_id = $1::uuid)
                   AND i.status NOT IN ('resolved', 'closed', 'rejected')
                 LIMIT 1`,
                [row.id],
            );
            if (openIncidents[0]) {
                blockers.push('open_incident');
            }
        }

        if (tables.operationalDelays) {
            const openDelays: { id: string }[] = await manager.query(
                `SELECT id
                 FROM operational_delays
                 WHERE reservation_id = $1::uuid
                   AND status NOT IN ('resolved', 'closed', 'cancelled')
                 LIMIT 1`,
                [row.id],
            );
            if (openDelays[0]) {
                blockers.push('open_operational_delay');
            }
        }

        if (tables.customerHandovers) {
            const openHandovers: { id: string }[] = await manager.query(
                `SELECT id
                 FROM customer_handovers
                 WHERE reservation_id = $1::uuid
                   AND status NOT IN ('completed', 'cancelled', 'failed', 'expired', 'closed')
                 LIMIT 1`,
                [row.id],
            );
            if (openHandovers[0]) {
                blockers.push('open_handover_record');
            }
        }

        if (tables.collectionRequests) {
            const openCollections: { id: string }[] = await manager.query(
                `SELECT id
                 FROM collection_requests
                 WHERE reservation_id = $1::uuid
                   AND status NOT IN ('completed', 'cancelled', 'failed', 'closed')
                 LIMIT 1`,
                [row.id],
            );
            if (openCollections[0]) {
                blockers.push('open_collection_request');
            }
        }

        if (tables.stripeProcessedEvents) {
            await this.checkStripeDisputeAndRefundEvents(manager, row, blockers);
        }
    }

    private async checkStripeDisputeAndRefundEvents(
        manager: EntityManager,
        row: LockedReservationRow,
        blockers: ArchiveBlockerCode[],
    ): Promise<void> {
        const events: {
            event_type: string;
            payload: any;
        }[] = await manager.query(
            `SELECT event_type, payload
             FROM stripe_processed_events
             WHERE reservation_id = $1::uuid
                OR payload->'data'->'object'->'metadata'->>'reservationId' = $1::text
                OR payload->'data'->'object'->'metadata'->>'reservationNumber' = $2
                OR (
                    $3::text IS NOT NULL
                    AND (
                        payload->'data'->'object'->>'payment_intent' = $3::text
                        OR payload->>'payment_intent' = $3::text
                        OR payload->'data'->'object'->>'id' = $3::text
                    )
                )
                OR (
                    $4::text IS NOT NULL
                    AND payload->'data'->'object'->>'id' = $4::text
                )
             ORDER BY created_at ASC, id ASC`,
            [
                row.id,
                row.reservation_number,
                row.stripe_payment_intent_id,
                row.stripe_refund_id,
            ],
        );

        const openDisputes = new Set<string>();
        let unresolvedFailedRefund = false;

        for (const evt of events) {
            const obj = evt.payload?.data?.object ?? evt.payload ?? {};
            if (evt.event_type.startsWith('charge.dispute.')) {
                const disputeKey = String(obj.id ?? obj.charge ?? obj.payment_intent ?? 'default');
                const disputeStatus = String(obj.status ?? '').toLowerCase();
                if (
                    evt.event_type === 'charge.dispute.closed' &&
                    ['won', 'warning_closed', 'funds_reinstated'].includes(disputeStatus)
                ) {
                    openDisputes.delete(disputeKey);
                } else if (evt.event_type === 'charge.dispute.funds_reinstated') {
                    openDisputes.delete(disputeKey);
                } else {
                    openDisputes.add(disputeKey);
                }
            } else if (evt.event_type === 'charge.refund.updated') {
                const refundStatus = String(obj.status ?? '').toLowerCase();
                if (['failed', 'pending', 'requires_action'].includes(refundStatus)) {
                    unresolvedFailedRefund = true;
                } else if (refundStatus === 'succeeded') {
                    unresolvedFailedRefund = false;
                }
            } else if (evt.event_type === 'charge.refunded') {
                unresolvedFailedRefund = false;
            }
        }

        if (openDisputes.size > 0) {
            blockers.push('unresolved_chargeback_or_dispute');
        }
        if (unresolvedFailedRefund) {
            blockers.push('unsettled_payment_or_pending_refund');
        }
    }
}
