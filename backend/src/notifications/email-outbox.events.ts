import { hashAuthToken } from '../auth/auth-verification.queries.js';
import { emailCode } from '../auth/email-code.js';
import { paymentWindowLabel } from '../settings/platform-rules.js';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Reservation } from '../reservations/entities/reservation.entity.js';
import {
    ensureCustomerNotification,
    findNotificationId,
    loadRentalDetails,
    loadReservationDetails,
    loadReservationDetailsByNumber,
} from './email-outbox.queries.js';
import { resolveVehicleImageUrl } from './email-outbox.smtp.js';
import type { EnqueueEmailInput } from './email-outbox.types.js';
import {
    renderLuxuarEmailHtml,
    renderLuxuarEmailText,
} from './luxuar-email-template.js';

export type ReservationEmailEvent =
    | 'created'
    | 'confirmed'
    | 'rejected'
    | 'cancelled'
    | 'awaiting_payment'
    | 'cancelled_unpaid'
    | 'active_rental'
    | 'completed';

export interface OutboxDispatcherDeps {
    db: DataSource;
    configService?: ConfigService;
    ensureSchema: () => Promise<void>;
    enqueueEmail: (
        input: EnqueueEmailInput,
    ) => Promise<{ id: string | null; deduplicated: boolean }>;
    processOutboxBatch: (limit?: number) => Promise<unknown>;
}

function getFrontendBaseUrl(configService?: ConfigService): string {
    return (
        configService?.get<string>('FRONTEND_URL') ??
        process.env.FRONTEND_URL ??
        'http://localhost:3000'
    ).replace(/\/$/, '');
}

