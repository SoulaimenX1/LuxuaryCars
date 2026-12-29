import { cardPaymentMode } from './test-payments.js';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    Optional,
} from '@nestjs/common';
import {
    DataSource,
    EntityManager,
} from 'typeorm';
import { EmailOutboxService } from '../notifications/email-outbox.service.js';
import type { ManualPaymentDto } from './dto/manual-payment.dto.js';
import type { ReservationPaymentDto } from './dto/reservation-payment.dto.js';
import type {
    DepositHoldDto,
    DepositReceiptDto,
    DepositSettleDto,
} from './dto/deposit.dto.js';
import {
    buildPaymentReceiptPdf,
    buildRentalDocumentPdf,
    issueRentalInvoice,
} from './finance-documents.js';
import {
    computeReservationFinanceSummary,
    financeCents,
    queryCustomerReservationSummaries,
    queryCustomerReservationSummaryByNumber,
    queryFinanceOverview,
    queryRentalInfo,
    queryRentalSummary,
    queryReservationInfo,
    recordFinanceAudit,
    type DepositRow,
    type FinanceDatabase,
    type ReservationInfo,
} from './finance-ledger.queries.js';

const cents = financeCents;

@Injectable()
export class FinanceService {
    constructor(
        private readonly dataSource: DataSource,
        @Optional() private readonly emailOutbox?: EmailOutboxService,
    ) {}

    private async rental(
        db: FinanceDatabase,
        id: string,
        customerId?: string,
        lock = false,
    ) {
        return queryRentalInfo(db, id, customerId, lock);
    }

    private async reservation(
        db: FinanceDatabase,
        id: string,
        customerId?: string,
        lock = false,
    ) {
        return queryReservationInfo(db, id, customerId, lock);
    }

    private async audit(
        manager: EntityManager,
        actorId: string,
        action: string,
        entityType: string,
        entityId: string,
        values: Record<string, unknown>,
    ) {
        return recordFinanceAudit(
            manager,
            actorId,
            action,
            entityType,
            entityId,
            values,
        );
    }

    async summary(rentalId: string, customerId?: string) {
        return queryRentalSummary(this.dataSource, rentalId, customerId);
    }

    async reservationSummary(reservationId: string, customerId?: string) {
        return computeReservationFinanceSummary(
            this.dataSource,
            reservationId,
            customerId,
        );
    }

    async customerReservationSummaryByNumber(reservationNumber: string, customerId: string) {
        const summary = await queryCustomerReservationSummaryByNumber(
            this.dataSource,
            reservationNumber,
            customerId,
        );
        return { ...summary, cardPayment: cardPaymentMode() };
    }

    async customerReservationSummaries(customerId: string) {
        return queryCustomerReservationSummaries(this.dataSource, customerId);
    }

    async recordReservationPayment(
        adminId: string,
        reservationId: string,
        dto: ReservationPaymentDto,
    ) {
        return this.dataSource.transaction(async manager => {
            const reservation = await this.reservation(
                manager,
                reservationId,
                undefined,
                true,
            );
            if (
                dto.type === 'rental_payment' &&
                !['confirmed', 'converted'].includes(reservation.status)
            ) {
                throw new ConflictException(
                    'Payments can be recorded only for confirmed reservations',
                );
            }
            if (reservation.rentalStatus === 'closed') {
                throw new ConflictException(
                    'Closed rentals cannot receive manual changes',
                );
            }
            return this.appendPayment(
                manager,
                adminId,
                reservation,
                dto,
                reservation.rentalId,
            );
        });
    }

    async recordPayment(
        adminId: string,
        rentalId: string,
        dto: ManualPaymentDto,
    ) {
        return this.dataSource.transaction(async manager => {
            const rental = await this.rental(
                manager,
                rentalId,
                undefined,
                true,
            );
            if (rental.status === 'closed') {
                throw new ConflictException(
                    'Closed rentals cannot receive manual changes',
                );
            }
            const reservation = await this.reservation(
                manager,
                rental.reservationId,
                undefined,
                true,
            );
            return this.appendPayment(
                manager,
                adminId,
                reservation,
                dto,
                rental.id,
            );
        });
    }

