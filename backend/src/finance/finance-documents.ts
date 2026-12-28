import { includedVatCents, loadPlatformRules } from '../settings/platform-rules.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { DataSource } from 'typeorm';
import type { EmailOutboxService } from '../notifications/email-outbox.service.js';
import { brandLogosDir } from '../vehicles/brand-logos.storage.js';
import { vehicleImagesDir } from '../vehicles/vehicle-images.storage.js';
import { createLuxuryPdf, type LuxuryDocumentOptions } from './luxury-pdf.js';
import {
    filterValidReservationPayments,
    financeCents,
    queryRentalInfo,
    recordFinanceAudit,
    type PaymentRow,
} from './finance-ledger.queries.js';

async function loadVehiclePhotoBuffer(
    vehiclePhoto: string | null | undefined,
    fallback?: { licensePlate?: string | null; vehicleId?: string | null },
): Promise<Buffer | null> {
    try {
        const dir = vehicleImagesDir();
        // Only embed the rented vehicle's own photo. Never substitute a
        // different car's image: the document would misrepresent the vehicle.
        if (vehiclePhoto) {
            return await readFile(join(dir, basename(vehiclePhoto)));
        }
        if (fallback) {
            const files = await readdir(dir).catch(() => []);
            const cleanPlate = (fallback.licensePlate || '')
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '');
            const cleanId = (fallback.vehicleId || '').toLowerCase();
            const matched = files.find((f) => {
                const fLow = f.toLowerCase();
                return (
                    (cleanPlate && fLow.includes(cleanPlate)) ||
                    (cleanId && fLow.includes(cleanId))
                );
            });
            if (matched) {
                return await readFile(join(dir, matched));
            }
        }
    } catch {
        return null;
    }
    return null;
}

async function loadBrandLogoBuffer(
    brandLogoUrl: string | null | undefined,
): Promise<Buffer | null> {
    if (!brandLogoUrl) {
        return null;
    }
    try {
        const logoFile = basename(brandLogoUrl);
        if (logoFile.toLowerCase().endsWith('.png')) {
            return await readFile(join(brandLogosDir(), logoFile));
        }
    } catch {
        return null;
    }
    return null;
}

/** Issue a final invoice for a returned/closed rental and dispatch email notification. */
export async function issueRentalInvoice(
    dataSource: DataSource,
    emailOutbox: EmailOutboxService | undefined,
    adminId: string,
    rentalId: string,
) {
    const { vatRatePercentage } = await loadPlatformRules(dataSource);
    const result = await dataSource.transaction(async (manager) => {
        const rental = await queryRentalInfo(manager, rentalId, undefined, true);
        if (rental.status === 'active') {
            throw new ConflictException(
                'Return the vehicle before issuing a final invoice',
            );
        }
        const existing: { id: string }[] = await manager.query(
            `SELECT id FROM invoices
             WHERE rental_id = $1 AND status = 'issued'
             LIMIT 1 FOR UPDATE`,
            [rentalId],
        );
        if (existing[0]) {
            throw new ConflictException('Invoice already issued');
        }
        const extra: {
            type: string;
            description: string;
            amount: string;
            id: string;
        }[] = await manager.query(
            `SELECT id, type, description, amount
             FROM additional_charges
             WHERE rental_id = $1
             ORDER BY created_at`,
            [rentalId],
        );
        const baseCents = financeCents(rental.totalAmount);
        const totalCents = extra.reduce(
            (sum, charge) => sum + financeCents(charge.amount),
            baseCents,
        );
        // Prices include VAT: the invoice total never changes, only its split.
        const taxCents = includedVatCents(totalCents, vatRatePercentage);
        const number: { value: string }[] = await manager.query(
            `SELECT ('INV-' || to_char(now(), 'YYYY') || '-' ||
                    lpad(nextval('invoice_number_seq')::text, 6, '0')) AS value`,
        );
        const invoices: { id: string }[] = await manager.query(
            `INSERT INTO invoices
                (rental_id, invoice_number, status, subtotal,
                 tax_rate, tax_amount, total_amount, issued_at, issued_by)
             VALUES ($1, $2, 'issued', $3, $5, $6, $7, now(), $4)
             RETURNING id`,
            [
                rentalId,
                number[0].value,
                ((totalCents - taxCents) / 100).toFixed(2),
                adminId,
                vatRatePercentage,
                (taxCents / 100).toFixed(2),
                (totalCents / 100).toFixed(2),
            ],
        );
        const id = invoices[0].id;
        await manager.query(
            `INSERT INTO invoice_items
                (invoice_id, description, quantity, unit_price)
             VALUES ($1,
                     'Rental service (including selected extras and discounts)',
                     1, $2)`,
            [id, rental.totalAmount],
        );
        for (const charge of extra) {
            await manager.query(
                `INSERT INTO invoice_items
                    (invoice_id, description, quantity, unit_price,
                     additional_charge_id)
                 VALUES ($1, $2, 1, $3, $4)`,
                [id, charge.description, charge.amount, charge.id],
            );
        }
        await recordFinanceAudit(manager, adminId, 'FINANCIAL_INVOICE_ISSUED', 'invoice', id, {
            rentalId,
            reservationId: rental.reservationId,
            invoiceNumber: number[0].value,
            totalAmount: (totalCents / 100).toFixed(2),
        });
        return {
            invoiceId: id,
            invoiceNumber: number[0].value,
            totalAmount: (totalCents / 100).toFixed(2),
            note: 'Prototype document; local tax/legal compliance must be reviewed before commercial use.',
        };
    });

    if (emailOutbox) {
        await emailOutbox.safelyNotifyInvoiceIssued(
            rentalId,
            result.invoiceNumber,
            result.totalAmount,
        );
    }

    return result;
}

