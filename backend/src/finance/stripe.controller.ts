import {
    BadRequestException,
    Body,
    Controller,
    ForbiddenException,
    Headers,
    HttpCode,
    HttpStatus,
    Optional,
    Param,
    Post,
    Req,
    UseGuards,
    type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MfaGuard } from '../auth/guards/mfa.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RequireMfa } from '../auth/decorators/require-mfa.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../users/entities/user.entity.js';
import { HandoverDto, ReturnRefundDto } from './dto/stripe-admin.dto.js';
import { testPaymentsEnabled } from './test-payments.js';
import { StripePaymentService } from './stripe-payment.service.js';
import { Reservation, ReservationStatus } from '../reservations/entities/reservation.entity.js';
import { ReservationAutoArchiveService } from '../reservations/reservation-auto-archive.service.js';

interface AuthorizedRequest {
    user: { id: string; role?: string };
}

@Controller('finance/stripe')
export class StripeController {
    constructor(
        private readonly stripeService: StripePaymentService,
        private readonly dataSource: DataSource,
        @Optional() private readonly autoArchive?: ReservationAutoArchiveService,
    ) {}

    /**
     * Customer endpoint: Initiate or retrieve Stripe Checkout Session
     */
    @Post('checkout-session/:reservationNumber')
    @UseGuards(JwtAuthGuard)
    async createSession(
        @Param('reservationNumber') reservationNumber: string,
        @Req() req: AuthorizedRequest,
    ) {
        const num = reservationNumber.trim().toUpperCase();
        const rows = await this.dataSource.query(
            `SELECT r.*, u.email as "customerEmail",
                    CONCAT(b.name, ' ', m.name) as "vehicleName"
             FROM reservations r
             JOIN users u ON u.id = r.customer_id
             JOIN vehicles v ON v.id = r.vehicle_id
             JOIN vehicle_models m ON m.id = v.model_id
             JOIN brands b ON b.id = m.brand_id
             WHERE r.reservation_number = $1`,
            [num],
        );

        if (!rows[0]) {
            throw new BadRequestException('Reservation not found');
        }

        const res = rows[0];

        // Customer permission check: only customer or admin
        if (req.user.role !== UserRole.ADMIN && res.customer_id !== req.user.id) {
            throw new BadRequestException('Access denied to this reservation payment');
        }

        if (res.status !== ReservationStatus.AWAITING_PAYMENT) {
            if (res.status === ReservationStatus.CONFIRMED) {
                return {
                    status: 'already_paid',
                    message: 'Reservation is already confirmed and paid.',
                    reservationNumber: num,
                };
            }
            throw new BadRequestException(
                `Payment cannot be initiated. Reservation status is "${res.status}". Expected awaiting_payment.`,
            );
        }

        // Check if deadline passed
        if (res.payment_deadline_at && new Date(res.payment_deadline_at) < new Date()) {
            await this.dataSource.query(
                `UPDATE reservations SET status = 'cancelled_unpaid', updated_at = now() WHERE id = $1::uuid`,
                [res.id],
            );
            await this.autoArchive?.tryAutoArchiveReservation(res.id, {
                source: 'checkout_deadline_expired',
                reason: 'Payment deadline expired when attempting checkout session creation.',
                respectManualRestore: false,
            });
            throw new BadRequestException('Payment deadline has expired. This reservation is cancelled.');
        }

        const reservationEntity = await this.dataSource.getRepository(Reservation).findOneOrFail({ where: { id: res.id } });

        const session = await this.stripeService.createCheckoutSession(
            reservationEntity,
            res.customerEmail,
            res.vehicleName,
        );

        return {
            success: true,
            sessionId: session.sessionId,
            paymentUrl: session.paymentUrl,
            deadline: session.paymentDeadlineAt,
            rentalAmount: session.rentalAmount,
            depositAmount: session.depositAmount,
            totalToPay: session.totalToPay,
        };
    }