    private async appendPayment(
        manager: EntityManager,
        adminId: string,
        reservation: ReservationInfo,
        dto: ManualPaymentDto | ReservationPaymentDto,
        rentalId: string | null,
    ) {
        const reference = dto.reference.trim();
        const duplicate: { id: string }[] = await manager.query(
            `SELECT id FROM payments
             WHERE reservation_id = $1::uuid
               AND type = $2 AND reference = $3
             LIMIT 1`,
            [reservation.id, dto.type, reference],
        );
        if (duplicate.length) {
            throw new ConflictException(
                'This payment reference has already been recorded',
            );
        }

        const paymentRows: { type: string; amount: string }[] =
            await manager.query(
                `SELECT type, amount FROM payments
                 WHERE reservation_id = $1::uuid
                   AND type IN ('rental_payment', 'charge_payment', 'refund')`,
                [reservation.id],
            );
        const netPaidCents = paymentRows.reduce(
            (sum, payment) =>
                sum + (payment.type === 'refund' ? -1 : 1) *
                    cents(payment.amount),
            0,
        );
        const charges: { amount: string }[] = rentalId
            ? await manager.query(
                `SELECT amount FROM additional_charges
                 WHERE rental_id = $1::uuid`,
                [rentalId],
            )
            : [];
        const dueCents = cents(reservation.totalAmount) +
            charges.reduce((sum, charge) => sum + cents(charge.amount), 0);
        const amountCents = cents(dto.amount);

        if (dto.type === 'refund' && amountCents > netPaidCents) {
            throw new BadRequestException(
                'Manual refund exceeds recorded rental and charge payments',
            );
        }
        if (
            dto.type !== 'refund' &&
            amountCents > Math.max(0, dueCents - netPaidCents)
        ) {
            throw new BadRequestException(
                'Payment exceeds the outstanding rental balance',
            );
        }

        const rows: { id: string }[] = await manager.query(
            `INSERT INTO payments
                (reservation_id, rental_id, type, method, amount,
                 reference, recorded_by, notes)
             VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::uuid, $8)
             RETURNING id`,
            [
                reservation.id,
                rentalId,
                dto.type,
                dto.method,
                (amountCents / 100).toFixed(2),
                reference,
                adminId,
                dto.notes?.trim() || null,
            ],
        );
        await this.audit(manager, adminId, 'FINANCIAL_PAYMENT_RECORDED', 'payment', rows[0].id, {
            reservationId: reservation.id,
            rentalId,
            type: dto.type,
            method: dto.method,
            amount: (amountCents / 100).toFixed(2),
            currency: 'EUR',
            reference,
        });
        return {
            paymentId: rows[0].id,
            recorded: true,
            processedExternally: false,
        };
    }

    async recordDepositReceipt(
        adminId: string,
        reservationId: string,
        dto: DepositReceiptDto,
    ) {
        return this.dataSource.transaction(async manager => {
            const reservation = await this.reservation(
                manager,
                reservationId,
                undefined,
                true,
            );
            if (
                !['confirmed', 'converted'].includes(reservation.status) ||
                reservation.rentalStatus === 'closed'
            ) {
                throw new ConflictException(
                    'A deposit receipt requires a confirmed, unsettled reservation',
                );
            }
            const requiredCents = cents(reservation.depositAmount);
            const amountCents = cents(dto.amount);
            if (requiredCents <= 0) {
                throw new ConflictException(
                    'No security deposit is required for this reservation',
                );
            }
            return this.appendDepositReceipt(
                manager,
                adminId,
                reservation,
                amountCents,
                dto.method,
                dto.reference,
            );
        });
    }

