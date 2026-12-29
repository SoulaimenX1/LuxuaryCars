import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { Reservation } from '../reservations/entities/reservation.entity.js';
import {
    dispatchCheckInCodeEmail,
    dispatchCheckInCompletedEmail,
    dispatchEmailVerificationEmail,
    dispatchInvoiceIssuedEmail,
    dispatchNoShowEmail,
    dispatchPasswordResetEmail,
    dispatchRentalClosedEmail,
    dispatchReservationEventEmail,
    dispatchVehicleReturnedEmail,
    type OutboxDispatcherDeps,
    type ReservationEmailEvent,
} from './email-outbox.events.js';
import {
    queryOutboxItems,
    queryOutboxMetrics,
    recordDeliveryLog,
} from './email-outbox.queries.js';
import {
    buildSmtpConfigSnapshot,
    decryptOutboxPayload,
    encryptOutboxPayload,
    extractEnvelopeAddress,
    isEncryptedOutboxContent,
    OUTBOX_DEFAULT_AAD,
    REDACTED_OUTBOX_MESSAGE,
    readOutboxEnvNumber,
    sanitizeHeaderValue,
    sanitizeOutboxError,
    shouldProtectOutboxContent,
} from './email-outbox.security.js';
import { createSmtpTransport } from './email-outbox.smtp.js';
import type {
    EmailTransport,
    EnqueueEmailInput,
    OutboxProcessResult,
    OutboxRow,
    SmtpConfigSnapshot,
} from './email-outbox.types.js';
import { renderLuxuarEmailHtml } from './luxuar-email-template.js';

export type {
    EmailInlineAttachment,
    EmailMessagePayload,
    EmailTransport,
    EnqueueEmailInput,
    OutboxProcessResult,
    SmtpConfigSnapshot,
    TransactionalEmailTemplate,
} from './email-outbox.types.js';

export {
    containsSensitiveTokenContent,
    dotStuffBody,
    extractEnvelopeAddress,
    isEncryptedOutboxContent,
    isSensitiveOutboxTemplate,
    isTestRecipient,
    OUTBOX_CIPHERTEXT_PREFIX,
    REDACTED_OUTBOX_MESSAGE,
    sanitizeHeaderValue,
    SENSITIVE_OUTBOX_TEMPLATES,
} from './email-outbox.security.js';