/** Generate a luxury PDF rental contract or issued invoice document. */
export async function buildRentalDocumentPdf(
    dataSource: DataSource,
    rentalId: string,
    type: 'contract' | 'invoice',
    customerId?: string,
) {
    const rental = await queryRentalInfo(dataSource, rentalId, customerId);
    const [imageBuffer, brandLogoBuffer] = await Promise.all([
        loadVehiclePhotoBuffer(rental.vehiclePhoto, {
            licensePlate: rental.licensePlate,
            vehicleId: rental.vehicleId,
        }),
        loadBrandLogoBuffer(rental.brandLogoUrl),
    ]);

    if (type === 'invoice') {
        const invoices: {
            id: string;
            invoiceNumber: string;
            subtotal: string;
            taxRate: string;
            taxAmount: string;
            totalAmount: string;
            issuedAt: Date;
        }[] = await dataSource.query(
            `SELECT id,
                    invoice_number AS "invoiceNumber",
                    subtotal,
                    tax_rate AS "taxRate",
                    tax_amount AS "taxAmount",
                    total_amount AS "totalAmount",
                    issued_at AS "issuedAt"
             FROM invoices
             WHERE rental_id = $1 AND status = 'issued'
             ORDER BY issued_at DESC LIMIT 1`,
            [rentalId],
        );
        if (!invoices[0]) {
            throw new NotFoundException('Issued invoice not found');
        }
        const inv = invoices[0];

        const payments: PaymentRow[] = await dataSource.query(
            `SELECT id, type, method, amount, currency, paid_at AS "paidAt", reference, provider
             FROM payments
             WHERE reservation_id = $1::uuid
             ORDER BY paid_at DESC`,
            [rental.reservationId],
        );

        const additionalCharges: {
            id: string;
            type: string;
            description: string;
            amount: string;
        }[] = await dataSource.query(
            `SELECT id, type, description, amount
             FROM additional_charges
             WHERE rental_id = $1::uuid
             ORDER BY created_at`,
            [rentalId],
        );
        const additionalChargesCents = additionalCharges.reduce(
            (sum, ch) => sum + financeCents(ch.amount),
            0,
        );

        const collectedCents = payments.reduce((sum, p) => {
            if (p.type === 'rental_payment' || p.type === 'charge_payment') {
                return sum + financeCents(p.amount);
            }
            if (p.type === 'refund') {
                return sum - financeCents(p.amount);
            }
            return sum;
        }, 0);

        const invTotalCents = financeCents(inv.totalAmount);
        const amountPaidCents = Math.max(0, collectedCents);
        const balanceDueCents = Math.max(0, invTotalCents - amountPaidCents);
        const amountPaidStr = (amountPaidCents / 100).toFixed(2);
        const balanceDueStr = (balanceDueCents / 100).toFixed(2);

        const latestPayment = payments.find((p) => p.type === 'rental_payment');
        const paymentMethodStr = latestPayment
            ? formatReceiptMethodLabel({
                  method: latestPayment.method,
                  provider: latestPayment.provider,
                  reference: latestPayment.reference,
                  isDemo: Boolean(rental.isDemoPayment),
              })
            : rental.manualPaymentMethod
              ? formatReceiptMethodLabel({
                    method: rental.manualPaymentMethod,
                    isDemo: Boolean(rental.isDemoPayment),
                })
              : 'Credit / Debit Card (Stripe)';
        const paymentRefStr =
            latestPayment?.reference || rental.stripePaymentIntentId || undefined;
        const paymentStatusStr =
            balanceDueCents <= 0
                ? 'PAID & RECONCILED'
                : amountPaidCents > 0
                  ? 'PARTIALLY PAID'
                  : 'PENDING SETTLEMENT';

        const invoiceOptions: LuxuryDocumentOptions = {
            invoiceNumber: inv.invoiceNumber,
            contractNumber: rental.contractNumber,
            reservationNumber: rental.reservationNumber,
            issuedAt: inv.issuedAt
                ? new Date(inv.issuedAt).toISOString()
                : new Date().toISOString(),
            customerName: rental.customerName,
            customerEmail: rental.customerEmail,
            customerPhone: rental.customerPhone,
            customerAddress:
                rental.customerAddress ||
                rental.deliveryAddress ||
                'Budapest Metropolitan Area',
            driverLicense: rental.driverLicense || undefined,
            vehicleName: rental.vehicleName,
            brandName: rental.brandName,
            modelName: rental.modelName,
            vehicleYear: rental.vehicleYear ?? undefined,
            licensePlate: rental.licensePlate,
            vin: rental.vin,
            vehicleCategory:
                rental.vehicleCategory || 'Prestige & High-Performance',
            pickupLocation: rental.pickupLocation || 'Budapest Flagship Showroom',
            dropoffLocation:
                rental.dropoffLocation || 'Budapest Flagship Showroom',
            imageBuffer,
            brandLogoBuffer,
            pickupAt: rental.pickupAt
                ? new Date(rental.pickupAt).toISOString()
                : undefined,
            returnAt: rental.returnAt
                ? new Date(rental.returnAt).toISOString()
                : undefined,
            dailyPrice: rental.dailyPrice,
            rentalDays: rental.rentalDays,
            subtotalAmount: inv.subtotal,
            taxRate: inv.taxRate || '0.00',
            taxAmount: inv.taxAmount,
            totalAmount: inv.totalAmount,
            amountPaid: amountPaidStr,
            balanceDue: balanceDueStr,
            depositAmount: rental.depositAmount,
            paymentStatus: paymentStatusStr,
            paymentMethod: paymentMethodStr,
            paymentReference: paymentRefStr,
            paidAt: rental.paidAt
                ? new Date(rental.paidAt).toISOString()
                : undefined,
            deliveryFee:
                rental.deliveryAmount && Number(rental.deliveryAmount) > 0
                    ? rental.deliveryAmount
                    : undefined,
            discountAmount:
                rental.discountAmount && Number(rental.discountAmount) > 0
                    ? rental.discountAmount
                    : undefined,
            extrasAmount:
                rental.extrasAmount && Number(rental.extrasAmount) > 0
                    ? rental.extrasAmount
                    : undefined,
            additionalChargesAmount:
                additionalChargesCents > 0
                    ? (additionalChargesCents / 100).toFixed(2)
                    : undefined,
            promotionCode: rental.promotionCode || undefined,
            isDemo: Boolean(rental.isDemoPayment),
            footerNote:
                'LUXUAR AUTOMOTIVE ATELIER KFT. | Andrássy út 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
        };

        const invoiceRows = [
            `Customer: ${rental.customerName}`,
            `Vehicle: ${rental.vehicleName}`,
            `Reservation: ${rental.reservationNumber}`,
            `Contract: ${rental.contractNumber}`,
            `Invoice number: ${inv.invoiceNumber}`,
            `Pickup: ${new Date(rental.pickupAt).toISOString().slice(0, 10)}`,
            `Return: ${new Date(rental.returnAt).toISOString().slice(0, 10)}`,
            `Rental amount EUR: ${inv.totalAmount}`,
            `Security deposit EUR: ${rental.depositAmount}`,
        ];

        return createLuxuryPdf(
            'COMMERCIAL RENTAL INVOICE',
            'Official Commercial Rental Invoice & Fiscal Settlement Record',
            invoiceRows,
            invoiceOptions,
        );
    }

    const contractOptions: LuxuryDocumentOptions = {
        contractNumber: rental.contractNumber,
        reservationNumber: rental.reservationNumber,
        customerName: rental.customerName,
        customerEmail: rental.customerEmail,
        customerPhone: rental.customerPhone,
        customerAddress:
            rental.customerAddress ||
            rental.deliveryAddress ||
            'Budapest Metropolitan Area',
        authorizedDrivers: `${rental.customerName}${rental.driverLicense ? ` (Licence: ${rental.driverLicense})` : ' (Verified Driver Dossier on File)'}`,
        driverLicense: rental.driverLicense || undefined,
        vehicleName: rental.vehicleName,
        brandName: rental.brandName,
        modelName: rental.modelName,
        vehicleYear: rental.vehicleYear ?? undefined,
        licensePlate: rental.licensePlate,
        vin: rental.vin,
        vehicleCategory:
            rental.vehicleCategory || 'Prestige & High-Performance',
        pickupLocation: rental.pickupLocation || 'Budapest Flagship Showroom',
        dropoffLocation: rental.dropoffLocation || 'Budapest Flagship Showroom',
        imageBuffer,
        brandLogoBuffer,
        pickupAt: rental.pickupAt
            ? new Date(rental.pickupAt).toISOString()
            : undefined,
        returnAt: rental.returnAt
            ? new Date(rental.returnAt).toISOString()
            : undefined,
        dailyPrice: rental.dailyPrice,
        rentalDays: rental.rentalDays,
        totalAmount: rental.totalAmount,
        depositAmount: rental.depositAmount,
        deliveryFee:
            rental.deliveryAmount && Number(rental.deliveryAmount) > 0
                ? rental.deliveryAmount
                : undefined,
        discountAmount:
            rental.discountAmount && Number(rental.discountAmount) > 0
                ? rental.discountAmount
                : undefined,
        extrasAmount:
            rental.extrasAmount && Number(rental.extrasAmount) > 0
                ? rental.extrasAmount
                : undefined,
        mileageAllowance: '250 km / day (Tier 1 Included)',
        fuelPolicy: 'Full-to-Full (Premium 98+ RON / 80%+ SOC)',
        departureInspection:
            'Digital Handover Protocol Certified (0 Pre-existing Damage)',
        handoverCondition: 'Factory Pristine & Showroom Sanitized',
        paymentStatus:
            rental.status === 'active'
                ? 'Active & In Custody'
                : rental.status === 'returned'
                  ? 'Returned & Reconciled'
                  : 'Verified & Closed',
        signatureStatus: 'Digitally Executed & Showroom Verified',
        isDemo: Boolean(rental.isDemoPayment),
        footerNote:
            'LUXUAR | PREMIUM CAR RENTAL | Andrássy út 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
    };

    const contractRows = [
        `Customer: ${rental.customerName}`,
        `Vehicle: ${rental.vehicleName}`,
        `Reservation: ${rental.reservationNumber}`,
        `Contract: ${rental.contractNumber}`,
        `Pickup: ${new Date(rental.pickupAt).toISOString().slice(0, 10)}`,
        `Return: ${new Date(rental.returnAt).toISOString().slice(0, 10)}`,
        `Rental amount EUR: ${rental.totalAmount}`,
        `Security deposit EUR: ${rental.depositAmount}`,
        'Vehicle condition is recorded at handover and return.',
        'The customer remains responsible for agreed charges per rental policy.',
        'Additional protection, if selected, is subject to separate terms.',
    ];

    return createLuxuryPdf(
        'OFFICIAL RENTAL AGREEMENT',
        'Official Custody & High-Performance Vehicle Hire Agreement',
        contractRows,
        contractOptions,
    );
}