    private async appendDepositReceipt(
        manager: EntityManager,
        adminId: string,
        reservation: ReservationInfo,
        amountCents: number,
        method: DepositReceiptDto['method'],
        rawReference: string,
    ) {
        const reference = rawReference.trim();
        const requiredCents = cents(reservation.depositAmount);
        const deposits: DepositRow[] = await manager.query(
            `SELECT id, status, amount, retained_amount AS "retainedAmount",
                    retention_reason AS "retentionReason"
             FROM security_deposits
             WHERE reservation_id = $1::uuid
             FOR UPDATE`,
            [reservation.id],
        );
        if (
            deposits[0] &&
            ['released', 'partially_retained', 'retained'].includes(
                deposits[0].status,
            )
        ) {
            throw new ConflictException(
                'A settled security deposit cannot receive further funds',
            );
        }

        const receivedRows: { type: string; amount: string }[] =
            await manager.query(
                `SELECT type, amount FROM payments
                 WHERE reservation_id = $1::uuid
                   AND type IN ('deposit_payment', 'deposit_refund')`,
                [reservation.id],
            );
        const receivedCents = receivedRows.reduce(
            (sum, payment) =>
                sum + (payment.type === 'deposit_refund' ? -1 : 1) *
                    cents(payment.amount),
            0,
        );
        const outstandingCents = Math.max(0, requiredCents - receivedCents);
        if (amountCents > outstandingCents) {
            throw new BadRequestException(
                'Deposit receipt exceeds the outstanding security deposit',
            );
        }
        const duplicate: { id: string }[] = await manager.query(
            `SELECT id FROM payments
             WHERE reservation_id = $1::uuid
               AND type = 'deposit_payment' AND reference = $2
             LIMIT 1`,
            [reservation.id, reference],
        );
        if (duplicate.length) {
            throw new ConflictException(
                'This deposit reference has already been recorded',
            );
        }

        const updatedReceivedCents = receivedCents + amountCents;
        if (!deposits[0]) {
            await manager.query(
                `INSERT INTO security_deposits
                    (reservation_id, rental_id, amount, status, held_at)
                 VALUES ($1::uuid, $2::uuid, $3, $4::deposit_status,
                         CASE WHEN $4::deposit_status = 'held'::deposit_status
                              THEN now() ELSE NULL END)`,
                [
                    reservation.id,
                    reservation.rentalId,
                    (requiredCents / 100).toFixed(2),
                    updatedReceivedCents === requiredCents ? 'held' : 'pending',
                ],
            );
        } else {
            await manager.query(
                `UPDATE security_deposits
                 SET rental_id = COALESCE(rental_id, $2::uuid),
                     status = $3::deposit_status,
                     held_at = CASE WHEN $3::deposit_status = 'held'::deposit_status
                                    THEN COALESCE(held_at, now())
                                    ELSE held_at END
                 WHERE reservation_id = $1::uuid`,
                [
                    reservation.id,
                    reservation.rentalId,
                    updatedReceivedCents === requiredCents ? 'held' : 'pending',
                ],
            );
        }

        const rows: { id: string }[] = await manager.query(
            `INSERT INTO payments
                (reservation_id, rental_id, type, method, amount,
                 reference, recorded_by)
             VALUES ($1::uuid, $2::uuid, 'deposit_payment', $3, $4, $5, $6::uuid)
             RETURNING id`,
            [
                reservation.id,
                reservation.rentalId,
                method,
                (amountCents / 100).toFixed(2),
                reference,
                adminId,
            ],
        );
        await this.audit(manager, adminId, 'SECURITY_DEPOSIT_RECEIVED', 'payment', rows[0].id, {
            reservationId: reservation.id,
            rentalId: reservation.rentalId,
            amount: (amountCents / 100).toFixed(2),
            requiredAmount: (requiredCents / 100).toFixed(2),
            method,
            reference,
            resultingStatus: updatedReceivedCents === requiredCents ? 'held' : 'pending',
        });
        return {
            paymentId: rows[0].id,
            receivedEur: (amountCents / 100).toFixed(2),
            outstandingEur: (
                Math.max(0, requiredCents - updatedReceivedCents) / 100
            ).toFixed(2),
            processedExternally: false,
        };
    }

    async holdDeposit(
        adminId: string,
        rentalId: string,
        dto: DepositHoldDto,
    ) {
        return this.dataSource.transaction(async manager => {
            const rental = await this.rental(
                manager,
                rentalId,
                undefined,
                true,
            );
            if (rental.status !== 'active') {
                throw new ConflictException(
                    'Hold deposit during an active rental',
                );
            }
            const reservation = await this.reservation(
                manager,
                rental.reservationId,
                undefined,
                true,
            );
            const received: { type: string; amount: string }[] =
                await manager.query(
                    `SELECT type, amount FROM payments
                     WHERE reservation_id = $1::uuid
                       AND type IN ('deposit_payment', 'deposit_refund')`,
                    [reservation.id],
                );
            const receivedCents = received.reduce(
                (sum, payment) =>
                    sum + (payment.type === 'deposit_refund' ? -1 : 1) *
                        cents(payment.amount),
                0,
            );
            const outstandingCents = Math.max(
                0,
                cents(reservation.depositAmount) - receivedCents,
            );
            if (outstandingCents === 0) {
                throw new ConflictException(
                    'Security deposit is already fully recorded',
                );
            }
            return this.appendDepositReceipt(
                manager,
                adminId,
                reservation,
                outstandingCents,
                dto.method,
                dto.reference,
            );
        });
    }

