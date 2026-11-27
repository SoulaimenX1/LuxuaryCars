export interface EmailInlineAttachment {
    cid: string;
    filename: string;
    contentType: string;
    contentBase64: string;
}

export type TransactionalEmailTemplate =
    | 'booking_created'
    | 'booking_approved_awaiting_payment'
    | 'booking_confirmed'
    | 'booking_cancelled'
    | 'booking_cancelled_unpaid'
    | 'booking_rejected'
    | 'booking_no_show'
    | 'vehicle_handover'
    | 'check_in_code'
    | 'check_in_completed'
    | 'vehicle_returned'
    | 'rental_closed'
    | 'deposit_refunded'
    | 'email_verification'
    | 'password_reset'
    | 'invoice_issued';

export interface EmailMessagePayload {
    outboxId: string;
    to: string;
    from: string;
    subject: string;
    text: string;
    html?: string | null;
    inlineAttachments?: EmailInlineAttachment[];
    eventKey: string | null;
    templateType: string | null;
}

export interface EmailTransport {
    sendMail(payload: EmailMessagePayload): Promise<{ messageId?: string }>;
}

export interface EnqueueEmailInput {
    customerId: string;
    eventKey: string;
    templateType: TransactionalEmailTemplate;
    subject: string;
    message: string;
    htmlMessage?: string | null;
    recipientEmail?: string | null;
    notificationId?: string | null;
    maxAttempts?: number;
}

export interface OutboxProcessResult {
    claimed: number;
    sent: number;
    retried: number;
    failed: number;
}

export interface SmtpConfigSnapshot {
    configured: boolean;
    host: string | null;
    port: number;
    secure: boolean;
    authEnabled: boolean;
    user: string | null;
    from: string;
    timeoutMs: number;
    maxAttempts: number;
    baseDelayMs: number;
    scanIntervalMs: number;
}

export interface OutboxRow {
    id: string;
    customer_id: string;
    recipient_email: string | null;
    user_email: string | null;
    subject: string;
    message: string;
    html_message?: string | null;
    event_key: string | null;
    template_type: string | null;
    notification_id: string | null;
    attempt_count: number;
    max_attempts: number;
}

export interface ReservationDetailsContext {
    reservationId: string;
    customerId: string;
    customerEmail: string | null;
    customerName: string;
    reservationNumber: string;
    vehicleName: string;
    pickupAt: Date | string | null;
    returnAt: Date | string | null;
    totalAmount: string | number | null;
    depositAmount: string | number | null;
    depositRefundedAmount: string | number | null;
    depositRetainedAmount: string | number | null;
    depositRetentionReason: string | null;
    depositRefundStatus: string | null;
    decisionReason: string | null;
    pickupLocation: string | null;
    returnLocation: string | null;
    vehiclePhoto?: string | null;
}

export interface ReservationSummaryDetailsContext {
    reservationId: string;
    customerId: string;
    customerEmail: string | null;
    customerName: string;
    reservationNumber: string;
    vehicleName: string;
    pickupAt: Date | string | null;
    returnAt: Date | string | null;
    totalAmount: string | number | null;
    decisionReason: string | null;
    pickupLocation: string | null;
    returnLocation: string | null;
    vehiclePhoto?: string | null;
}

export interface RentalDetailsContext {
    rentalId: string;
    contractNumber: string;
    reservationId: string;
    reservationNumber: string;
    customerId: string;
    customerEmail: string | null;
    customerName: string;
    vehicleName: string;
    pickupAgencyName: string;
    returnAgencyName: string;
    startedAtIso: string;
    expectedReturnAtIso: string;
    returnedAtIso: string | null;
    pickupMileageKm: number | null;
    pickupFuelPct: number | null;
    returnMileageKm: number | null;
    returnFuelPct: number | null;
    returnReference: string | null;
    vehiclePhoto?: string | null;
}

export interface CustomerNotificationInput {
    recipientId: string;
    category: 'reservations' | 'rentals' | 'payments' | 'security' | 'fleet' | 'general';
    priority: 'info' | 'success' | 'warning';
    title: string;
    message: string;
    actionUrl: string;
    eventKey: string;
    entityType: string;
    entityId: string;
}