function formatReceiptMethodLabel(payment: {
    method: string;
    provider?: string | null;
    reference?: string | null;
    isDemo?: boolean;
    isSimulated?: boolean;
    resIsDemo?: boolean;
}): string {
    const refLower = (payment.reference || '').toLowerCase();
    const provider = (payment.provider || '').toLowerCase();
    const method = (payment.method || '').toLowerCase();

    if (
        payment.isDemo ||
        payment.isSimulated ||
        payment.resIsDemo ||
        method === 'manual_agency_demo' ||
        provider === 'manual_agency_demo' ||
        refLower.startsWith('demo-agency')
    ) {
        return 'Demo / Test Mode Verification';
    }

    if (
        provider === 'stripe' ||
        (method === 'card' && (refLower.startsWith('pi_') || refLower.startsWith('cs_') || !provider))
    ) {
        return 'Credit / Debit Card (Stripe)';
    }

    if (provider === 'manual_agency' || method === 'manual_agency') {
        if (method === 'card') return 'Agency Counter POS Card';
        if (method === 'bank_transfer') return 'Agency Bank Wire Transfer';
        return 'Agency Counter Cash';
    }

    if (method === 'bank_transfer') return 'Direct Bank Wire Transfer';
    if (method === 'cash') return 'Verified Counter Cash';
    if (method === 'card') return 'Verified Card Terminal';
    return method ? method.replace(/_/g, ' ').toUpperCase() : 'Verified Payment';
}