    async settleDeposit(
        adminId: string,
        rentalId: string,
        dto: DepositSettleDto,
    ) {
        return this.dataSource.transaction(async manager => {
            const rental = await this.rental(
                manager,
                rentalId,
                undefined,
                true,
            );
            if (rental.status !== 'returned') {
                throw new ConflictException(
                    'Vehicle must be returned before settling deposit',
                );
            }
            const reservation = await this.reservation(
                manager,
                rental.reservationId,
                undefined,
                true,
            );
            const rows: DepositRow[] = await manager.query(
                `SELECT id, amount, status,
                        retained_amount AS "retainedAmount",
                        retention_reason AS "retentionReason"
                 FROM security_deposits
                 WHERE reservation_id = $1::uuid
                 FOR UPDATE`,
                [reservation.id],
            );
            const deposit = rows[0];
            if (!deposit || deposit.status !== 'held') {
                throw new ConflictException('Held deposit not found');
            }
            const amountCents = cents(deposit.amount);
            const retainedCents = cents(dto.retainedAmount);
            if (retainedCents > amountCents) {
                throw new BadRequestException(
                    'Retained amount exceeds deposit',
                );
            }
            if (retainedCents > 0 && !dto.reason?.trim()) {
                throw new BadRequestException('Retention reason required');
            }
            const refundCents = amountCents - retainedCents;
            const reference = dto.reference.trim();
            if (refundCents > 0) {
                const duplicate: { id: string }[] = await manager.query(
                    `SELECT id FROM payments
                     WHERE reservation_id = $1::uuid
                       AND type = 'deposit_refund' AND reference = $2
                     LIMIT 1`,
                    [reservation.id, reference],
                );
                if (duplicate.length) {
                    throw new ConflictException(
                        'This deposit refund reference has already been recorded',
                    );
                }
            }
            const status = retainedCents === amountCents
                ? 'retained'
                : retainedCents > 0
                    ? 'partially_retained'
                    : 'released';
            await manager.query(
                `UPDATE security_deposits
                 SET status = $2, retained_amount = $3,
                     retention_reason = $4, released_at = now()
                 WHERE reservation_id = $1::uuid`,
                [
                    reservation.id,
                    status,
                    (retainedCents / 100).toFixed(2),
                    dto.reason?.trim() || null,
                ],
            );
            let refundId: string | null = null;
            if (refundCents > 0) {
                const refunds: { id: string }[] = await manager.query(
                    `INSERT INTO payments
                        (reservation_id, rental_id, type, method, amount,
                         reference, recorded_by)
                     VALUES ($1::uuid, $2::uuid, 'deposit_refund',
                             $3, $4, $5, $6::uuid)
                     RETURNING id`,
                    [
                        reservation.id,
                        rental.id,
                        dto.method,
                        (refundCents / 100).toFixed(2),
                        reference,
                        adminId,
                    ],
                );
                refundId = refunds[0].id;
            }
            await this.audit(manager, adminId, 'SECURITY_DEPOSIT_SETTLED', 'security_deposit', deposit.id, {
                reservationId: reservation.id,
                rentalId,
                status,
                requiredAmount: (amountCents / 100).toFixed(2),
                retainedAmount: (retainedCents / 100).toFixed(2),
                refundedAmount: (refundCents / 100).toFixed(2),
                reason: dto.reason?.trim() || null,
                reference,
                refundPaymentId: refundId,
            });
            return {
                settled: true,
                status,
                retainedEur: (retainedCents / 100).toFixed(2),
                refundEur: (refundCents / 100).toFixed(2),
                processedExternally: false,
            };
        });
    }