    /**
     * Webhook endpoint: Stripe verified webhooks
     */
    @Post('webhook')
    @HttpCode(HttpStatus.OK)
    async handleWebhook(
        @Req() req: RawBodyRequest<Request>,
        @Headers('stripe-signature') signature?: string,
    ) {
        return this.stripeService.handleWebhookEvent(req.rawBody, signature);
    }

    /**
     * Verified test/simulator endpoint for local test mode
     */
    @Post('simulate-payment/:reservationNumber')
    @UseGuards(JwtAuthGuard)
    async simulatePayment(
        @Param('reservationNumber') reservationNumber: string,
        @Req() req: AuthorizedRequest,
    ) {
        // Strict environment gating: Simulator is strictly disabled in production or live mode
        if (!testPaymentsEnabled()) {
            throw new ForbiddenException(
                'Payment simulator is strictly disabled in production environments. Payments must be verified through official Stripe Checkout webhooks.',
            );
        }

        const num = reservationNumber.trim().toUpperCase();
        const rows = await this.dataSource.query(
            `SELECT id, customer_id, status FROM reservations WHERE reservation_number = $1`,
            [num],
        );
        if (!rows[0]) throw new BadRequestException('Reservation not found');

        // Customer permission check
        if (req.user.role !== UserRole.ADMIN && rows[0].customer_id !== req.user.id) {
            throw new BadRequestException('Access denied');
        }

        const confirmed = await this.stripeService.confirmPaidReservation(
            rows[0].id,
            num,
            {
                id: `cs_sim_${Date.now()}`,
                payment_intent: `pi_test_${num}_${Date.now()}`,
            },
        );

        return {
            success: true,
            status: confirmed.status,
            paidAt: confirmed.paidAt,
            reservationNumber: confirmed.reservationNumber,
            message: 'Stripe test payment verified and processed successfully.',
        };
    }

    /**
     * Admin endpoint: Confirm handover / Start rental -> ACTIVE_RENTAL
     * Simplified: 1-click confirmation, no mileage/fuel forms required.
     */
    @Post('admin/handover/:reservationNumber')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async performHandover(
        @Param('reservationNumber') reservationNumber: string,
        @Body() body: HandoverDto = {},
        @Req() req: AuthorizedRequest,
    ) {
        const updated = await this.stripeService.performHandover(
            reservationNumber,
            req.user.id,
            body,
        );

        return {
            success: true,
            status: updated.status,
            handoverAt: updated.handoverAt,
            reservationNumber: updated.reservationNumber,
            message: 'Vehicle handover registered. Rental is now active.',
        };
    }

    /**
     * Admin endpoint: Vehicle return and deposit settlement/refund -> COMPLETED
     * Simplified: Full, partial (with damage deduction + mandatory reason), or zero refund.
     */
    @Post('admin/return-refund/:reservationNumber')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async returnAndRefund(
        @Param('reservationNumber') reservationNumber: string,
        @Body() body: ReturnRefundDto,
        @Req() req: AuthorizedRequest,
    ) {
        const result = await this.stripeService.processReturnAndRefund(
            reservationNumber,
            req.user.id,
            body,
        );

        return {
            success: true,
            status: result.reservation.status,
            refundId: result.refundId,
            refundAmount: result.refundAmount,
            retainedAmount: result.retainedAmount,
            refundStatus: result.refundStatus,
            reservationNumber: result.reservation.reservationNumber,
            message: 'Vehicle return confirmed and security deposit settled.',
        };
    }

    /**
     * Admin endpoint: Automatically start rentals at start time for valid confirmed bookings
     */
    @Post('admin/auto-activate')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async autoActivate() {
        return this.stripeService.autoActivateConfirmedRentals();
    }

    /**
     * Admin endpoint: Trigger expiration check of pending 24h payments and auto-activation of start-time bookings
     */
    @Post('admin/check-expired')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async checkExpired() {
        const expired = await this.stripeService.expireOverdueAwaitingPayments();
        const activated = await this.stripeService.autoActivateConfirmedRentals();
        return {
            expiredCount: expired.expiredCount,
            activatedCount: activated.activatedCount,
        };
    }
}
