import { NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';

export type FinanceDatabase = DataSource | EntityManager;

export type RentalInfo = {
    id: string;
    reservationId: string;
    status: string;
    customerId: string;
    reservationNumber: string;
    contractNumber: string;
    totalAmount: string;
    depositAmount: string;
    vehicleName: string;
    customerName: string;
    pickupAt: Date;
    returnAt: Date;
    dailyPrice?: string;
    rentalDays?: number;
    vehicleId?: string;
    vehiclePhoto?: string | null;
    brandId?: string | null;
    brandName?: string;
    modelName?: string;
    brandLogoUrl?: string | null;
    vehicleYear?: number | null;
    licensePlate?: string;
    vin?: string;
    vehicleCategory?: string;
    pickupLocation?: string;
    dropoffLocation?: string;
    deliveryAddress?: string;
    customerEmail?: string;
    customerPhone?: string;
    customerAddress?: string;
    driverLicense?: string;
    extrasAmount?: string;
    discountAmount?: string;
    deliveryAmount?: string;
    promotionCode?: string;
    paidAt?: Date | null;
    stripePaymentIntentId?: string | null;
    isDemoPayment?: boolean | null;
    manualPaymentMethod?: string | null;
    paymentDeadlineAt?: Date | null;
    paymentUrl?: string | null;
    createdAt?: Date;
};

export type ReservationInfo = {
    id: string;
    status: string;
    customerId: string;
    reservationNumber: string;
    totalAmount: string;
    depositAmount: string;
    vehicleName: string;
    customerName: string;
    pickupAt: Date;
    returnAt: Date;
    rentalId: string | null;
    rentalStatus: string | null;
    contractNumber: string | null;
    dailyPrice?: string;
    rentalDays?: number;
    vehicleId?: string;
    vehiclePhoto?: string | null;
    brandId?: string | null;
    brandName?: string;
    modelName?: string;
    brandLogoUrl?: string | null;
    licensePlate?: string | null;
    vehicleYear?: number | null;
    paymentDeadlineAt?: Date | null;
    paymentUrl?: string | null;
    paidAt?: Date | null;
    stripePaymentIntentId?: string | null;
    stripeRefundId?: string | null;
    depositRefundStatus?: string | null;
    depositRefundedAmount?: string | null;
    depositRetainedAmount?: string | null;
    depositRetentionReason?: string | null;
    agencyPaymentStatus?: string | null;
    agencyPaymentRequestedAt?: Date | null;
    agencyPaymentAgencyName?: string | null;
    agencyPaymentDecidedAt?: Date | null;
    agencyPaymentDecisionNotes?: string | null;
    isDemoPayment?: boolean | null;
    manualPaymentMethod?: string | null;
    createdAt?: Date;
};

export type PaymentRow = {
    id: string;
    type: string;
    method: string;
    amount: string;
    currency: string;
    paidAt: Date;
    reference: string | null;
    provider?: string | null;
    notes?: string | null;
    isSimulated?: boolean;
    isDemo?: boolean;
};

export type ChargeRow = {
    id: string;
    type: string;
    description: string;
    amount: string;
};

export type DepositRow = {
    id: string;
    status: string;
    amount: string;
    retainedAmount: string;
    retentionReason: string | null;
};

type OverviewRequestRow = {
    id: string;
    reservationNumber: string;
    status: string;
    agencyPaymentStatus: string;
    agencyPaymentRequestedAt: string | null;
    agencyPaymentAgencyName: string | null;
    agencyPaymentDecidedAt: string | null;
    agencyPaymentDecidedBy: string | null;
    agencyPaymentDecisionNotes: string | null;
    isDemoPayment: boolean;
    manualPaymentMethod: string | null;
    totalAmount: string;
    depositAmount: string;
    totalDue: string;
    pickupAt: Date | string;
    returnAt: Date | string;
    rentalDays: number;
    paymentDeadlineAt: Date | string | null;
    createdAt: Date | string;
    customerEmail: string;
    customerName: string;
    customerPhone: string | null;
    vehicleId: string;
    brandId: string;
    brandName: string;
    modelName: string;
    brandLogoUrl: string | null;
    imageUrl: string | null;
    vehicleName: string;
    licensePlate: string;
    decidedByName: string | null;
};

type OverviewPaymentRow = {
    id: string;
    type: string;
    method: string;
    amount: string;
    currency: string;
    paidAt: string;
    reference: string | null;
    provider: string | null;
    isSimulated: boolean | null;
    isDemo: boolean | null;
    notes: string | null;
    reservationId: string;
    reservationNumber: string;
    reservationStatus: string;
    agencyPaymentStatus: string | null;
    reservationIsDemo: boolean | null;
    stripePaymentIntentId: string | null;
    rentalAmount: string;
    depositAmount: string;
    depositRefundStatus: string | null;
    customerName: string;
    customerEmail: string;
    vehicleId: string;
    brandId: string;
    brandName: string;
    modelName: string;
    brandLogoUrl: string | null;
    imageUrl: string | null;
    vehicleName: string;
    licensePlate: string;
    recordedByName: string | null;
};

type OverviewInvoiceRow = {
    id: string;
    invoiceNumber: string;
    totalAmount: string;
    currency: string | null;
    issuedAt: string;
    status: string;
    rentalId: string;
    reservationNumber: string;
    isDemo: boolean | null;
    vehicleId: string;
    brandId: string;
    brandName: string;
    modelName: string;
    brandLogoUrl: string | null;
    licensePlate: string;
    vehicleName: string;
    imageUrl: string | null;
    customerName: string;
};

/** Convert a decimal euro amount into integer cents without floating-point drift. */
export const financeCents = (value: string | number): number =>
    Math.round(Number(value) * 100);

/** Write an immutable financial audit entry inside the active transaction. */
export async function recordFinanceAudit(
    manager: EntityManager,
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    values: Record<string, unknown>,
): Promise<void> {
    await manager.query(
        `INSERT INTO audit_logs
            (actor_id, action, entity_type, entity_id, new_values)
         VALUES ($1::uuid, $2, $3, $4::uuid, $5::jsonb)`,
        [
            actorId,
            action,
            entityType,
            entityId,
            JSON.stringify(values),
        ],
    );
}

/** Load joined rental metadata (optionally row-locked for mutations). */
export async function queryRentalInfo(
    db: FinanceDatabase,
    id: string,
    customerId?: string,
    lock = false,
): Promise<RentalInfo> {
    const rows: RentalInfo[] = await db.query(
        `SELECT l.id, r.id AS "reservationId", l.status,
                r.customer_id AS "customerId",
                r.reservation_number AS "reservationNumber",
                l.contract_number AS "contractNumber",
                r.daily_price AS "dailyPrice",
                r.rental_days AS "rentalDays",
                r.payment_deadline_at AS "paymentDeadlineAt",
                r.payment_url AS "paymentUrl",
                r.paid_at AS "paidAt",
                r.stripe_payment_intent_id AS "stripePaymentIntentId",
                r.stripe_refund_id AS "stripeRefundId",
                r.deposit_refund_status AS "depositRefundStatus",
                r.deposit_refunded_amount AS "depositRefundedAmount",
                r.deposit_retained_amount AS "depositRetainedAmount",
                r.deposit_retention_reason AS "depositRetentionReason",
                r.agency_payment_status AS "agencyPaymentStatus",
                r.agency_payment_requested_at AS "agencyPaymentRequestedAt",
                r.agency_payment_agency_name AS "agencyPaymentAgencyName",
                r.agency_payment_decided_at AS "agencyPaymentDecidedAt",
                r.agency_payment_decision_notes AS "agencyPaymentDecisionNotes",
                r.is_demo_payment AS "isDemoPayment",
                r.manual_payment_method AS "manualPaymentMethod",
                r.created_at AS "createdAt",
                r.extras_amount AS "extrasAmount",
                r.discount_amount AS "discountAmount",
                r.delivery_amount AS "deliveryAmount",
                r.promotion_code AS "promotionCode",
                v.id AS "vehicleId",
                v.license_plate AS "licensePlate",
                v.vin AS "vin",
                v.manufacture_year AS "vehicleYear",
                cat.name AS "vehicleCategory",
                b.id AS "brandId",
                b.name AS "brandName",
                b.logo_url AS "brandLogoUrl",
                m.name AS "modelName",
                pref.pickup_location_snapshot AS "pickupLocation",
                pref.dropoff_location_snapshot AS "dropoffLocation",
                pref.delivery_address AS "deliveryAddress",
                u.email AS "customerEmail",
                u.phone AS "customerPhone",
                CONCAT_WS(', ', NULLIF(cp.address_line, ''), NULLIF(CONCAT_WS(' ', cp.postal_code, cp.city), ''), NULLIF(cp.country, '')) AS "customerAddress",
                cp.license_number AS "driverLicense",
                (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "vehiclePhoto",
                r.total_amount AS "totalAmount",
                r.deposit_amount AS "depositAmount",
                CONCAT(b.name, ' ', m.name) AS "vehicleName",
                CONCAT(u.first_name, ' ', u.last_name) AS "customerName",
                r.pickup_at AS "pickupAt", r.return_at AS "returnAt"
         FROM rentals l
         JOIN reservations r ON r.id = l.reservation_id
         LEFT JOIN reservation_preferences pref ON pref.reservation_id = r.id
         JOIN users u ON u.id = r.customer_id
         LEFT JOIN customer_profiles cp ON cp.user_id = u.id
         JOIN vehicles v ON v.id = r.vehicle_id
         JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN categories cat ON cat.id = m.category_id
         JOIN brands b ON b.id = m.brand_id
         WHERE l.id = $1::uuid
           ${customerId ? 'AND r.customer_id = $2::uuid' : ''}
           ${lock ? 'FOR UPDATE OF l' : ''}`,
        customerId ? [id, customerId] : [id],
    );
    if (!rows[0]) throw new NotFoundException('Rental not found');
    return rows[0];
}

/** Load joined reservation metadata (optionally row-locked for mutations). */
export async function queryReservationInfo(
    db: FinanceDatabase,
    id: string,
    customerId?: string,
    lock = false,
): Promise<ReservationInfo> {
    const rows: ReservationInfo[] = await db.query(
        `SELECT r.id, r.status, r.customer_id AS "customerId",
                r.reservation_number AS "reservationNumber",
                r.total_amount AS "totalAmount",
                r.deposit_amount AS "depositAmount",
                CONCAT(b.name, ' ', m.name) AS "vehicleName",
                CONCAT(u.first_name, ' ', u.last_name) AS "customerName",
                r.pickup_at AS "pickupAt", r.return_at AS "returnAt",
                l.id AS "rentalId", l.status AS "rentalStatus",
                l.contract_number AS "contractNumber",
                r.daily_price AS "dailyPrice",
                r.rental_days AS "rentalDays",
                r.payment_deadline_at AS "paymentDeadlineAt",
                r.payment_url AS "paymentUrl",
                r.paid_at AS "paidAt",
                r.stripe_payment_intent_id AS "stripePaymentIntentId",
                r.stripe_refund_id AS "stripeRefundId",
                r.deposit_refund_status AS "depositRefundStatus",
                r.deposit_refunded_amount AS "depositRefundedAmount",
                r.deposit_retained_amount AS "depositRetainedAmount",
                r.deposit_retention_reason AS "depositRetentionReason",
                r.agency_payment_status AS "agencyPaymentStatus",
                r.agency_payment_requested_at AS "agencyPaymentRequestedAt",
                r.agency_payment_agency_name AS "agencyPaymentAgencyName",
                r.agency_payment_decided_at AS "agencyPaymentDecidedAt",
                r.agency_payment_decision_notes AS "agencyPaymentDecisionNotes",
                r.is_demo_payment AS "isDemoPayment",
                r.manual_payment_method AS "manualPaymentMethod",
                r.created_at AS "createdAt",
                v.id AS "vehicleId",
                v.license_plate AS "licensePlate",
                v.manufacture_year AS "vehicleYear",
                b.id AS "brandId",
                b.name AS "brandName",
                m.name AS "modelName",
                b.logo_url AS "brandLogoUrl",
                (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "vehiclePhoto"
         FROM reservations r
         JOIN users u ON u.id = r.customer_id
         JOIN vehicles v ON v.id = r.vehicle_id
         JOIN vehicle_models m ON m.id = v.model_id
         JOIN brands b ON b.id = m.brand_id
         LEFT JOIN rentals l ON l.reservation_id = r.id
         WHERE r.id = $1::uuid
           ${customerId ? 'AND r.customer_id = $2::uuid' : ''}
           ${lock ? 'FOR UPDATE OF r' : ''}`,
        customerId ? [id, customerId] : [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    return rows[0];
}

/** Filter out rejected, unpaid-cancelled, unapproved demo, or superseded duplicate Stripe payments. */
export function filterValidReservationPayments(
    payments: PaymentRow[],
    reservation: Pick<
        ReservationInfo,
        'status' | 'agencyPaymentStatus' | 'stripePaymentIntentId'
    >,
): PaymentRow[] {
    const validPayments: PaymentRow[] = [];

    for (const payment of payments) {
        const refLower = (payment.reference || '').toLowerCase();
        const isAgencyMethod =
            payment.method === 'manual_agency_demo' ||
            payment.provider === 'manual_agency_demo' ||
            payment.method === 'cash' ||
            payment.method === 'bank_transfer' ||
            payment.provider === 'manual_agency' ||
            refLower.startsWith('demo-agency') ||
            refLower.startsWith('manual-agency');

        if (isAgencyMethod && reservation.agencyPaymentStatus === 'rejected') {
            continue;
        }
        if (reservation.status === 'cancelled_unpaid') {
            continue;
        }

        const isDemo = Boolean(payment.isDemo || payment.isSimulated) ||
            payment.method === 'manual_agency_demo' ||
            payment.provider === 'manual_agency_demo' ||
            refLower.startsWith('demo-agency');
        if (isDemo && reservation.agencyPaymentStatus !== 'approved') {
            continue;
        }

        const isStripeMethod =
            payment.method === 'card' ||
            payment.provider === 'stripe' ||
            refLower.startsWith('pi_') ||
            refLower.startsWith('cs_');
        if (isStripeMethod && reservation.stripePaymentIntentId) {
            const piId = reservation.stripePaymentIntentId;
            const isMatch =
                payment.reference === piId ||
                payment.reference === `${piId}-deposit` ||
                payment.reference?.startsWith(`${piId}_`);
            if (!isMatch) {
                continue;
            }
        }

        validPayments.push(payment);
    }

    return validPayments;
}

/** Build the complete reconciled ledger summary for one reservation. */
export async function computeReservationFinanceSummary(
    dataSource: DataSource,
    reservationId: string,
    customerId?: string,
) {
    const reservation = await queryReservationInfo(
        dataSource,
        reservationId,
        customerId,
    );
    const rentalId = reservation.rentalId;
    const [payments, charges, deposits, invoices] = await Promise.all([
        dataSource.query(
            `SELECT id, type, method, amount, currency,
                    paid_at AS "paidAt", reference, provider, notes,
                    is_simulated AS "isSimulated", is_demo AS "isDemo"
             FROM payments
             WHERE reservation_id = $1::uuid
             ORDER BY paid_at DESC, id DESC`,
            [reservationId],
        ) as Promise<PaymentRow[]>,
        dataSource.query(
            `SELECT id, type, description, amount
             FROM additional_charges
             WHERE rental_id = $1::uuid
             ORDER BY created_at, id`,
            [rentalId],
        ) as Promise<ChargeRow[]>,
        dataSource.query(
            `SELECT id, status, amount,
                    retained_amount AS "retainedAmount",
                    retention_reason AS "retentionReason"
             FROM security_deposits
             WHERE reservation_id = $1::uuid`,
            [reservationId],
        ) as Promise<DepositRow[]>,
        dataSource.query(
            `SELECT id, invoice_number AS "invoiceNumber", status,
                    total_amount AS "totalAmount", issued_at AS "issuedAt"
             FROM invoices
             WHERE rental_id = $1::uuid
             ORDER BY created_at DESC`,
            [rentalId],
        ),
    ]);

    const rentalChargesCents = charges.reduce(
        (sum, charge) => sum + financeCents(charge.amount),
        0,
    );

    const validPayments = filterValidReservationPayments(payments, reservation);

    const collectedCents = validPayments.reduce((sum, payment) => {
        if (
            payment.type === 'rental_payment' ||
            payment.type === 'charge_payment'
        ) {
            return sum + financeCents(payment.amount);
        }
        if (payment.type === 'refund') return sum - financeCents(payment.amount);
        return sum;
    }, 0);
    const rentalCollectedCents = validPayments.reduce((sum, payment) => {
        if (payment.type === 'rental_payment') {
            return sum + financeCents(payment.amount);
        }
        if (payment.type === 'refund') {
            return sum - financeCents(payment.amount);
        }
        return sum;
    }, 0);
    const grossRentalPaymentsCents = validPayments.reduce(
        (sum, payment) =>
            payment.type === 'rental_payment'
                ? sum + financeCents(payment.amount)
                : sum,
        0,
    );
    const refundedCents = validPayments
        .filter((payment) => payment.type === 'refund')
        .reduce((sum, payment) => sum + financeCents(payment.amount), 0);
    const agreedAmountCents = financeCents(reservation.totalAmount);
    const totalDueCents = agreedAmountCents + rentalChargesCents;
    const amountPaidCents = Math.max(0, collectedCents);
    const paymentStatus =
        grossRentalPaymentsCents > 0 && rentalCollectedCents <= 0
            ? 'REFUNDED'
            : rentalCollectedCents >= agreedAmountCents
                ? 'PAID'
                : rentalCollectedCents > 0
                    ? 'PARTIALLY_PAID'
                    : 'PENDING';

    const depositPayments = validPayments.filter(
        (payment) => payment.type === 'deposit_payment',
    );
    const depositRefunds = validPayments.filter(
        (payment) => payment.type === 'deposit_refund',
    );
    const receivedCents = depositPayments.reduce(
        (sum, payment) => sum + financeCents(payment.amount),
        0,
    );
    const releasedCents = depositRefunds.reduce(
        (sum, payment) => sum + financeCents(payment.amount),
        0,
    );
    const requiredDepositCents = financeCents(reservation.depositAmount);
    const deposit = deposits[0];
    const isAgencyRejected = reservation.agencyPaymentStatus === 'rejected';
    const depositStatus =
        isAgencyRejected && deposit?.status === 'held'
            ? 'pending'
            : (deposit?.status ??
                (receivedCents >= requiredDepositCents && requiredDepositCents > 0
                    ? 'held'
                    : 'pending'));

    return {
        reservation: {
            id: reservation.id,
            reservationNumber: reservation.reservationNumber,
            status: reservation.status,
            customerId: reservation.customerId,
            customerName: reservation.customerName,
            vehicleName: reservation.vehicleName,
            pickupAt: reservation.pickupAt,
            returnAt: reservation.returnAt,
            totalAmount: reservation.totalAmount,
            depositAmount: reservation.depositAmount,
            dailyPrice: reservation.dailyPrice,
            rentalDays: reservation.rentalDays,
            vehicleId: reservation.vehicleId,
            vehiclePhoto: reservation.vehiclePhoto,
            brandId: reservation.brandId ?? null,
            brandName: reservation.brandName ?? null,
            modelName: reservation.modelName ?? null,
            brandLogoUrl: reservation.brandLogoUrl ?? null,
            licensePlate: reservation.licensePlate ?? null,
            vehicleYear: reservation.vehicleYear ?? null,
            paymentDeadlineAt: reservation.paymentDeadlineAt,
            paymentUrl: reservation.paymentUrl,
            paidAt: reservation.paidAt,
            stripeRefundId: reservation.stripeRefundId,
            depositRefundStatus: reservation.depositRefundStatus,
            depositRefundedAmount: reservation.depositRefundedAmount,
            depositRetainedAmount: reservation.depositRetainedAmount,
            depositRetentionReason: reservation.depositRetentionReason,
            agencyPaymentStatus: reservation.agencyPaymentStatus || 'none',
            agencyPaymentRequestedAt: reservation.agencyPaymentRequestedAt || null,
            agencyPaymentAgencyName: reservation.agencyPaymentAgencyName || null,
            agencyPaymentDecidedAt: reservation.agencyPaymentDecidedAt || null,
            agencyPaymentDecisionNotes: reservation.agencyPaymentDecisionNotes || null,
            isDemoPayment: reservation.isDemoPayment || false,
            manualPaymentMethod: reservation.manualPaymentMethod || null,
            createdAt: reservation.createdAt,
        },
        rental: rentalId
            ? {
                id: rentalId,
                status: reservation.rentalStatus,
                contractNumber: reservation.contractNumber,
                totalAmount: reservation.totalAmount,
                depositAmount: reservation.depositAmount,
                dailyPrice: reservation.dailyPrice,
                rentalDays: reservation.rentalDays,
                vehicleId: reservation.vehicleId,
                vehiclePhoto: reservation.vehiclePhoto,
                brandId: reservation.brandId ?? null,
                brandName: reservation.brandName ?? null,
                modelName: reservation.modelName ?? null,
                brandLogoUrl: reservation.brandLogoUrl ?? null,
                licensePlate: reservation.licensePlate ?? null,
                vehicleYear: reservation.vehicleYear ?? null,
                paymentDeadlineAt: reservation.paymentDeadlineAt,
                paymentUrl: reservation.paymentUrl,
                paidAt: reservation.paidAt,
                stripeRefundId: reservation.stripeRefundId,
                depositRefundStatus: reservation.depositRefundStatus,
                depositRefundedAmount: reservation.depositRefundedAmount,
                depositRetainedAmount: reservation.depositRetainedAmount,
                depositRetentionReason: reservation.depositRetentionReason,
                agencyPaymentStatus: reservation.agencyPaymentStatus || 'none',
                agencyPaymentRequestedAt: reservation.agencyPaymentRequestedAt || null,
                agencyPaymentAgencyName: reservation.agencyPaymentAgencyName || null,
                agencyPaymentDecidedAt: reservation.agencyPaymentDecidedAt || null,
                agencyPaymentDecisionNotes: reservation.agencyPaymentDecisionNotes || null,
                isDemoPayment: reservation.isDemoPayment || false,
                manualPaymentMethod: reservation.manualPaymentMethod || null,
                createdAt: reservation.createdAt,
            }
            : null,
        payments,
        charges,
        deposit: {
            id: deposit?.id ?? null,
            status: depositStatus,
            amount: reservation.depositAmount,
            requiredAmount: (requiredDepositCents / 100).toFixed(2),
            receivedAmount: (receivedCents / 100).toFixed(2),
            outstandingAmount: (
                Math.max(0, requiredDepositCents - receivedCents) / 100
            ).toFixed(2),
            releasedAmount: (releasedCents / 100).toFixed(2),
            refundedAmount: (releasedCents / 100).toFixed(2),
            retainedAmount:
                deposit?.retainedAmount ??
                (depositStatus === 'retained' ||
                depositStatus === 'partially_retained'
                    ? (Math.max(0, receivedCents - releasedCents) / 100).toFixed(2)
                    : '0.00'),
            retentionReason: deposit?.retentionReason ?? null,
        },
        invoices,
        amountPaidEur: (amountPaidCents / 100).toFixed(2),
        outstandingEur: (
            Math.max(0, totalDueCents - amountPaidCents) / 100
        ).toFixed(2),
        paymentStatus,
        refundedEur: (refundedCents / 100).toFixed(2),
        note: 'Manually recorded payments only; no external payment is processed.',
    };
}

/** Return the summary ledger for one rental id. */
export async function queryRentalSummary(
    dataSource: DataSource,
    rentalId: string,
    customerId?: string,
) {
    const rental = await queryRentalInfo(dataSource, rentalId, customerId);
    return computeReservationFinanceSummary(dataSource, rental.reservationId, customerId);
}

/** Return a customer's reservation ledger identified by human reservation number. */
export async function queryCustomerReservationSummaryByNumber(
    dataSource: DataSource,
    reservationNumber: string,
    customerId: string,
) {
    const rows: { id: string }[] = await dataSource.query(
        `SELECT id FROM reservations
         WHERE reservation_number = $1
           AND customer_id = $2::uuid`,
        [reservationNumber.trim().toUpperCase(), customerId],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    return computeReservationFinanceSummary(dataSource, rows[0].id, customerId);
}

/** Return all reservation ledger summaries for a customer newest-first. */
export async function queryCustomerReservationSummaries(
    dataSource: DataSource,
    customerId: string,
) {
    const rows: { id: string }[] = await dataSource.query(
        `SELECT id FROM reservations
         WHERE customer_id = $1::uuid
         ORDER BY created_at DESC`,
        [customerId],
    );
    return Promise.all(
        rows.map(({ id }) =>
            computeReservationFinanceSummary(dataSource, id, customerId),
        ),
    );
}

/** Aggregate agency requests, classified transactions, documents, audit trail, and revenue stats. */
export async function queryFinanceOverview(dataSource: DataSource) {
    const requests = (await dataSource.query(`
        SELECT 
            r.id,
            r.reservation_number AS "reservationNumber",
            r.status,
            r.agency_payment_status AS "agencyPaymentStatus",
            r.agency_payment_requested_at AS "agencyPaymentRequestedAt",
            r.agency_payment_agency_name AS "agencyPaymentAgencyName",
            r.agency_payment_decided_at AS "agencyPaymentDecidedAt",
            r.agency_payment_decided_by AS "agencyPaymentDecidedBy",
            r.agency_payment_decision_notes AS "agencyPaymentDecisionNotes",
            r.is_demo_payment AS "isDemoPayment",
            r.manual_payment_method AS "manualPaymentMethod",
            r.total_amount AS "totalAmount",
            r.deposit_amount AS "depositAmount",
            (r.total_amount + r.deposit_amount) AS "totalDue",
            r.pickup_at AS "pickupAt",
            r.return_at AS "returnAt",
            r.rental_days AS "rentalDays",
            r.payment_deadline_at AS "paymentDeadlineAt",
            r.created_at AS "createdAt",
            u.email AS "customerEmail",
            CONCAT(u.first_name, ' ', u.last_name) AS "customerName",
            u.phone AS "customerPhone",
            v.id AS "vehicleId",
            b.id AS "brandId",
            b.name AS "brandName",
            m.name AS "modelName",
            b.logo_url AS "brandLogoUrl",
            (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "imageUrl",
            CONCAT(b.name, ' ', m.name) AS "vehicleName",
            v.license_plate AS "licensePlate",
            CONCAT(dec.first_name, ' ', dec.last_name) AS "decidedByName"
        FROM reservations r
        JOIN users u ON u.id = r.customer_id
        JOIN vehicles v ON v.id = r.vehicle_id
        JOIN vehicle_models m ON m.id = v.model_id
        JOIN brands b ON b.id = m.brand_id
        LEFT JOIN users dec ON dec.id = r.agency_payment_decided_by
        WHERE r.agency_payment_status != 'none' 
           OR r.agency_payment_requested_at IS NOT NULL
           OR r.manual_payment_method IS NOT NULL
        ORDER BY 
          CASE WHEN r.agency_payment_status = 'agency_payment_requested' THEN 0 ELSE 1 END,
          r.agency_payment_requested_at DESC NULLS LAST,
          r.created_at DESC;
    `)) as OverviewRequestRow[];

    const rawPayments = (await dataSource.query(`
        SELECT 
            p.id,
            p.type,
            p.method,
            p.amount,
            p.currency,
            p.paid_at AS "paidAt",
            p.reference,
            p.provider,
            p.is_simulated AS "isSimulated",
            p.is_demo AS "isDemo",
            p.notes,
            r.id AS "reservationId",
            r.reservation_number AS "reservationNumber",
            r.status AS "reservationStatus",
            r.agency_payment_status AS "agencyPaymentStatus",
            r.is_demo_payment AS "reservationIsDemo",
            r.stripe_payment_intent_id AS "stripePaymentIntentId",
            r.total_amount AS "rentalAmount",
            r.deposit_amount AS "depositAmount",
            r.deposit_refund_status AS "depositRefundStatus",
            CONCAT(u.first_name, ' ', u.last_name) AS "customerName",
            u.email AS "customerEmail",
            v.id AS "vehicleId",
            b.id AS "brandId",
            b.name AS "brandName",
            m.name AS "modelName",
            b.logo_url AS "brandLogoUrl",
            (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "imageUrl",
            CONCAT(b.name, ' ', m.name) AS "vehicleName",
            v.license_plate AS "licensePlate",
            CONCAT(rec.first_name, ' ', rec.last_name) AS "recordedByName"
        FROM payments p
        JOIN reservations r ON r.id = p.reservation_id
        JOIN users u ON u.id = r.customer_id
        JOIN vehicles v ON v.id = r.vehicle_id
        JOIN vehicle_models m ON m.id = v.model_id
        JOIN brands b ON b.id = m.brand_id
        LEFT JOIN users rec ON rec.id = p.recorded_by
        ORDER BY p.paid_at DESC, p.created_at DESC;
    `)) as OverviewPaymentRow[];

    const transactions = rawPayments.map((p) => {
        const refLower = (p.reference || '').toLowerCase();
        const piLower = (p.stripePaymentIntentId || '').toLowerCase();
        const isExplicitManual =
            p.method === 'manual_agency_demo' ||
            p.provider === 'manual_agency_demo' ||
            p.provider === 'manual_agency' ||
            // 'manual' is only the column default: an online card payment keeps its Stripe reference.
            (p.provider === 'manual' && !/^(pi|cs)_/.test(refLower)) ||
            p.method === 'cash' ||
            p.method === 'bank_transfer' ||
            refLower.startsWith('demo-agency') ||
            refLower.startsWith('manual-agency') ||
            piLower.startsWith('manual-agency_');

        const isStripeMethod =
            !isExplicitManual &&
            (p.method === 'card' ||
                p.provider === 'stripe' ||
                refLower.startsWith('pi_') ||
                refLower.startsWith('cs_'));

        let isDuplicate = false;
        if (isStripeMethod && p.stripePaymentIntentId) {
            const piId = p.stripePaymentIntentId;
            const isMatch =
                p.reference === piId ||
                p.reference === `${piId}-deposit` ||
                p.reference?.startsWith(`${piId}_`);
            isDuplicate = !isMatch;
        }

        const isRejected =
            (isExplicitManual && p.agencyPaymentStatus === 'rejected') ||
            p.reservationStatus === 'cancelled_unpaid' ||
            p.reservationStatus === 'rejected';

        const isDemo =
            Boolean(p.isDemo || p.isSimulated || p.reservationIsDemo) ||
            p.method === 'manual_agency_demo' ||
            p.provider === 'manual_agency_demo' ||
            refLower.startsWith('demo-agency');

        const isValidBookingStatus = ['confirmed', 'converted', 'active_rental', 'completed'].includes(
            p.reservationStatus,
        );

        let integrityStatus: 'STRIPE_VERIFIED' | 'MANUAL_VERIFIED' | 'FAILED_REJECTED';

        if (isRejected || isDuplicate) {
            integrityStatus = 'FAILED_REJECTED';
        } else if (isStripeMethod && isValidBookingStatus) {
            integrityStatus = 'STRIPE_VERIFIED';
        } else if (
            isExplicitManual &&
            isValidBookingStatus &&
            (p.provider === 'manual' || p.agencyPaymentStatus === 'approved')
        ) {
            integrityStatus = 'MANUAL_VERIFIED';
        } else {
            integrityStatus = 'FAILED_REJECTED';
        }

        return {
            ...p,
            isDemo,
            isDuplicate,
            integrityStatus,
        };
    });

    const rawInvoices = (await dataSource.query(`
        SELECT 
            i.id,
            i.invoice_number AS "invoiceNumber",
            i.total_amount AS "totalAmount",
            i.currency,
            i.issued_at AS "issuedAt",
            i.status,
            r.id AS "rentalId",
            res.reservation_number AS "reservationNumber",
            res.is_demo_payment AS "isDemo",
            v.id AS "vehicleId",
            b.id AS "brandId",
            b.name AS "brandName",
            m.name AS "modelName",
            b.logo_url AS "brandLogoUrl",
            v.license_plate AS "licensePlate",
            CONCAT(b.name, ' ', m.name) AS "vehicleName",
            (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "imageUrl",
            CONCAT(u.first_name, ' ', u.last_name) AS "customerName"
        FROM invoices i
        JOIN rentals r ON r.id = i.rental_id
        JOIN reservations res ON res.id = r.reservation_id
        JOIN users u ON u.id = res.customer_id
        JOIN vehicles v ON v.id = res.vehicle_id
        JOIN vehicle_models m ON m.id = v.model_id
        JOIN brands b ON b.id = m.brand_id
        ORDER BY i.issued_at DESC;
    `)) as OverviewInvoiceRow[];

    const documents = [
        ...rawInvoices.map((inv) => ({
            id: inv.id,
            documentType: 'invoice' as const,
            documentNumber: inv.invoiceNumber,
            reservationNumber: inv.reservationNumber,
            customerName: inv.customerName,
            vehicleId: inv.vehicleId,
            brandId: inv.brandId,
            brandName: inv.brandName,
            modelName: inv.modelName,
            brandLogoUrl: inv.brandLogoUrl ?? null,
            licensePlate: inv.licensePlate,
            vehicleName: inv.vehicleName,
            imageUrl: inv.imageUrl ?? null,
            amount: inv.totalAmount,
            currency: inv.currency || 'EUR',
            issuedAt: inv.issuedAt,
            downloadUrl: `/api/admin/operations/finance/${inv.rentalId}/documents/invoice`,
        })),
        ...transactions
            .filter((tx) => tx.integrityStatus !== 'FAILED_REJECTED')
            .map((tx) => ({
                id: tx.id,
                documentType: 'receipt' as const,
                documentNumber: tx.reference || `REC-${tx.id.slice(0, 8).toUpperCase()}`,
                reservationNumber: tx.reservationNumber,
                customerName: tx.customerName,
                vehicleId: tx.vehicleId,
                brandId: tx.brandId,
                brandName: tx.brandName,
                modelName: tx.modelName,
                brandLogoUrl: tx.brandLogoUrl ?? null,
                licensePlate: tx.licensePlate,
                vehicleName: tx.vehicleName,
                imageUrl: tx.imageUrl ?? null,
                amount: tx.amount,
                currency: tx.currency || 'EUR',
                issuedAt: tx.paidAt,
                downloadUrl: `/api/admin/operations/finance/payments/${tx.id}/receipt`,
            })),
    ];

    const history: Array<{
        id: string;
        timestamp: string;
        eventType: string;
        badge: 'STRIPE' | 'MANUAL' | 'PENDING' | 'REJECTED';
        title: string;
        reservationNumber: string;
        customerName: string;
        vehicleId?: string;
        brandId?: string;
        brandName?: string;
        modelName?: string;
        brandLogoUrl?: string | null;
        licensePlate?: string;
        vehicleName?: string;
        imageUrl?: string | null;
        amount: string;
        reference: string;
        actor: string;
        notes: string;
    }> = [];

    for (const tx of transactions) {
        history.push({
            id: `tx-${tx.id}`,
            timestamp: tx.paidAt,
            eventType: tx.type,
            badge:
                tx.integrityStatus === 'STRIPE_VERIFIED'
                    ? 'STRIPE'
                    : tx.integrityStatus === 'MANUAL_VERIFIED'
                    ? 'MANUAL'
                    : 'REJECTED',
            title:
                tx.integrityStatus === 'FAILED_REJECTED'
                    ? tx.isDuplicate
                        ? 'Duplicate Payment Record (Excluded)'
                        : 'Unauthorized / Rejected Payment Entry'
                    : tx.type === 'rental_payment'
                    ? 'Verified Rental Fee Payment'
                    : tx.type === 'deposit_payment'
                    ? 'Security Deposit Authorized'
                    : tx.type === 'refund'
                    ? 'Payment Refund Processed'
                    : 'Additional Charge Paid',
            reservationNumber: tx.reservationNumber,
            customerName: tx.customerName,
            vehicleId: tx.vehicleId,
            brandId: tx.brandId,
            brandName: tx.brandName,
            modelName: tx.modelName,
            brandLogoUrl: tx.brandLogoUrl ?? null,
            licensePlate: tx.licensePlate,
            vehicleName: tx.vehicleName,
            imageUrl: tx.imageUrl ?? null,
            amount: tx.amount,
            reference: tx.reference || '—',
            actor:
                tx.recordedByName ||
                (tx.integrityStatus === 'STRIPE_VERIFIED' ? 'Stripe Gateway' : 'Agency Staff'),
            notes:
                tx.notes ||
                (tx.isDuplicate
                    ? 'Duplicate payment record superseded'
                    : tx.integrityStatus === 'FAILED_REJECTED'
                    ? 'Payment rejected or unauthorized'
                    : 'Payment confirmed'),
        });
    }

    for (const req of requests) {
        if (req.agencyPaymentRequestedAt) {
            history.push({
                id: `req-${req.id}-requested`,
                timestamp: req.agencyPaymentRequestedAt,
                eventType: 'request_created',
                badge:
                    req.agencyPaymentStatus === 'agency_payment_requested' ? 'PENDING' : 'MANUAL',
                title: `Pay at Agency Requested (${req.agencyPaymentAgencyName || 'Agency Counter'})`,
                reservationNumber: req.reservationNumber,
                customerName: req.customerName,
                vehicleId: req.vehicleId,
                brandId: req.brandId,
                brandName: req.brandName,
                modelName: req.modelName,
                brandLogoUrl: req.brandLogoUrl ?? null,
                licensePlate: req.licensePlate,
                vehicleName: req.vehicleName,
                imageUrl: req.imageUrl ?? null,
                amount: req.totalDue,
                reference: req.reservationNumber,
                actor: req.customerName,
                notes: `Customer requested manual counter payment for €${req.totalAmount} rental + €${req.depositAmount} deposit.`,
            });
        }
        if (req.agencyPaymentDecidedAt) {
            const isRejected = req.agencyPaymentStatus === 'rejected';
            history.push({
                id: `req-${req.id}-decided`,
                timestamp: req.agencyPaymentDecidedAt,
                eventType: isRejected ? 'request_rejected' : 'request_approved',
                badge: isRejected ? 'REJECTED' : 'MANUAL',
                title: isRejected
                    ? 'Agency Payment Request Rejected'
                    : 'Verified Manual Payment Approved at Counter',
                reservationNumber: req.reservationNumber,
                customerName: req.customerName,
                vehicleId: req.vehicleId,
                brandId: req.brandId,
                brandName: req.brandName,
                modelName: req.modelName,
                brandLogoUrl: req.brandLogoUrl ?? null,
                licensePlate: req.licensePlate,
                vehicleName: req.vehicleName,
                imageUrl: req.imageUrl ?? null,
                amount: req.totalDue,
                reference: req.reservationNumber,
                actor: req.decidedByName || 'Administrator',
                notes:
                    req.agencyPaymentDecisionNotes ||
                    (isRejected ? 'Rejected by administrator' : 'Approved'),
            });
        }
    }

    history.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const verifiedRentalTxs = transactions.filter(
        (t) =>
            !t.isDemo &&
            !t.isDuplicate &&
            (t.integrityStatus === 'STRIPE_VERIFIED' ||
                t.integrityStatus === 'MANUAL_VERIFIED') &&
            (t.type === 'rental_payment' || t.type === 'charge_payment'),
    );
    const refundTxs = transactions.filter(
        (t) => !t.isDemo && !t.isDuplicate && t.type === 'refund',
    );
    const sumAmount = (list: Array<{ amount: string }>) =>
        list.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

    const stripeRefundSum = sumAmount(
        refundTxs.filter((t) => t.integrityStatus === 'STRIPE_VERIFIED'),
    );
    const manualRefundSum = sumAmount(
        refundTxs.filter((t) => t.integrityStatus === 'MANUAL_VERIFIED'),
    );
    const totalRefundSum = sumAmount(refundTxs);

    const stripeRentalTxs = verifiedRentalTxs.filter(
        (t) => t.integrityStatus === 'STRIPE_VERIFIED',
    );
    const manualRentalTxs = verifiedRentalTxs.filter(
        (t) => t.integrityStatus === 'MANUAL_VERIFIED',
    );

    const stats = {
        totalVerifiedRevenueEur: Math.max(0, sumAmount(verifiedRentalTxs) - totalRefundSum).toFixed(2),
        verifiedStripeCount: stripeRentalTxs.length,
        verifiedStripeEur: Math.max(0, sumAmount(stripeRentalTxs) - stripeRefundSum).toFixed(2),
        verifiedManualCount: manualRentalTxs.length,
        verifiedManualEur: Math.max(0, sumAmount(manualRentalTxs) - manualRefundSum).toFixed(2),
        pendingRequestsCount: requests.filter(
            (r) => r.agencyPaymentStatus === 'agency_payment_requested',
        ).length,
    };

    return {
        stats,
        requests,
        transactions,
        documents,
        history,
    };
}
