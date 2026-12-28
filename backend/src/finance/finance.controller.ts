import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Req,
    Res,
    StreamableFile,
    UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { RequireMfa } from '../auth/decorators/require-mfa.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MfaGuard } from '../auth/guards/mfa.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { UserRole } from '../users/entities/user.entity.js';
import { AddChargeDto } from './dto/add-charge.dto.js';
import {
    DepositHoldDto,
    DepositReceiptDto,
    DepositSettleDto,
    HeldDepositSettleDto,
} from './dto/deposit.dto.js';
import { ManualPaymentDto } from './dto/manual-payment.dto.js';
import { ReservationPaymentDto } from './dto/reservation-payment.dto.js';
import { FinanceService } from './finance.service.js';
import { StripePaymentService } from './stripe-payment.service.js';

interface AuthorizedRequest {
    user: { id: string };
}

type RentalDocument = 'contract' | 'invoice';

@Controller('finance/admin')
@UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
@Roles(UserRole.ADMIN)
export class FinanceAdminController {
    constructor(
        private readonly service: FinanceService,
        private readonly stripePayments: StripePaymentService,
    ) {}

    @Get('overview')
    overview() {
        return this.service.getFinanceOverview();
    }

    @Get('reservations/:reservationId')
    reservationSummary(
        @Param('reservationId', new ParseUUIDPipe({ version: '4' })) id: string,
    ) {
        return this.service.reservationSummary(id);
    }

    @Post('reservations/:reservationId/payments')
    @RequireMfa()
    reservationPayment(
        @Param('reservationId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: ReservationPaymentDto,
    ) {
        return this.service.recordReservationPayment(req.user.id, id, body);
    }

    @Post('reservations/:reservationId/deposit/receipt')
    @RequireMfa()
    reservationDepositReceipt(
        @Param('reservationId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: DepositReceiptDto,
    ) {
        return this.service.recordDepositReceipt(req.user.id, id, body);
    }

    @Post('reservations/:reservationId/deposit/settle')
    @RequireMfa()
    settleHeldDeposit(
        @Param('reservationId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: HeldDepositSettleDto,
    ) {
        return this.stripePayments.settleHeldDeposit(id, req.user.id, body);
    }

    @Get('payments/:paymentId/receipt')
    paymentReceipt(
        @Param('paymentId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdfReceipt(id, res);
    }

    @Get(':rentalId')
    summary(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
    ) {
        return this.service.summary(id);
    }

    @Post(':rentalId/payments')
    @RequireMfa()
    payment(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: ManualPaymentDto,
    ) {
        return this.service.recordPayment(req.user.id, id, body);
    }

    @Post(':rentalId/deposit/hold')
    @RequireMfa()
    hold(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: DepositHoldDto,
    ) {
        return this.service.holdDeposit(req.user.id, id, body);
    }

    @Post(':rentalId/deposit/settle')
    @RequireMfa()
    settle(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: DepositSettleDto,
    ) {
        return this.service.settleDeposit(req.user.id, id, body);
    }

    @Post(':rentalId/charges')
    @RequireMfa()
    addCharge(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Body() body: AddChargeDto,
    ) {
        return this.service.addCharge(req.user.id, id, body);
    }

    @Post(':rentalId/invoice')
    @RequireMfa()
    issue(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
    ) {
        return this.service.issueInvoice(req.user.id, id);
    }

    @Get(':rentalId/documents/contract')
    adminContract(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdf(id, 'contract', res);
    }

    @Get(':rentalId/documents/invoice')
    adminInvoice(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdf(id, 'invoice', res);
    }

    private async pdf(
        id: string,
        type: RentalDocument,
        res: Response,
    ) {
        const buffer = await this.service.document(id, type);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="luxury-${type}-${id}.pdf"`,
        );
        return new StreamableFile(buffer);
    }

    private async pdfReceipt(id: string, res: Response) {
        const buffer = await this.service.paymentReceipt(id);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="luxury-payment-receipt-${id}.pdf"`,
        );
        return new StreamableFile(buffer);
    }
}

@Controller('finance/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
export class FinanceCustomerController {
    constructor(private readonly service: FinanceService) {}

    @Get('reservations')
    reservations(@Req() req: AuthorizedRequest) {
        return this.service.customerReservationSummaries(req.user.id);
    }

    @Get('reservations/by-number/:reservationNumber')
    reservationByNumber(
        @Param('reservationNumber') reservationNumber: string,
        @Req() req: AuthorizedRequest,
    ) {
        return this.service.customerReservationSummaryByNumber(
            reservationNumber,
            req.user.id,
        );
    }

    @Get('payments/:paymentId/receipt')
    paymentReceipt(
        @Param('paymentId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdfReceipt(id, req.user.id, res);
    }

    @Get(':rentalId')
    summary(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
    ) {
        return this.service.summary(id, req.user.id);
    }

    @Get(':rentalId/documents/contract')
    contract(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdf(id, 'contract', req.user.id, res);
    }

    @Get(':rentalId/documents/invoice')
    invoice(
        @Param('rentalId', new ParseUUIDPipe({ version: '4' })) id: string,
        @Req() req: AuthorizedRequest,
        @Res({ passthrough: true }) res: Response,
    ) {
        return this.pdf(id, 'invoice', req.user.id, res);
    }

    private async pdf(
        id: string,
        type: RentalDocument,
        customerId: string,
        res: Response,
    ) {
        const buffer = await this.service.document(id, type, customerId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="luxury-${type}-${id}.pdf"`,
        );
        return new StreamableFile(buffer);
    }

    private async pdfReceipt(
        id: string,
        customerId: string,
        res: Response,
    ) {
        const buffer = await this.service.paymentReceipt(id, customerId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="luxury-payment-receipt-${id}.pdf"`,
        );
        return new StreamableFile(buffer);
    }
}