    async addCharge(
        adminId: string,
        rentalId: string,
        input: {
            type: 'damage' | 'cleaning' | 'other';
            description: string;
            amount: number;
            inspectionDamageId?: string;
        },
    ) {
        return this.dataSource.transaction(async manager => {
            const rental = await this.rental(
                manager,
                rentalId,
                undefined,
                true,
            );
            if (rental.status !== 'returned') {
                throw new ConflictException(
                    'Charges can be finalised after vehicle return and before closure',
                );
            }
            const invoices: unknown[] = await manager.query(
                `SELECT id FROM invoices
                 WHERE rental_id = $1 AND status = 'issued' LIMIT 1`,
                [rentalId],
            );
            if (invoices.length) {
                throw new ConflictException(
                    'Issued invoices cannot be changed',
                );
            }
            if (input.inspectionDamageId) {
                if (input.type !== 'damage') {
                    throw new BadRequestException(
                        'Inspection damage references require a damage charge',
                    );
                }
                const refs: unknown[] = await manager.query(
                    `SELECT d.id FROM inspection_damages d
                     JOIN inspections i ON i.id = d.inspection_id
                     WHERE d.id = $1::uuid AND i.rental_id = $2::uuid
                       AND i.type = 'return'
                       AND EXISTS (
                         SELECT 1
                         FROM return_damages rd
                         JOIN vehicle_returns vr ON vr.id = rd.return_id
                         WHERE vr.rental_id = $2::uuid
                           AND rd.vehicle_zone = d.vehicle_zone
                           AND rd.description = d.description
                           AND rd.pre_existing = false
                       )`,
                    [input.inspectionDamageId, rentalId],
                );
                if (!refs.length) {
                    throw new BadRequestException(
                        'Damage is not a newly documented finding for this rental',
                    );
                }
                const duplicates: { id: string }[] = await manager.query(
                    `SELECT id FROM additional_charges
                     WHERE inspection_damage_id = $1::uuid
                     LIMIT 1`,
                    [input.inspectionDamageId],
                );
                if (duplicates.length) {
                    throw new ConflictException(
                        'A charge has already been recorded for this inspection finding',
                    );
                }
            } else if (input.type === 'damage') {
                throw new BadRequestException(
                    'Damage charges must reference a documented return finding',
                );
            }
            const rows: { id: string }[] = await manager.query(
                `INSERT INTO additional_charges
                    (rental_id, type, description, amount,
                     inspection_damage_id, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING id`,
                [
                    rentalId,
                    input.type,
                    input.description.trim(),
                    input.amount,
                    input.inspectionDamageId ?? null,
                    adminId,
                ],
            );
            await this.audit(manager, adminId, 'FINANCIAL_CHARGE_RECORDED', 'additional_charge', rows[0].id, {
                rentalId,
                reservationId: rental.reservationId,
                type: input.type,
                description: input.description.trim(),
                amount: input.amount.toFixed(2),
                inspectionDamageId: input.inspectionDamageId ?? null,
            });
            return { chargeId: rows[0].id, recorded: true };
        });
    }

    async issueInvoice(adminId: string, rentalId: string) {
        return issueRentalInvoice(
            this.dataSource,
            this.emailOutbox,
            adminId,
            rentalId,
        );
    }

    async document(
        rentalId: string,
        type: 'contract' | 'invoice',
        customerId?: string,
    ) {
        return buildRentalDocumentPdf(this.dataSource, rentalId, type, customerId);
    }

    async paymentReceipt(
        paymentId: string,
        customerId?: string,
    ) {
        return buildPaymentReceiptPdf(this.dataSource, paymentId, customerId);
    }

    async getFinanceOverview() {
        const [overview, heldDeposits] = await Promise.all([
            queryFinanceOverview(this.dataSource),
            // Finished rentals only: a running one is settled when the car comes back.
            this.dataSource.query(
                `SELECT r.id AS "reservationId",
                        r.reservation_number AS "reservationNumber",
                        r.status::text AS "reservationStatus",
                        sd.amount,
                        COALESCE(l.returned_at, r.return_at) AS "endedAt",
                        CONCAT_WS(' ', u.first_name, u.last_name) AS "customerName",
                        u.email AS "customerEmail",
                        CONCAT_WS(' ', b.name, m.name) AS "vehicleName",
                        (r.stripe_payment_intent_id IS NOT NULL
                         AND r.stripe_payment_intent_id NOT LIKE 'manual%'
                         AND COALESCE(r.manual_payment_method, '') NOT LIKE '%MANUAL%') AS "paidOnline"
                 FROM security_deposits sd
                 JOIN reservations r ON r.id = sd.reservation_id
                 LEFT JOIN rentals l ON l.reservation_id = r.id
                 JOIN users u ON u.id = r.customer_id
                 JOIN vehicles v ON v.id = r.vehicle_id
                 JOIN vehicle_models m ON m.id = v.model_id
                 JOIN brands b ON b.id = m.brand_id
                 WHERE sd.status = 'held'
                   AND r.status IN ('completed', 'no_show', 'cancelled', 'cancelled_unpaid')
                 ORDER BY COALESCE(l.returned_at, r.return_at)`,
            ),
        ]);
        return { ...overview, heldDeposits };
    }
}