@Injectable()
export class EmailOutboxService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(EmailOutboxService.name);
    private timer: ReturnType<typeof setInterval> | undefined;
    private running = false;
    /** An email was queued during a batch: send it right after, not at the next scan. */
    private runAgain = false;
    private schemaEnsured = false;
    private customTransport: EmailTransport | null = null;

    constructor(
        private readonly db: DataSource,
        @Optional()
        private readonly configService?: ConfigService,
    ) {}

    onModuleInit(): void {
        const nodeEnv =
            this.configService?.get<string>('NODE_ENV') ??
            process.env.NODE_ENV ??
            'development';
        if (nodeEnv === 'test') {
            return;
        }
        const intervalMs = this.getScanIntervalMs();
        this.startScheduler(intervalMs);
        void this.processOutboxBatch().catch((error) => {
            this.logger.warn(
                `Initial transactional email outbox scan failed: ${this.sanitizeError(error)}`,
            );
        });
    }

    onModuleDestroy(): void {
        this.stopScheduler();
    }

    startScheduler(intervalMs = this.getScanIntervalMs()): void {
        this.stopScheduler();
        const safeInterval =
            Number.isFinite(intervalMs) && intervalMs >= 1_000
                ? Math.floor(intervalMs)
                : 30_000;
        this.timer = setInterval(() => {
            void this.processOutboxBatch().catch((error) => {
                this.logger.error(
                    `Scheduled email outbox scan failed: ${this.sanitizeError(error)}`,
                );
            });
        }, safeInterval);
        this.timer.unref?.();
    }

    stopScheduler(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }

    setTransport(transport: EmailTransport | null): void {
        this.customTransport = transport;
    }

    getSmtpConfigSnapshot(recipientEmail?: string): SmtpConfigSnapshot {
        return buildSmtpConfigSnapshot(this.configService, recipientEmail);
    }

    computeRetryDelayMs(attemptNumber: number): number {
        const base = this.getBaseDelayMs();
        const exponent = Math.max(0, Math.min(attemptNumber - 1, 10));
        return base * Math.pow(2, exponent);
    }

    sanitizeError(error: unknown): string {
        return sanitizeOutboxError(error, this.configService);
    }

    shouldProtectContent(
        templateType?: string | null,
        message?: string | null,
        htmlMessage?: string | null,
    ): boolean {
        return shouldProtectOutboxContent(templateType, message, htmlMessage);
    }

    encryptOutboxContent(
        plaintext: string,
        aadContext: string = OUTBOX_DEFAULT_AAD,
    ): string {
        return encryptOutboxPayload(plaintext, this.configService, aadContext);
    }

    decryptOutboxContent(
        stored: string,
        aadContext: string = OUTBOX_DEFAULT_AAD,
    ): string {
        return decryptOutboxPayload(stored, this.configService, aadContext);
    }

    async ensureSchema(): Promise<void> {
        if (this.schemaEnsured) return;
        try {
            const existing = (await this.db.query(`
                SELECT
                    to_regclass('public.customer_email_outbox') IS NOT NULL
                    AND (
                        SELECT COUNT(*)::int
                        FROM information_schema.columns
                        WHERE table_schema = 'public'
                          AND table_name = 'customer_email_outbox'
                          AND column_name IN ('event_key', 'html_message', 'notification_id', 'attempt_count')
                    ) = 4 AS ready
            `)) as Array<{ ready?: boolean }>;
            if (existing?.[0]?.ready) {
                this.schemaEnsured = true;
                return;
            }

            await this.db.query(`
                ALTER TABLE customer_email_outbox
                  ADD COLUMN IF NOT EXISTS event_key varchar(180),
                  ADD COLUMN IF NOT EXISTS template_type varchar(40),
                  ADD COLUMN IF NOT EXISTS recipient_email varchar(255),
                  ADD COLUMN IF NOT EXISTS html_message text,
                  ADD COLUMN IF NOT EXISTS notification_id uuid REFERENCES user_notifications(id) ON DELETE SET NULL,
                  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0,
                  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 3,
                  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now(),
                  ADD COLUMN IF NOT EXISTS last_error text,
                  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
                  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()
            `);
            await this.db.query(`
                CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_email_outbox_event_key
                  ON customer_email_outbox (customer_id, event_key)
                  WHERE event_key IS NOT NULL
            `);
            await this.db.query(`
                CREATE INDEX IF NOT EXISTS idx_customer_email_outbox_dispatch
                  ON customer_email_outbox (status, next_attempt_at, created_at)
                  WHERE status = 'pending'
            `);
            this.schemaEnsured = true;
        } catch {
            this.schemaEnsured = true;
        }
    }

    /**
     * Enqueues a transactional email idempotently.
     * Uses `(customer_id, event_key)` unique partial index so duplicate triggers
     * for the same domain event never produce duplicate emails.
     */
    async enqueueEmail(
        input: EnqueueEmailInput,
    ): Promise<{ id: string | null; deduplicated: boolean }> {
        await this.ensureSchema();

        const maxAttempts = input.maxAttempts ?? this.getMaxAttempts();
        const subject = sanitizeHeaderValue(input.subject).slice(0, 200);
        const eventKey = input.eventKey.trim().slice(0, 180);
        const protectAtRest = this.shouldProtectContent(
            input.templateType,
            input.message,
            input.htmlMessage,
        );
        const storedMessage = protectAtRest
            ? this.encryptOutboxContent(input.message)
            : input.message;
        const storedHtmlMessage =
            input.htmlMessage != null && input.htmlMessage.length > 0
                ? protectAtRest
                    ? this.encryptOutboxContent(input.htmlMessage)
                    : input.htmlMessage
                : (input.htmlMessage ?? null);

        if (input.templateType === 'booking_created') {
            const upgraded = await this.db.query(
                `UPDATE customer_email_outbox
                 SET subject = $2,
                     message = $8,
                     event_key = $3,
                     template_type = $4,
                     notification_id = COALESCE(notification_id, $5::uuid),
                     max_attempts = $6,
                     html_message = COALESCE($7::text, html_message),
                     updated_at = now()
                 WHERE id = (
                     SELECT id FROM customer_email_outbox
                     WHERE customer_id = $1::uuid
                       AND (subject = $2 OR subject = 'Reservation request received')
                       AND event_key IS NULL
                     ORDER BY created_at DESC
                     LIMIT 1
                 )
                 AND NOT EXISTS (
                     SELECT 1 FROM customer_email_outbox
                     WHERE customer_id = $1::uuid AND event_key = $3
                 )
                 RETURNING id`,
                [
                    input.customerId,
                    subject,
                    eventKey,
                    input.templateType,
                    input.notificationId ?? null,
                    maxAttempts,
                    storedHtmlMessage,
                    storedMessage,
                ],
            );
            const upgradedRows: { id: string }[] = Array.isArray(upgraded?.[0])
                ? upgraded[0]
                : upgraded ?? [];
            if (upgradedRows[0]?.id) {
                if (input.notificationId) {
                    await recordDeliveryLog(
                        this.db,
                        input.notificationId,
                        'queued',
                        null,
                    );
                }
                return { id: upgradedRows[0].id, deduplicated: false };
            }
        }

        const inserted: { id: string; notification_id: string | null }[] =
            await this.db.query(
                `INSERT INTO customer_email_outbox
                    (customer_id, recipient_email, subject, message, status,
                     event_key, template_type, notification_id, attempt_count,
                     max_attempts, next_attempt_at, updated_at, html_message)
                 SELECT u.id,
                        COALESCE($2::varchar, u.email),
                        $3::varchar,
                        $4::text,
                        'pending',
                        $5::varchar,
                        $6::varchar,
                        $7::uuid,
                        0,
                        $8::int,
                        now(),
                        now(),
                        $9::text
                 FROM users u
                 WHERE u.id = $1::uuid
                   AND u.status = 'active'
                 ON CONFLICT (customer_id, event_key)
                 WHERE event_key IS NOT NULL
                 DO NOTHING
                 RETURNING id, notification_id`,
                [
                    input.customerId,
                    input.recipientEmail ?? null,
                    subject,
                    storedMessage,
                    eventKey,
                    input.templateType,
                    input.notificationId ?? null,
                    maxAttempts,
                    storedHtmlMessage,
                ],
            );

        if (!inserted?.[0]?.id) {
            return { id: null, deduplicated: true };
        }

        if (inserted[0].notification_id) {
            await recordDeliveryLog(
                this.db,
                inserted[0].notification_id,
                'queued',
                null,
            );
        }

        return { id: inserted[0].id, deduplicated: false };
    }

    /**
     * Claims due pending emails using `FOR UPDATE SKIP LOCKED` and dispatches them.
     * Failed deliveries are retried with exponential backoff up to `max_attempts`.
     */
    async processOutboxBatch(limit = 25): Promise<OutboxProcessResult> {
        if (this.running) {
            this.runAgain = true;
            return { claimed: 0, sent: 0, retried: 0, failed: 0 };
        }
        this.running = true;
        try {
            await this.ensureSchema();
            const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);

            const claimed: OutboxRow[] = await this.db.transaction(
                async (manager) => {
                    const dueRows: OutboxRow[] = await manager.query(
                        `SELECT o.id,
                                o.customer_id,
                                o.recipient_email,
                                u.email AS user_email,
                                o.subject,
                                o.message,
                                o.html_message,
                                o.event_key,
                                o.template_type,
                                o.notification_id,
                                COALESCE(o.attempt_count, 0) AS attempt_count,
                                COALESCE(o.max_attempts, $1::int) AS max_attempts
                         FROM customer_email_outbox o
                         JOIN users u ON u.id = o.customer_id
                         WHERE o.status = 'pending'
                           AND COALESCE(o.next_attempt_at, o.created_at, now()) <= now()
                           AND COALESCE(o.attempt_count, 0) < COALESCE(o.max_attempts, $1::int)
                           AND (o.locked_at IS NULL OR o.locked_at < now() - interval '5 minutes')
                         ORDER BY COALESCE(o.next_attempt_at, o.created_at) ASC, o.created_at ASC
                         LIMIT $2
                         FOR UPDATE OF o SKIP LOCKED`,
                        [this.getMaxAttempts(), safeLimit],
                    );

                    if (dueRows.length > 0) {
                        const ids = dueRows.map((row) => row.id);
                        await manager.query(
                            `UPDATE customer_email_outbox
                             SET locked_at = now(), updated_at = now()
                             WHERE id = ANY($1::uuid[])`,
                            [ids],
                        );
                    }
                    return dueRows;
                },
            );

            let sent = 0;
            let retried = 0;
            let failed = 0;

            for (const row of claimed) {
                const nextAttemptCount = Number(row.attempt_count ?? 0) + 1;
                const maxAttempts = Number(
                    row.max_attempts ?? this.getMaxAttempts(),
                );
                const recipient = (
                    row.recipient_email ??
                    row.user_email ??
                    ''
                ).trim();

                const sensitiveRow = this.shouldProtectContent(
                    row.template_type,
                    row.message,
                    row.html_message,
                );

                try {
                    const toAddress = extractEnvelopeAddress(recipient);
                    const rowSnapshot = this.getSmtpConfigSnapshot(toAddress);
                    const transport =
                        this.customTransport ??
                        createSmtpTransport(rowSnapshot, this.configService);

                    if (row.message === REDACTED_OUTBOX_MESSAGE) {
                        throw new Error(
                            'Sensitive outbox message content was already purged after delivery and cannot be resent',
                        );
                    }
                    const plainText = this.decryptOutboxContent(row.message);
                    if (plainText === REDACTED_OUTBOX_MESSAGE) {
                        throw new Error(
                            'Sensitive outbox message content was already purged after delivery and cannot be resent',
                        );
                    }
                    let htmlToSend =
                        row.html_message && row.html_message.trim()
                            ? this.decryptOutboxContent(row.html_message)
                            : null;
                    if (!htmlToSend || !htmlToSend.trim()) {
                        try {
                            htmlToSend = renderLuxuarEmailHtml({
                                kicker: 'LUXUAR NOTIFICATION',
                                heading: sanitizeHeaderValue(row.subject),
                                customerName: 'Valued Client',
                                introMessage: plainText,
                                signoff: 'Kind regards, The LUXUAR Team',
                            });
                        } catch {
                            htmlToSend = null;
                        }
                    }
                    await transport.sendMail({
                        outboxId: row.id,
                        to: toAddress,
                        from: rowSnapshot.from,
                        subject: sanitizeHeaderValue(row.subject),
                        text: plainText,
                        html: htmlToSend,
                        eventKey: row.event_key ?? null,
                        templateType: row.template_type ?? null,
                    });

                    await this.db.query(
                        `UPDATE customer_email_outbox
                         SET status = 'sent',
                             recipient_email = COALESCE(recipient_email, $2),
                             sent_at = now(),
                             attempt_count = $3,
                             message = CASE WHEN $4::boolean THEN $5::text ELSE message END,
                             html_message = CASE WHEN $4::boolean THEN NULL ELSE html_message END,
                             last_error = NULL,
                             locked_at = NULL,
                             updated_at = now()
                         WHERE id = $1::uuid`,
                        [
                            row.id,
                            toAddress,
                            nextAttemptCount,
                            sensitiveRow,
                            REDACTED_OUTBOX_MESSAGE,
                        ],
                    );

                    if (row.notification_id) {
                        await recordDeliveryLog(
                            this.db,
                            row.notification_id,
                            'sent',
                            null,
                        );
                    }
                    sent += 1;
                } catch (error) {
                    const sanitizedError = this.sanitizeError(error);
                    const exhausted = nextAttemptCount >= maxAttempts;

                    let atRestMessage = row.message;
                    let atRestHtml = row.html_message ?? null;
                    if (
                        sensitiveRow &&
                        row.message !== REDACTED_OUTBOX_MESSAGE
                    ) {
                        try {
                            if (!isEncryptedOutboxContent(row.message)) {
                                atRestMessage = this.encryptOutboxContent(
                                    row.message,
                                );
                            }
                            if (
                                row.html_message &&
                                !isEncryptedOutboxContent(row.html_message)
                            ) {
                                atRestHtml = this.encryptOutboxContent(
                                    row.html_message,
                                );
                            }
                        } catch {
                            // Keep existing row payload if encryption key is unavailable
                        }
                    }

                    if (exhausted) {
                        await this.db.query(
                            `UPDATE customer_email_outbox
                             SET status = 'failed',
                                 attempt_count = $2,
                                 last_error = $3,
                                 message = COALESCE($4::text, message),
                                 html_message = $5::text,
                                 locked_at = NULL,
                                 updated_at = now()
                             WHERE id = $1::uuid`,
                            [
                                row.id,
                                nextAttemptCount,
                                sanitizedError,
                                atRestMessage,
                                atRestHtml,
                            ],
                        );
                        failed += 1;
                    } else {
                        const delayMs =
                            this.computeRetryDelayMs(nextAttemptCount);
                        await this.db.query(
                            `UPDATE customer_email_outbox
                             SET status = 'pending',
                                 attempt_count = $2,
                                 next_attempt_at = now() + ($3::bigint * interval '1 millisecond'),
                                 last_error = $4,
                                 message = COALESCE($5::text, message),
                                 html_message = $6::text,
                                 locked_at = NULL,
                                 updated_at = now()
                             WHERE id = $1::uuid`,
                            [
                                row.id,
                                nextAttemptCount,
                                delayMs,
                                sanitizedError,
                                atRestMessage,
                                atRestHtml,
                            ],
                        );
                        retried += 1;
                    }

                    if (row.notification_id) {
                        await recordDeliveryLog(
                            this.db,
                            row.notification_id,
                            'failed',
                            sanitizedError,
                        );
                    }
                    this.logger.warn(
                        `Transactional email outbox item ${row.id} failed (attempt ${nextAttemptCount}/${maxAttempts}): ${sanitizedError}`,
                    );
                }
            }

            return {
                claimed: claimed.length,
                sent,
                retried,
                failed,
            };
        } finally {
            this.running = false;
            if (this.runAgain) {
                this.runAgain = false;
                void this.processOutboxBatch().catch((error) => {
                    this.logger.warn(`Follow-up email batch failed: ${this.sanitizeError(error)}`);
                });
            }
        }
    }

    private getDispatcherDeps(): OutboxDispatcherDeps {
        return {
            db: this.db,
            configService: this.configService,
            ensureSchema: () => this.ensureSchema(),
            enqueueEmail: (input) => this.enqueueEmail(input),
            processOutboxBatch: (limit) => this.processOutboxBatch(limit),
        };
    }

    async notifyReservationEvent(
        event: ReservationEmailEvent,
        reservation: Pick<
            Reservation,
            'id' | 'customerId' | 'reservationNumber' | 'decisionReason'
        > & Partial<Pick<Reservation, 'paymentDeadlineAt'>>,
    ): Promise<void> {
        return dispatchReservationEventEmail(
            this.getDispatcherDeps(),
            event,
            reservation,
        );
    }

    async safelyNotifyReservationEvent(
        event: ReservationEmailEvent,
        reservation: Pick<
            Reservation,
            'id' | 'customerId' | 'reservationNumber' | 'decisionReason'
        > & Partial<Pick<Reservation, 'paymentDeadlineAt'>>,
    ): Promise<void> {
        try {
            await this.notifyReservationEvent(event, reservation);
        } catch (error) {
            this.logger.warn(
                `Transactional email could not be queued for reservation ${reservation.id} (${event}): ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyReservationNoShow(
        customerId: string,
        reservationId: string,
    ): Promise<void> {
        return dispatchNoShowEmail(
            this.getDispatcherDeps(),
            customerId,
            reservationId,
        );
    }

    async safelyNotifyReservationNoShow(
        customerId: string,
        reservationId: string,
    ): Promise<void> {
        try {
            await this.notifyReservationNoShow(customerId, reservationId);
        } catch (error) {
            this.logger.warn(
                `No-show transactional email could not be queued for reservation ${reservationId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyCheckInCodeIssued(input: {
        customerId: string;
        reservationId?: string;
        reservationNumber: string;
        code: string;
        expiresAt: Date | string;
        agencyName?: string;
    }): Promise<void> {
        return dispatchCheckInCodeEmail(this.getDispatcherDeps(), input);
    }

    async safelyNotifyCheckInCodeIssued(input: {
        customerId: string;
        reservationId?: string;
        reservationNumber: string;
        code: string;
        expiresAt: Date | string;
        agencyName?: string;
    }): Promise<void> {
        try {
            await this.notifyCheckInCodeIssued(input);
        } catch (error) {
            this.logger.warn(
                `Check-in code email could not be queued for reservation ${input.reservationNumber}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyCheckInCompleted(rentalId: string): Promise<void> {
        return dispatchCheckInCompletedEmail(this.getDispatcherDeps(), rentalId);
    }

    async safelyNotifyCheckInCompleted(rentalId: string): Promise<void> {
        try {
            await this.notifyCheckInCompleted(rentalId);
        } catch (error) {
            this.logger.warn(
                `Check-in completed email could not be queued for rental ${rentalId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyVehicleReturned(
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
        return dispatchVehicleReturnedEmail(
            this.getDispatcherDeps(),
            rentalId,
            summary,
        );
    }

    async safelyNotifyVehicleReturned(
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
        try {
            await this.notifyVehicleReturned(rentalId, summary);
        } catch (error) {
            this.logger.warn(
                `Vehicle return email could not be queued for rental ${rentalId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyRentalClosed(rentalId: string): Promise<void> {
        return dispatchRentalClosedEmail(this.getDispatcherDeps(), rentalId);
    }

    async safelyNotifyRentalClosed(rentalId: string): Promise<void> {
        try {
            await this.notifyRentalClosed(rentalId);
        } catch (error) {
            this.logger.warn(
                `Rental closed email could not be queued for rental ${rentalId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyInvoiceIssued(
        rentalId: string,
        invoiceNumber: string,
        totalAmountEur: string,
    ): Promise<void> {
        return dispatchInvoiceIssuedEmail(
            this.getDispatcherDeps(),
            rentalId,
            invoiceNumber,
            totalAmountEur,
        );
    }

    async safelyNotifyInvoiceIssued(
        rentalId: string,
        invoiceNumber: string,
        totalAmountEur: string,
    ): Promise<void> {
        try {
            await this.notifyInvoiceIssued(
                rentalId,
                invoiceNumber,
                totalAmountEur,
            );
        } catch (error) {
            this.logger.warn(
                `Invoice email could not be queued for rental ${rentalId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyEmailVerification(input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    }): Promise<void> {
        return dispatchEmailVerificationEmail(this.getDispatcherDeps(), input);
    }

    async safelyNotifyEmailVerification(input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    }): Promise<void> {
        try {
            await this.notifyEmailVerification(input);
        } catch (error) {
            this.logger.warn(
                `Email verification message could not be queued for user ${input.customerId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async notifyPasswordReset(input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    }): Promise<void> {
        return dispatchPasswordResetEmail(this.getDispatcherDeps(), input);
    }

    async safelyNotifyPasswordReset(input: {
        customerId: string;
        recipientEmail?: string | null;
        customerName?: string;
        token: string;
        tokenId: string;
        expiresAt: Date | string;
    }): Promise<void> {
        try {
            await this.notifyPasswordReset(input);
        } catch (error) {
            this.logger.warn(
                `Password reset email could not be queued for user ${input.customerId}: ${this.sanitizeError(error)}`,
            );
        }
    }

    async getOutboxMetrics() {
        await this.ensureSchema();
        return queryOutboxMetrics(this.db, this.getSmtpConfigSnapshot());
    }

    async getOutboxItems(options?: {
        status?: string;
        search?: string;
        limit?: number;
        offset?: number;
    }) {
        await this.ensureSchema();
        return queryOutboxItems(this.db, this.configService, options);
    }

    async retryOutboxItem(
        id: string,
    ): Promise<{ success: boolean; message: string }> {
        await this.ensureSchema();
        const result = await this.db.query(
            `UPDATE customer_email_outbox
             SET status = 'pending',
                 attempt_count = 0,
                 next_attempt_at = now(),
                 last_error = NULL,
                 locked_at = NULL,
                 updated_at = now()
             WHERE id = $1::uuid
               AND status != 'sent'
               AND message != $2
             RETURNING id, recipient_email, subject`,
            [id, REDACTED_OUTBOX_MESSAGE],
        );

        if (!result || result.length === 0) {
            return {
                success: false,
                message: 'Outbox email record not found or already delivered.',
            };
        }

        await this.processOutboxBatch(5).catch(() => {});

        return { success: true, message: 'Email re-enqueued for delivery.' };
    }

    private getMaxAttempts(): number {
        return readOutboxEnvNumber(
            this.configService,
            'EMAIL_OUTBOX_MAX_ATTEMPTS',
            3,
        );
    }

    private getBaseDelayMs(): number {
        return readOutboxEnvNumber(
            this.configService,
            'EMAIL_OUTBOX_BASE_DELAY_MS',
            30_000,
        );
    }

    private getScanIntervalMs(): number {
        return readOutboxEnvNumber(
            this.configService,
            'EMAIL_OUTBOX_SCAN_INTERVAL_MS',
            30_000,
        );
    }
}