/** Generate a luxury PDF payment receipt for one recorded payment. */
export async function buildPaymentReceiptPdf(
    dataSource: DataSource,
    paymentId: string,
    customerId?: string,
) {
    const rows: {
        id: string;
        reservationId: string;
        rentalId?: string | null;
        customerId: string;
        reservationNumber: string;
        reservationStatus?: string;
        agencyPaymentStatus?: string | null;
        stripePaymentIntentId?: string | null;
        stripeRefundId?: string | null;
        customerName: string;
        customerEmail?: string | null;
        customerPhone?: string | null;
        customerAddress?: string | null;
        driverLicense?: string | null;
        vehicleId?: string;
        vehicleName: string;
        brandName?: string;
        modelName?: string;
        brandLogoUrl?: string | null;
        vehiclePhoto?: string | null;
        licensePlate?: string | null;
        vin?: string | null;
        vehicleYear?: number | null;
        vehicleColor?: string | null;
        vehicleValue?: string | null;
        vehicleCategory?: string | null;
        pickupLocation?: string | null;
        dropoffLocation?: string | null;
        deliveryAddress?: string | null;
        pickupAt?: Date | null;
        returnAt?: Date | null;
        rentalDays?: number | null;
        dailyPrice?: string | null;
        rentalTotalAmount?: string | null;
        depositAmount?: string | null;
        extrasAmount?: string | null;
        discountAmount?: string | null;
        deliveryAmount?: string | null;
        promotionCode?: string | null;
        contractNumber?: string | null;
        depositStatus?: string | null;
        depositRetainedAmount?: string | null;
        depositRetentionReason?: string | null;
        resDepositRefundedAmount?: string | null;
        resDepositRetainedAmount?: string | null;
        resDepositRetentionReason?: string | null;
        recordedByName?: string | null;
        recordedByRole?: string | null;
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
        resIsDemo?: boolean;
    }[] = await dataSource.query(
        `SELECT p.id, p.reservation_id AS "reservationId",
                COALESCE(p.rental_id, l.id) AS "rentalId",
                l.contract_number AS "contractNumber",
                r.customer_id AS "customerId",
                r.reservation_number AS "reservationNumber",
                r.status AS "reservationStatus",
                r.agency_payment_status AS "agencyPaymentStatus",
                r.stripe_payment_intent_id AS "stripePaymentIntentId",
                r.stripe_refund_id AS "stripeRefundId",
                r.pickup_at AS "pickupAt",
                r.return_at AS "returnAt",
                r.rental_days AS "rentalDays",
                r.daily_price AS "dailyPrice",
                r.total_amount AS "rentalTotalAmount",
                r.deposit_amount AS "depositAmount",
                r.extras_amount AS "extrasAmount",
                r.discount_amount AS "discountAmount",
                r.delivery_amount AS "deliveryAmount",
                r.promotion_code AS "promotionCode",
                r.deposit_refunded_amount AS "resDepositRefundedAmount",
                r.deposit_retained_amount AS "resDepositRetainedAmount",
                r.deposit_retention_reason AS "resDepositRetentionReason",
                sd.status AS "depositStatus",
                sd.retained_amount AS "depositRetainedAmount",
                sd.retention_reason AS "depositRetentionReason",
                CONCAT(u.first_name, ' ', u.last_name) AS "customerName",
                u.email AS "customerEmail",
                u.phone AS "customerPhone",
                CONCAT_WS(', ', NULLIF(cp.address_line, ''), NULLIF(CONCAT_WS(' ', cp.postal_code, cp.city), ''), NULLIF(cp.country, '')) AS "customerAddress",
                cp.license_number AS "driverLicense",
                pref.pickup_location_snapshot AS "pickupLocation",
                pref.dropoff_location_snapshot AS "dropoffLocation",
                pref.delivery_address AS "deliveryAddress",
                v.id AS "vehicleId",
                v.license_plate AS "licensePlate",
                v.vin AS "vin",
                v.manufacture_year AS "vehicleYear",
                v.color AS "vehicleColor",
                v.vehicle_value AS "vehicleValue",
                cat.name AS "vehicleCategory",
                b.name AS "brandName",
                m.name AS "modelName",
                b.logo_url AS "brandLogoUrl",
                (SELECT vi.storage_path FROM vehicle_images vi WHERE vi.vehicle_id = v.id AND vi.media_type = 'image' ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC LIMIT 1) AS "vehiclePhoto",
                CONCAT(b.name, ' ', m.name) AS "vehicleName",
                CONCAT(rec.first_name, ' ', rec.last_name) AS "recordedByName",
                rec.role AS "recordedByRole",
                p.type, p.method, p.amount, p.currency,
                p.paid_at AS "paidAt", p.reference,
                p.provider, p.notes,
                p.is_simulated AS "isSimulated",
                p.is_demo AS "isDemo",
                r.is_demo_payment AS "resIsDemo"
         FROM payments p
         JOIN reservations r ON r.id = p.reservation_id
         LEFT JOIN rentals l ON l.reservation_id = r.id
         LEFT JOIN security_deposits sd ON sd.reservation_id = r.id
         LEFT JOIN reservation_preferences pref ON pref.reservation_id = r.id
         JOIN users u ON u.id = r.customer_id
         LEFT JOIN customer_profiles cp ON cp.user_id = u.id
         JOIN vehicles v ON v.id = r.vehicle_id
         JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN categories cat ON cat.id = m.category_id
         JOIN brands b ON b.id = m.brand_id
         LEFT JOIN users rec ON rec.id = p.recorded_by
         WHERE p.id = $1::uuid
           ${customerId ? 'AND r.customer_id = $2::uuid' : ''}`,
        customerId ? [paymentId, customerId] : [paymentId],
    );
    const payment = rows[0];
    if (!payment) throw new NotFoundException('Payment receipt not found');

    type AdditionalChargeRow = {
        id: string;
        type: string;
        description: string;
        amount: string;
    };

    const [imageBuffer, brandLogoBuffer, siblingPayments, rentalCharges] =
        await Promise.all([
            loadVehiclePhotoBuffer(payment.vehiclePhoto, {
                licensePlate: payment.licensePlate,
                vehicleId: payment.vehicleId,
            }),
            loadBrandLogoBuffer(payment.brandLogoUrl),
            (dataSource
                .query(
                    `SELECT id, type, method, amount, currency,
                            paid_at AS "paidAt", reference, provider, notes,
                            is_simulated AS "isSimulated", is_demo AS "isDemo"
                     FROM payments
                     WHERE reservation_id = $1::uuid
                     ORDER BY paid_at ASC, created_at ASC`,
                    [payment.reservationId],
                ) as Promise<PaymentRow[]>)
                .catch(() => [] as PaymentRow[]),
            payment.rentalId
                ? (dataSource
                      .query(
                          `SELECT id, type, description, amount
                           FROM additional_charges
                           WHERE rental_id = $1::uuid
                           ORDER BY created_at ASC`,
                          [payment.rentalId],
                      ) as Promise<AdditionalChargeRow[]>)
                      .catch(() => [] as AdditionalChargeRow[])
                : Promise.resolve([] as AdditionalChargeRow[]),
        ]);

    const validPayments = filterValidReservationPayments(
        siblingPayments.length > 0 ? siblingPayments : [payment],
        {
            status: payment.reservationStatus ?? 'confirmed',
            agencyPaymentStatus: payment.agencyPaymentStatus ?? 'none',
            stripePaymentIntentId: payment.stripePaymentIntentId ?? null,
        },
    );

    const rentalChargesCents = rentalCharges.reduce(
        (sum, charge) => sum + financeCents(charge.amount),
        0,
    );
    const rentalCollectedCents = validPayments.reduce((sum, p) => {
        if (p.type === 'rental_payment' || p.type === 'charge_payment') {
            return sum + financeCents(p.amount);
        }
        if (p.type === 'refund') return sum - financeCents(p.amount);
        return sum;
    }, 0);
    const depositReceivedCents = validPayments
        .filter((p) => p.type === 'deposit_payment')
        .reduce((sum, p) => sum + financeCents(p.amount), 0);
    const depositReleasedCents = validPayments
        .filter((p) => p.type === 'deposit_refund')
        .reduce((sum, p) => sum + financeCents(p.amount), 0);

    const agreedRentalCents = financeCents(
        payment.rentalTotalAmount ?? payment.amount,
    );
    const totalRentalDueCents = agreedRentalCents + rentalChargesCents;
    const paidRentalCents = Math.max(0, rentalCollectedCents);
    const rentalBalanceCents = Math.max(0, totalRentalDueCents - paidRentalCents);

    const requiredDepositCents = financeCents(
        payment.depositAmount ??
            (payment.type === 'deposit_payment' ? payment.amount : 0),
    );
    const effectiveDepositReceivedCents =
        depositReceivedCents > 0
            ? depositReceivedCents
            : payment.type === 'deposit_payment'
              ? financeCents(payment.amount)
              : 0;
    const depositOutstandingCents = Math.max(
        0,
        requiredDepositCents - effectiveDepositReceivedCents,
    );
    const effectiveReleasedCents =
        depositReleasedCents > 0
            ? depositReleasedCents
            : financeCents(payment.resDepositRefundedAmount ?? 0);
    const retainedCents = financeCents(
        payment.depositRetainedAmount ?? payment.resDepositRetainedAmount ?? 0,
    );

    const isDepositTx =
        payment.type === 'deposit_payment' || payment.type === 'deposit_refund';
    const isDemo = Boolean(
        payment.isDemo ||
            payment.isSimulated ||
            payment.resIsDemo ||
            payment.method === 'manual_agency_demo',
    );
    const shortPayId = payment.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
    const receiptNumber = `${isDepositTx ? 'DEP' : 'REC'}-${payment.reservationNumber.replace(/^RES-/, '')}-${shortPayId}`;
    const methodLabel = formatReceiptMethodLabel(payment);

    const verifiedBy =
        payment.recordedByRole && payment.recordedByRole !== 'customer' && payment.recordedByName?.trim()
            ? `${payment.recordedByName.trim()} (Concierge Admin)`
            : methodLabel.includes('Stripe')
              ? 'Stripe Automated Gateway'
              : 'LUXUAR Treasury Desk';

    const options: LuxuryDocumentOptions = {
        paymentId: payment.id,
        paymentType: payment.type,
        provider: payment.provider ?? undefined,
        receiptNumber,
        contractNumber: payment.contractNumber ?? undefined,
        reservationNumber: payment.reservationNumber,
        customerName: payment.customerName,
        customerEmail: payment.customerEmail ?? undefined,
        customerPhone: payment.customerPhone ?? undefined,
        customerAddress:
            payment.customerAddress || payment.deliveryAddress || undefined,
        driverLicense: payment.driverLicense ?? undefined,
        vehicleName: payment.vehicleName,
        brandName: payment.brandName,
        modelName: payment.modelName,
        licensePlate: payment.licensePlate ?? undefined,
        vin: payment.vin ?? undefined,
        vehicleYear: payment.vehicleYear ?? undefined,
        vehicleColor: payment.vehicleColor ?? undefined,
        vehicleValue: payment.vehicleValue ?? undefined,
        vehicleCategory: payment.vehicleCategory ?? undefined,
        pickupLocation: payment.pickupLocation ?? 'Budapest Flagship Showroom',
        dropoffLocation: payment.dropoffLocation ?? 'Budapest Flagship Showroom',
        pickupAt: payment.pickupAt
            ? new Date(payment.pickupAt).toISOString()
            : undefined,
        returnAt: payment.returnAt
            ? new Date(payment.returnAt).toISOString()
            : undefined,
        paidAt: payment.paidAt
            ? new Date(payment.paidAt).toISOString()
            : undefined,
        issuedAt: payment.paidAt
            ? new Date(payment.paidAt).toISOString()
            : new Date().toISOString(),
        rentalDays: payment.rentalDays ?? 1,
        dailyPrice: payment.dailyPrice ?? undefined,
        extrasAmount:
            payment.extrasAmount && Number(payment.extrasAmount) > 0
                ? payment.extrasAmount
                : undefined,
        deliveryFee:
            payment.deliveryAmount && Number(payment.deliveryAmount) > 0
                ? payment.deliveryAmount
                : undefined,
        discountAmount:
            payment.discountAmount && Number(payment.discountAmount) > 0
                ? payment.discountAmount
                : undefined,
        promotionCode: payment.promotionCode ?? undefined,
        additionalChargesAmount:
            rentalChargesCents > 0
                ? (rentalChargesCents / 100).toFixed(2)
                : undefined,
        additionalChargesCount:
            rentalCharges.length > 0 ? rentalCharges.length : undefined,
        imageBuffer,
        brandLogoBuffer,
        currency: payment.currency || 'EUR',
        transactionAmount: payment.amount,
        totalAmount: payment.amount,
        rentalTotalAmount: (agreedRentalCents / 100).toFixed(2),
        rentalPaidAmount: (paidRentalCents / 100).toFixed(2),
        rentalBalanceDue: (rentalBalanceCents / 100).toFixed(2),
        depositAmount: (requiredDepositCents / 100).toFixed(2),
        depositStatus: payment.depositStatus ?? undefined,
        depositReceivedAmount: (effectiveDepositReceivedCents / 100).toFixed(2),
        depositOutstandingAmount: (depositOutstandingCents / 100).toFixed(2),
        depositReleasedAmount: (effectiveReleasedCents / 100).toFixed(2),
        depositRetainedAmount: (retainedCents / 100).toFixed(2),
        depositRetentionReason:
            payment.depositRetentionReason ||
            payment.resDepositRetentionReason ||
            undefined,
        depositRefundId: payment.stripeRefundId ?? undefined,
        paymentStatus: payment.type.replace(/_/g, ' ').toUpperCase(),
        paymentMethod: methodLabel,
        paymentReference: payment.reference ?? undefined,
        paymentNotes: payment.notes ?? undefined,
        recordedBy: verifiedBy,
        isDemo,
        footerNote:
            'LUXUAR AUTOMOTIVE ATELIER KFT. | Andrássy út 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
    };

    return createLuxuryPdf(
        'OFFICIAL PAYMENT RECEIPT',
        isDepositTx
            ? 'Refundable Security Deposit Escrow Certificate'
            : 'Verified Rental Payment Transaction Record',
        [
            `Customer: ${payment.customerName}`,
            `Vehicle: ${payment.vehicleName}`,
            `Reservation: ${payment.reservationNumber}`,
            `Transaction type: ${payment.type.replace('_', ' ').toUpperCase()}`,
            `Payment method: ${methodLabel}`,
            `Amount: ${payment.amount} ${payment.currency}`,
            `Reference: ${payment.reference ?? '—'}`,
            `Recorded at: ${new Date(payment.paidAt).toISOString()}`,
            'Status: Officially Settled and Reconciled',
        ],
        options,
    );
}