export async function dispatchReservationEventEmail(
    deps: OutboxDispatcherDeps,
    event: ReservationEmailEvent,
    reservation: Pick<
        Reservation,
        'id' | 'customerId' | 'reservationNumber' | 'decisionReason'
    > & Partial<Pick<Reservation, 'paymentDeadlineAt'>>,
): Promise<void> {
    await deps.ensureSchema();
    const details = await loadReservationDetails(deps.db, reservation.id);
    const reservationNumber =
        details?.reservationNumber ?? reservation.reservationNumber;
    const customerId = details?.customerId ?? reservation.customerId;
    const customerName = details?.customerName || 'Valued Client';
    const vehicleName = details?.vehicleName || 'your selected vehicle';
    const pickupLocation =
        details?.pickupLocation || 'Assigned LUXUAR Agency';
    const returnLocation = details?.returnLocation || pickupLocation;
    const pickupAt = details?.pickupAt
        ? new Date(details.pickupAt).toISOString()
        : 'Scheduled pick-up';
    const returnAt = details?.returnAt
        ? new Date(details.returnAt).toISOString()
        : 'Scheduled return';
    const totalAmount = details?.totalAmount
        ? `EUR ${Number(details.totalAmount).toFixed(2)}`
        : 'As quoted';
    const notificationId = await findNotificationId(
        deps.db,
        customerId,
        `reservation:${reservation.id}:${event}:customer`,
    );

    const rawRental = Number(details?.totalAmount || 0);
    const rawDeposit = Number(details?.depositAmount || 0);
    const grandTotal = `EUR ${(rawRental + rawDeposit).toFixed(2)}`;
    const depositFormatted = `EUR ${rawDeposit.toFixed(2)}`;
    const frontendBaseUrl = getFrontendBaseUrl(deps.configService);
    const paymentUrl = `${frontendBaseUrl}/account/payments/${reservationNumber}`;
    const vehiclesUrl = `${frontendBaseUrl}/vehicles`;
    const reservationsUrl = `${frontendBaseUrl}/account/reservations`;
    const vehiclePhotoUrl = resolveVehicleImageUrl(
        details?.vehiclePhoto,
        deps.configService,
    );

    if (event === 'awaiting_payment') {
        const payWindow = paymentWindowLabel(reservation.paymentDeadlineAt);
        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION UPDATE',
            heading: 'Your reservation has been approved.',
            customerName,
            introMessage: `Your reservation request ${reservationNumber} has been approved by LUXUAR Concierge!`,
            detailsTitle: 'RESERVATION SUMMARY',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                { label: 'Rental Dates', value: `${pickupAt} to ${returnAt}` },
                { label: 'Rental Price', value: totalAmount },
                { label: 'Security Deposit', value: depositFormatted },
                { label: 'Grand Total Payable', value: grandTotal },
                { label: 'Status', value: 'Awaiting Payment', isStatus: true },
            ],
            postMessage:
                'PAYMENT DEADLINE: You have ' + payWindow + ' to complete your secure payment. Once verified by Stripe, your reservation will immediately transition to CONFIRMED.',
            ctaButton: {
                label: 'COMPLETE SECURE PAYMENT →',
                url: paymentUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:awaiting_payment`,
            templateType: 'booking_approved_awaiting_payment',
            notificationId,
            subject: `Reservation Approved — Payment Required`,
            message: [
                `Dear ${customerName},`,
                '',
                `Your reservation request ${reservationNumber} has been approved by LUXUAR Concierge!`,
                '',
                'RESERVATION SUMMARY:',
                `• Reservation Reference: ${reservationNumber}`,
                `• Vehicle: ${vehicleName}`,
                `• Rental Dates: ${pickupAt} to ${returnAt}`,
                `• Rental Price: ${totalAmount}`,
                `• Refundable Security Deposit: ${depositFormatted}`,
                `• Grand Total Payable: ${grandTotal}`,
                '',
                `PAYMENT DEADLINE: You have ${payWindow} to complete your secure payment.`,
                'Please click the secure button below to complete checkout via Stripe:',
                paymentUrl,
                '',
                'Once verified by Stripe, your reservation will immediately transition to CONFIRMED.',
                '',
                'Kind regards, The LUXUAR Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'cancelled_unpaid') {
        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION UPDATE',
            heading: 'Your reservation has been cancelled.',
            customerName,
            introMessage:
                'Your reservation has been cancelled because the payment deadline expired without a verified payment.',
            detailsTitle: 'RESERVATION DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                {
                    label: 'Status',
                    value: 'Cancelled — Unpaid',
                    isStatus: true,
                },
            ],
            postMessage:
                'You are welcome to explore our collection and submit a new reservation request.',
            ctaButton: {
                label: 'EXPLORE THE COLLECTION →',
                url: vehiclesUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:cancelled_unpaid`,
            templateType: 'booking_cancelled_unpaid',
            notificationId,
            subject: `Reservation Cancelled — Payment Deadline Expired`,
            message: [
                `Dear ${customerName},`,
                '',
                'Your reservation has been cancelled because the payment deadline expired without a verified payment.',
                '',
                'RESERVATION DETAILS',
                `• Vehicle: ${vehicleName}`,
                `• Reference: ${reservationNumber}`,
                '• Status: Cancelled — Unpaid',
                '',
                'You are welcome to explore our collection and submit a new reservation request:',
                vehiclesUrl,
                '',
                'Kind regards, The LUXUAR Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'active_rental') {
        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RENTAL UPDATE',
            heading: 'Your rental is now active.',
            customerName,
            introMessage: `Your rental for ${vehicleName} (Reservation ${reservationNumber}) is now active.`,
            detailsTitle: 'RENTAL DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                {
                    label: 'Scheduled Return',
                    value: `${returnAt} at ${returnLocation}`,
                },
                { label: 'Status', value: 'Active Rental', isStatus: true },
            ],
            postMessage: 'Have an exceptional journey with LUXUAR.',
            ctaButton: {
                label: 'VIEW RESERVATION DETAILS →',
                url: reservationsUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:active_rental`,
            templateType: 'vehicle_handover',
            notificationId,
            subject: `Vehicle Active Rental Started — LUXUAR ${reservationNumber}`,
            message: [
                `Dear ${customerName},`,
                '',
                `Your rental for ${vehicleName} (Reservation ${reservationNumber}) is now active.`,
                `Scheduled return: ${returnAt} at ${returnLocation}.`,
                '',
                'Have an exceptional journey with LUXUAR.',
                '',
                'Kind regards, The LUXUAR Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'completed') {
        const refundedAmount =
            details?.depositRefundedAmount != null
                ? `EUR ${Number(details.depositRefundedAmount).toFixed(2)}`
                : 'EUR 0.00';
        const retainedAmount =
            details?.depositRetainedAmount != null
                ? `EUR ${Number(details.depositRetainedAmount).toFixed(2)}`
                : 'EUR 0.00';
        const reason =
            details?.depositRetentionReason?.trim() ||
            (Number(details?.depositRetainedAmount || 0) > 0
                ? 'Documented vehicle return damage'
                : 'No damage detected');
        const status = details?.depositRefundStatus || 'refunded';

        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RENTAL COMPLETED',
            heading: 'Rental Completed & Security Deposit Processed',
            customerName,
            introMessage: `The return of vehicle ${vehicleName} for reservation ${reservationNumber} has been finalized.`,
            detailsTitle: 'SECURITY DEPOSIT STATEMENT',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                { label: 'Initial Deposit', value: depositFormatted },
                { label: 'Documented Deduction', value: retainedAmount },
                { label: 'Reason / Notes', value: reason },
                { label: 'Refunded Amount', value: refundedAmount },
                { label: 'Stripe Refund Status', value: status, isStatus: true },
            ],
            postMessage:
                'Thank you for traveling with LUXUAR. We look forward to welcoming you on your next journey.',
            ctaButton: {
                label: 'VIEW RECEIPT & STATEMENT →',
                url: paymentUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:completed`,
            templateType: 'deposit_refunded',
            notificationId,
            subject: `Rental Completed & Security Deposit Processed`,
            message: [
                `Dear ${customerName},`,
                '',
                `The return of vehicle ${vehicleName} for reservation ${reservationNumber} has been finalized.`,
                '',
                'ITEMIZED SECURITY DEPOSIT STATEMENT:',
                `• Initial Security Deposit: ${depositFormatted}`,
                `• Documented Deduction: ${retainedAmount}`,
                `• Reason / Notes: ${reason}`,
                `• Refunded Amount: ${refundedAmount}`,
                `• Stripe Refund Status: ${status}`,
                '',
                'View your full financial receipt and rental history at:',
                paymentUrl,
                '',
                'Thank you for traveling with LUXUAR. We look forward to your next journey.',
                '',
                'Kind regards, The LUXUAR Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'confirmed') {
        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION CONFIRMATION',
            heading: 'Your reservation is confirmed.',
            customerName,
            introMessage: `Your payment for reservation ${reservationNumber} has been successfully verified via Stripe! We look forward to welcoming you.`,
            detailsTitle: 'BOOKING DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                { label: 'Pick-up Date', value: `${pickupAt} (${pickupLocation})` },
                { label: 'Return Date', value: `${returnAt} (${returnLocation})` },
                {
                    label: 'Total Paid',
                    value: `${grandTotal} (Rental: ${totalAmount} + Deposit: ${depositFormatted})`,
                },
                { label: 'Status', value: 'Confirmed — Paid', isStatus: true },
            ],
            postMessage:
                'Your receipt and booking voucher are available in your account.',
            ctaButton: {
                label: 'VIEW RESERVATION DETAILS →',
                url: paymentUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:confirmed`,
            templateType: 'booking_confirmed',
            notificationId,
            subject: `Reservation Confirmed — Payment Received — Reservation ${reservationNumber} confirmed — LUXUAR`,
            message: [
                `Dear ${customerName},`,
                '',
                `Your payment for reservation ${reservationNumber} has been successfully verified via Stripe!`,
                '',
                'BOOKING DETAILS:',
                `• Reservation Reference: ${reservationNumber}`,
                `• Vehicle: ${vehicleName}`,
                `• Pick-up Date: ${pickupAt} (${pickupLocation})`,
                `• Return Date: ${returnAt} (${returnLocation})`,
                `• Total Paid: ${grandTotal} (Rental: ${totalAmount} + Deposit: ${depositFormatted})`,
                '',
                'Your receipt and booking voucher are available at:',
                paymentUrl,
                '',
                'We look forward to welcoming you.',
                '',
                'LUXUAR Concierge Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'cancelled') {
        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION UPDATE',
            heading: 'Your reservation has been cancelled.',
            customerName,
            introMessage: `Your reservation ${reservationNumber} for ${vehicleName} has been cancelled.`,
            detailsTitle: 'RESERVATION DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                {
                    label: 'Scheduled Pick-up',
                    value: `${pickupAt} (${pickupLocation})`,
                },
                { label: 'Status', value: 'Cancelled', isStatus: true },
            ],
            postMessage:
                'You are welcome to explore our collection and submit a new reservation request.',
            ctaButton: {
                label: 'EXPLORE THE COLLECTION →',
                url: vehiclesUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:cancelled`,
            templateType: 'booking_cancelled',
            notificationId,
            subject: `Reservation Cancelled — Reservation ${reservationNumber} cancelled — LUXUAR`,
            message: [
                `Dear ${customerName},`,
                '',
                `Your reservation ${reservationNumber} for ${vehicleName} has been cancelled.`,
                `Scheduled pick-up: ${pickupAt} (${pickupLocation})`,
                '',
                'If you wish to make a new booking, please visit /vehicles.',
                '',
                'LUXUAR Concierge Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'rejected') {
        const reason =
            reservation.decisionReason?.trim() ||
            details?.decisionReason?.trim() ||
            'Vehicle scheduling conflict';

        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION UPDATE',
            heading: 'Reservation Request Declined',
            customerName,
            introMessage: `Thank you for your interest in LUXUAR. Regrettably, your reservation request ${reservationNumber} for ${vehicleName} could not be approved at this time.\nReason: ${reason}.`,
            detailsTitle: 'RESERVATION DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                { label: 'Status', value: 'Declined', isStatus: true },
            ],
            postMessage:
                'No payment was collected, and any provisional hold on your vehicle has been released. We warmly invite you to select another vehicle from our fleet.',
            ctaButton: {
                label: 'EXPLORE THE COLLECTION →',
                url: vehiclesUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:rejected`,
            templateType: 'booking_rejected',
            notificationId,
            subject: `Reservation Request Declined`,
            message: [
                `Dear ${customerName},`,
                '',
                `Thank you for your interest in LUXUAR. Regrettably, your reservation request ${reservationNumber} for ${vehicleName} could not be approved at this time.`,
                `Reason: ${reason}.`,
                '',
                'No payment was collected, and any provisional hold on your vehicle has been released.',
                'We warmly invite you to select another vehicle from our fleet:',
                `${vehiclesUrl}`,
                '',
                'LUXUAR Concierge Team',
            ].join('\n'),
            htmlMessage,
        });
    } else if (event === 'created') {
        const pickupFormatted = details?.pickupAt
            ? new Date(details.pickupAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
              })
            : pickupAt;
        const returnFormatted = details?.returnAt
            ? new Date(details.returnAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
              })
            : returnAt;

        const htmlMessage = renderLuxuarEmailHtml({
            kicker: 'RESERVATION RECEIVED',
            heading: 'Your reservation request has been received.',
            customerName,
            introMessage: `Thank you for choosing LUXUAR. We have received your reservation request ${reservationNumber} for ${vehicleName}.`,
            detailsTitle: 'RESERVATION DETAILS',
            vehicleName,
            vehiclePhotoUrl,
            rows: [
                { label: 'Reference', value: reservationNumber },
                { label: 'Pickup Date', value: pickupFormatted },
                { label: 'Return Date', value: returnFormatted },
                { label: 'Collection Agency', value: pickupLocation },
                { label: 'Status', value: 'Pending Approval', isStatus: true },
            ],
            postMessage:
                'Our administration team is currently reviewing your request. You will receive an email as soon as your booking is approved, with a secure link to complete payment.',
            ctaButton: {
                label: 'VIEW YOUR RESERVATIONS →',
                url: reservationsUrl,
            },
            signoff: 'Kind regards, The LUXUAR Team',
        });

        await deps.enqueueEmail({
            customerId,
            recipientEmail: details?.customerEmail ?? null,
            eventKey: `reservation:${reservation.id}:created`,
            templateType: 'booking_created',
            notificationId,
            subject: `Reservation Received — Pending Approval`,
            message: [
                `Dear ${customerName},`,
                '',
                `Thank you for choosing LUXUAR. We have received your reservation request ${reservationNumber} for ${vehicleName}.`,
                '',
                'RESERVATION DETAILS',
                `• Vehicle: ${vehicleName}`,
                `• Reference: ${reservationNumber}`,
                `• Pickup Date: ${pickupFormatted}`,
                `• Return Date: ${returnFormatted}`,
                `• Collection Agency: ${pickupLocation}`,
                '• Status: Pending Approval',
                '',
                'Our administration team is currently reviewing your request.',
                'You will receive an email as soon as your booking is approved, with a secure link to complete payment.',
                '',
                'Kind regards, The LUXUAR Team',
            ].join('\n'),
            htmlMessage,
        });
    }

    await deps.processOutboxBatch();
}

export async function dispatchNoShowEmail(
    deps: OutboxDispatcherDeps,
    customerId: string,
    reservationId: string,
): Promise<void> {
    await deps.ensureSchema();
    const details = await loadReservationDetails(deps.db, reservationId);
    const reservationNumber = details?.reservationNumber ?? reservationId;
    const customerName = details?.customerName || 'Valued Client';
    const vehicleName = details?.vehicleName || 'your reserved vehicle';
    const notificationId = await findNotificationId(
        deps.db,
        customerId,
        `reservation:${reservationId}:no_show:customer`,
    );

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'RESERVATION UPDATE',
        heading: 'Reservation Cancelled (No-Show)',
        customerName,
        introMessage: `Reservation ${reservationNumber} for ${vehicleName} was marked as a no-show because check-in was not completed before the pick-up deadline.`,
        detailsTitle: 'RESERVATION DETAILS',
        vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            details?.vehiclePhoto,
            deps.configService,
        ),
        rows: [
            { label: 'Reference', value: reservationNumber },
            { label: 'Status', value: 'Cancelled — No-Show', isStatus: true },
        ],
        postMessage:
            'The reserved vehicle has been released back into fleet availability. You are welcome to explore our collection and submit a new reservation request.',
        ctaButton: {
            label: 'EXPLORE THE COLLECTION →',
            url: `${getFrontendBaseUrl(deps.configService)}/vehicles`,
        },
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId,
        recipientEmail: details?.customerEmail ?? null,
        eventKey: `reservation:${reservationId}:no_show`,
        templateType: 'booking_no_show',
        notificationId,
        subject: `Reservation ${reservationNumber} cancelled (no-show) — LUXUAR`,
        message: [
            `Dear ${customerName},`,
            '',
            `Reservation ${reservationNumber} for ${vehicleName} was marked as a no-show because check-in was not completed before the pick-up deadline.`,
            'The reserved vehicle has been released back into fleet availability.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchCheckInCodeEmail(
    deps: OutboxDispatcherDeps,
    input: {
        customerId: string;
        reservationId?: string;
        reservationNumber: string;
        code: string;
        expiresAt: Date | string;
        agencyName?: string;
    },
): Promise<void> {
    await deps.ensureSchema();
    const normalizedNumber = input.reservationNumber.trim().toUpperCase();
    const details = input.reservationId
        ? await loadReservationDetails(deps.db, input.reservationId)
        : await loadReservationDetailsByNumber(deps.db, normalizedNumber);
    const reservationId =
        input.reservationId ?? details?.reservationId ?? normalizedNumber;
    const customerName = details?.customerName || 'Valued Client';
    const vehicleName = details?.vehicleName || 'your reserved vehicle';
    const pickupLocation =
        input.agencyName ||
        details?.pickupLocation ||
        'Assigned LUXUAR Agency';
    const expiresIso = new Date(input.expiresAt).toISOString();
    const codeFingerprint = createHash('sha256')
        .update(`${reservationId}:${input.code}`)
        .digest('hex')
        .slice(0, 16);

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'CHECK-IN DETAILS',
        heading: 'Your Check-In Code',
        customerName,
        introMessage: `Your one-time check-in code for reservation ${normalizedNumber} (${vehicleName}) is ready.`,
        detailsTitle: 'CHECK-IN DETAILS',
        vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            details?.vehiclePhoto,
            deps.configService,
        ),
        rows: [
            { label: 'Reference', value: normalizedNumber },
            { label: 'Check-In Code', value: input.code, isStatus: true },
            { label: 'Pick-Up Agency', value: pickupLocation },
            { label: 'Code Valid Until', value: expiresIso },
        ],
        postMessage:
            'Present this code along with your driving licence and identity document at the agency desk.',
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: input.customerId,
        recipientEmail: details?.customerEmail ?? null,
        eventKey: `reservation:${reservationId}:checkin_code:${codeFingerprint}`,
        templateType: 'check_in_code',
        subject: `Check-in code for reservation ${normalizedNumber} — LUXUAR`,
        message: [
            `Dear ${customerName},`,
            '',
            `Your one-time check-in code for reservation ${normalizedNumber} (${vehicleName}) is: ${input.code}`,
            `Pick-up agency: ${pickupLocation}`,
            `Code valid until: ${expiresIso}`,
            '',
            'Present this code along with your driving licence and identity document at the agency desk.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchCheckInCompletedEmail(
    deps: OutboxDispatcherDeps,
    rentalId: string,
): Promise<void> {
    await deps.ensureSchema();
    const rental = await loadRentalDetails(deps.db, rentalId);
    if (!rental) return;

    const notificationEventKey = `rental:${rental.rentalId}:checked_in:customer`;
    const notificationId = await ensureCustomerNotification(deps.db, {
        recipientId: rental.customerId,
        category: 'rentals',
        priority: 'success',
        title: 'Check-in completed — rental active',
        message: `Check-in completed for reservation ${rental.reservationNumber} (contract ${rental.contractNumber}). Enjoy your drive in the ${rental.vehicleName}.`,
        actionUrl: '/account/reservations',
        eventKey: notificationEventKey,
        entityType: 'rental',
        entityId: rental.rentalId,
    });

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'RENTAL ACTIVE',
        heading: 'Check-In Completed — Rental Active',
        customerName: rental.customerName,
        introMessage: `Your vehicle check-in and handover for reservation ${rental.reservationNumber} is complete.`,
        detailsTitle: 'HANDOVER DETAILS',
        vehicleName: rental.vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            rental.vehiclePhoto,
            deps.configService,
        ),
        rows: [
            { label: 'Rental Contract', value: rental.contractNumber },
            { label: 'Pick-Up Agency', value: rental.pickupAgencyName },
            { label: 'Handover Time', value: rental.startedAtIso },
            {
                label: 'Expected Return',
                value: `${rental.expectedReturnAtIso} at ${rental.returnAgencyName}`,
            },
            {
                label: 'Recorded Mileage',
                value: `${rental.pickupMileageKm ?? 'N/A'} km`,
            },
            {
                label: 'Fuel Level',
                value: `${rental.pickupFuelPct ?? 'N/A'}%`,
            },
        ],
        postMessage: 'Wishing you an exceptional journey with LUXUAR.',
        ctaButton: {
            label: 'VIEW RESERVATION DETAILS →',
            url: `${getFrontendBaseUrl(deps.configService)}/account/reservations`,
        },
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: rental.customerId,
        recipientEmail: rental.customerEmail,
        eventKey: `rental:${rental.rentalId}:checked_in`,
        templateType: 'check_in_completed',
        notificationId,
        subject: `Check-in completed — Contract ${rental.contractNumber} — LUXUAR`,
        message: [
            `Dear ${rental.customerName},`,
            '',
            `Your vehicle check-in and handover for reservation ${rental.reservationNumber} is complete.`,
            `Rental contract: ${rental.contractNumber}`,
            `Vehicle: ${rental.vehicleName}`,
            `Pick-up agency: ${rental.pickupAgencyName}`,
            `Handover time: ${rental.startedAtIso}`,
            `Expected return: ${rental.expectedReturnAtIso} at ${rental.returnAgencyName}`,
            `Recorded pick-up mileage: ${rental.pickupMileageKm ?? 'N/A'} km | Fuel level: ${rental.pickupFuelPct ?? 'N/A'}%`,
            '',
            'Wishing you an exceptional journey.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchVehicleReturnedEmail(
    deps: OutboxDispatcherDeps,
    rentalId: string,
    summary?: {
        returnReference?: string;
        automaticChargesEur?: string;
        estimatedDamageAmountEur?: string;
        lateDays?: number;
        excessKm?: number;
        fuelShortfallPct?: number;
    },
): Promise<void> {
    await deps.ensureSchema();
    const rental = await loadRentalDetails(deps.db, rentalId);
    if (!rental) return;

    const returnRef =
        summary?.returnReference ??
        rental.returnReference ??
        rental.contractNumber;
    const autoCharges = summary?.automaticChargesEur ?? '0.00';
    const damageEst = summary?.estimatedDamageAmountEur ?? '0.00';

    const notificationEventKey = `rental:${rental.rentalId}:returned:customer`;
    const notificationId = await ensureCustomerNotification(deps.db, {
        recipientId: rental.customerId,
        category: 'rentals',
        priority: 'info',
        title: 'Vehicle return registered',
        message: `Return ${returnRef} has been recorded for reservation ${rental.reservationNumber} (${rental.vehicleName}).`,
        actionUrl: '/account/reservations',
        eventKey: notificationEventKey,
        entityType: 'rental',
        entityId: rental.rentalId,
    });

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'RETURN CONFIRMATION',
        heading: 'Vehicle Return Registered',
        customerName: rental.customerName,
        introMessage: `We confirm the return of your ${rental.vehicleName} for reservation ${rental.reservationNumber}.`,
        detailsTitle: 'RETURN INSPECTION DETAILS',
        vehicleName: rental.vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            rental.vehiclePhoto,
            deps.configService,
        ),
        rows: [
            { label: 'Rental Contract', value: rental.contractNumber },
            { label: 'Return Reference', value: returnRef },
            { label: 'Return Agency', value: rental.returnAgencyName },
            {
                label: 'Returned At',
                value: rental.returnedAtIso ?? new Date().toISOString(),
            },
            {
                label: 'Return Mileage',
                value: `${rental.returnMileageKm ?? 'N/A'} km`,
            },
            {
                label: 'Return Fuel Level',
                value: `${rental.returnFuelPct ?? 'N/A'}%`,
            },
            {
                label: 'Automatic Return Fees',
                value: `EUR ${autoCharges}`,
            },
            {
                label: 'Damage Assessment',
                value: `EUR ${damageEst}`,
            },
        ],
        postMessage:
            'Thank you for choosing LUXUAR. We look forward to welcoming you on your next journey.',
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: rental.customerId,
        recipientEmail: rental.customerEmail,
        eventKey: `rental:${rental.rentalId}:returned`,
        templateType: 'vehicle_returned',
        notificationId,
        subject: `Vehicle return registered — ${returnRef} — LUXUAR`,
        message: [
            `Dear ${rental.customerName},`,
            '',
            `We confirm the return of your ${rental.vehicleName} for reservation ${rental.reservationNumber}.`,
            `Rental contract: ${rental.contractNumber}`,
            `Return reference: ${returnRef}`,
            `Return agency: ${rental.returnAgencyName}`,
            `Returned at: ${rental.returnedAtIso ?? new Date().toISOString()}`,
            `Recorded return mileage: ${rental.returnMileageKm ?? 'N/A'} km | Fuel level: ${rental.returnFuelPct ?? 'N/A'}%`,
            `Automatic return fees: EUR ${autoCharges}`,
            `Estimated new damage assessment: EUR ${damageEst}`,
            '',
            'Thank you for choosing LUXUAR.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchRentalClosedEmail(
    deps: OutboxDispatcherDeps,
    rentalId: string,
): Promise<void> {
    await deps.ensureSchema();
    const rental = await loadRentalDetails(deps.db, rentalId);
    if (!rental) return;

    const notificationEventKey = `rental:${rental.rentalId}:closed:customer`;
    const notificationId = await ensureCustomerNotification(deps.db, {
        recipientId: rental.customerId,
        category: 'rentals',
        priority: 'success',
        title: 'Rental contract closed',
        message: `Rental contract ${rental.contractNumber} for reservation ${rental.reservationNumber} is now closed.`,
        actionUrl: '/account/reservations',
        eventKey: notificationEventKey,
        entityType: 'rental',
        entityId: rental.rentalId,
    });

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'RENTAL CLOSED',
        heading: 'Rental Contract Closed',
        customerName: rental.customerName,
        introMessage: `Your rental contract ${rental.contractNumber} (reservation ${rental.reservationNumber}, ${rental.vehicleName}) has been finalized and closed.`,
        detailsTitle: 'RENTAL SUMMARY',
        vehicleName: rental.vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            rental.vehiclePhoto,
            deps.configService,
        ),
        rows: [
            { label: 'Rental Contract', value: rental.contractNumber },
            {
                label: 'Reservation Reference',
                value: rental.reservationNumber,
            },
            { label: 'Status', value: 'Closed', isStatus: true },
        ],
        postMessage:
            'All invoice balances and security deposit settlements have been completed. We look forward to welcoming you again.',
        ctaButton: {
            label: 'EXPLORE FLEET →',
            url: `${getFrontendBaseUrl(deps.configService)}/vehicles`,
        },
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: rental.customerId,
        recipientEmail: rental.customerEmail,
        eventKey: `rental:${rental.rentalId}:closed`,
        templateType: 'rental_closed',
        notificationId,
        subject: `Rental ${rental.contractNumber} closed — LUXUAR`,
        message: [
            `Dear ${rental.customerName},`,
            '',
            `Your rental contract ${rental.contractNumber} (reservation ${rental.reservationNumber}, ${rental.vehicleName}) has been finalized and closed.`,
            'All invoice balances and security deposit settlements have been completed.',
            '',
            'We look forward to welcoming you again.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchInvoiceIssuedEmail(
    deps: OutboxDispatcherDeps,
    rentalId: string,
    invoiceNumber: string,
    totalAmountEur: string,
): Promise<void> {
    await deps.ensureSchema();
    const rental = await loadRentalDetails(deps.db, rentalId);
    if (!rental) return;

    const rentalsUrl = `${getFrontendBaseUrl(deps.configService)}/account/rentals`;

    const notificationEventKey = `invoice:${invoiceNumber}:issued:customer`;
    const notificationId = await ensureCustomerNotification(deps.db, {
        recipientId: rental.customerId,
        category: 'payments',
        priority: 'info',
        title: `Final invoice ${invoiceNumber} issued`,
        message: `Your final invoice ${invoiceNumber} for rental ${rental.contractNumber} (${rental.vehicleName}) has been issued. Total: EUR ${totalAmountEur}.`,
        actionUrl: '/account/rentals',
        eventKey: notificationEventKey,
        entityType: 'rental',
        entityId: rental.rentalId,
    });

    const rows = [
        { label: 'Invoice Number', value: invoiceNumber },
        { label: 'Rental Contract', value: rental.contractNumber },
        { label: 'Reservation Reference', value: rental.reservationNumber },
        {
            label: 'Total Invoiced Amount',
            value: `EUR ${Number(totalAmountEur).toFixed(2)}`,
        },
        { label: 'Status', value: 'Issued', isStatus: true },
    ];

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'FINANCIAL STATEMENT',
        heading: 'Final Invoice Issued',
        customerName: rental.customerName,
        introMessage: `Your final invoice for rental contract ${rental.contractNumber} (${rental.vehicleName}) has been finalized and issued by LUXUAR Accounting.`,
        detailsTitle: 'INVOICE SUMMARY',
        vehicleName: rental.vehicleName,
        vehiclePhotoUrl: resolveVehicleImageUrl(
            rental.vehiclePhoto,
            deps.configService,
        ),
        rows,
        postMessage:
            'You can view and download your official PDF invoice directly from your LUXUAR account portal at any time.',
        ctaButton: {
            label: 'VIEW MY RENTALS & INVOICES →',
            url: rentalsUrl,
        },
        signoff: 'Kind regards, The LUXUAR Finance Team',
    });

    const plainText = renderLuxuarEmailText({
        kicker: 'FINANCIAL STATEMENT',
        heading: 'Final Invoice Issued',
        customerName: rental.customerName,
        introMessage: `Your final invoice for rental contract ${rental.contractNumber} (${rental.vehicleName}) has been finalized and issued by LUXUAR Accounting.`,
        detailsTitle: 'INVOICE SUMMARY',
        vehicleName: rental.vehicleName,
        rows: [
            { label: 'Invoice Number', value: invoiceNumber },
            { label: 'Rental Contract', value: rental.contractNumber },
            { label: 'Reservation Reference', value: rental.reservationNumber },
            {
                label: 'Total Invoiced Amount',
                value: `EUR ${Number(totalAmountEur).toFixed(2)}`,
            },
            { label: 'Status', value: 'Issued' },
        ],
        postMessage:
            'You can view and download your official PDF invoice directly from your LUXUAR account portal at any time.',
        ctaButton: {
            label: 'VIEW MY RENTALS & INVOICES',
            url: rentalsUrl,
        },
        signoff: 'Kind regards, The LUXUAR Finance Team',
    });

    await deps.enqueueEmail({
        customerId: rental.customerId,
        recipientEmail: rental.customerEmail,
        eventKey: `invoice:${invoiceNumber}:issued`,
        templateType: 'invoice_issued',
        notificationId,
        subject: `Final Invoice ${invoiceNumber} — LUXUAR Rental Contract ${rental.contractNumber}`,
        message: plainText,
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

/** The 6 digits of this email. Undefined when the secret is not configured. */
function verificationCode(deps: OutboxDispatcherDeps, token: string): string | undefined {
    const secret = deps.configService?.get<string>('JWT_SECRET') ?? process.env.JWT_SECRET;
    const code = secret && emailCode(hashAuthToken(token), secret);
    return code ? `${code.slice(0, 3)} ${code.slice(3)}` : undefined;
}

export async function dispatchEmailVerificationEmail(
    deps: OutboxDispatcherDeps,
    input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    },
): Promise<void> {
    await deps.ensureSchema();
    const customerName = input.customerName?.trim() || 'Valued Client';
    const frontendBaseUrl =
        process.env.FRONTEND_URL ||
        process.env.APP_URL ||
        'http://localhost:3000';
    const queryParams = new URLSearchParams({
        token: input.token,
        ...(input.recipientEmail ? { email: input.recipientEmail } : {}),
    });
    const verifyUrl = `${frontendBaseUrl}/verify-email?${queryParams.toString()}`;
    const code = verificationCode(deps, input.token);

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'SECURITY & VERIFICATION',
        heading: 'Verify Your Email Address',
        customerName,
        introMessage:
            'Thank you for registering with LUXUAR. Type the code below in the page you have open, or click the button to verify your email address and add your driving licence.',
        detailsTitle: 'SECURITY DETAILS',
        rows: [
            ...(code ? [{ label: 'Your code', value: code, isStatus: true }] : []),
            {
                label: 'Registered Email',
                value: input.recipientEmail || 'Registered Client',
            },
            {
                label: 'Security Link',
                value: 'Single-use secure verification',
                isStatus: true,
            },
            { label: 'Validity Period', value: '5 minutes from issuance' },
        ],
        postMessage:
            'If you did not request this account registration, please disregard this email. Your email address will not be activated without verification.',
        ctaButton: {
            label: 'VERIFY AND ADD MY LICENCE',
            url: verifyUrl,
        },
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: input.customerId,
        recipientEmail: input.recipientEmail ?? null,
        eventKey: `auth:email_verification:${input.tokenId}`,
        templateType: 'email_verification',
        subject: 'Verify your email address — LUXUAR',
        message: [
            `Dear ${customerName},`,
            '',
            'Thank you for registering with LUXUAR.',
            'Please verify your email address with the secure link below, then enter your driving licence on the same page:',
            '',
            verifyUrl,
            '',
            ...(code ? [`Or type this code in the page you have open: ${code}`, ''] : []),
            'Or manually verify using your one-time verification token:',
            `Verification token: ${input.token}`,
            '',
            'This single-use link is valid for 5 minutes.',
            'If you did not create a LUXUAR account, you can safely ignore this message.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}

export async function dispatchPasswordResetEmail(
    deps: OutboxDispatcherDeps,
    input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    },
): Promise<void> {
    await deps.ensureSchema();
    const expiresIso = new Date(input.expiresAt).toISOString();
    const customerName = input.customerName?.trim() || 'Valued Client';
    const frontendBaseUrl =
        process.env.FRONTEND_URL ||
        process.env.APP_URL ||
        'http://localhost:3000';
    const queryParams = new URLSearchParams({
        token: input.token,
        ...(input.recipientEmail ? { email: input.recipientEmail } : {}),
    });
    const resetUrl = `${frontendBaseUrl}/reset-password?${queryParams.toString()}`;

    const htmlMessage = renderLuxuarEmailHtml({
        kicker: 'ACCOUNT SECURITY',
        heading: 'Password Reset Request',
        customerName,
        introMessage:
            'We received a request to reset the password for your LUXUAR account.',
        detailsTitle: 'RESET CREDENTIALS',
        rows: [
            { label: 'One-Time Token', value: input.token, isStatus: true },
            { label: 'Valid Until', value: expiresIso },
        ],
        postMessage:
            'If you did not request a password reset, no action is needed and your password will remain unchanged.',
        ctaButton: {
            label: 'RESET YOUR PASSWORD →',
            url: resetUrl,
        },
        signoff: 'Kind regards, The LUXUAR Team',
    });

    await deps.enqueueEmail({
        customerId: input.customerId,
        recipientEmail: input.recipientEmail ?? null,
        eventKey: `auth:password_reset:${input.tokenId}`,
        templateType: 'password_reset',
        subject: 'Password reset request — LUXUAR',
        message: [
            `Dear ${customerName},`,
            '',
            'We received a request to reset the password for your LUXUAR account.',
            'To reset your password, please click the link below:',
            resetUrl,
            '',
            'Or manually enter your one-time reset token on the reset page:',
            `One-time reset token: ${input.token}`,
            `Valid until: ${expiresIso}`,
            '',
            'If you did not request a password reset, no action is needed and your password will remain unchanged.',
            '',
            'LUXUAR Concierge',
        ].join('\n'),
        htmlMessage,
    });

    await deps.processOutboxBatch();
}
