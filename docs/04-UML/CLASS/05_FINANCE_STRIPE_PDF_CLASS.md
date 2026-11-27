# Class Diagram — Finance Ledger, Stripe Gateway & PDF Engine

Controllers and services managing card Checkout, HMAC webhooks, agency settlements, security deposits, invoices, and native A4 PDF output.

- **Rendered SVG Preview:** [`05_FINANCE_STRIPE_PDF_CLASS.svg`](05_FINANCE_STRIPE_PDF_CLASS.svg)
- **Editable Mermaid Source:** [`05_FINANCE_STRIPE_PDF_CLASS.mmd`](05_FINANCE_STRIPE_PDF_CLASS.mmd)

```mermaid
classDiagram
    class FinanceAdminController {
        <<Controller>>
        +overview()
        +reservationSummary(id)
        +reservationPayment(id, req, body)
        +reservationDepositReceipt(id, req, body)
        +paymentReceipt(id, res)
        +summary(id)
        +payment(id, req, body)
        +hold(id, req, body)
        +settle(id, req, body)
        +addCharge(id, req, body)
        +issue(id, req)
        +adminContract(id, res)
        +adminInvoice(id, res)
    }
    class FinanceCustomerController {
        <<Controller>>
        +reservations(req)
        +reservationByNumber(reservationNumber, req)
        +paymentReceipt(id, req, res)
        +summary(id, req)
        +contract(id, req, res)
        +invoice(id, req, res)
    }
    class AgencyPaymentController {
        <<Controller>>
        +requestAgencyPayment(reservationNumber, body, req)
        +listAgencyPaymentRequests()
        +approveAgencyPayment(reservationNumber, body, req)
        +rejectAgencyPayment(reservationNumber, body, req)
    }
    class StripeController {
        <<Controller>>
        +createSession(reservationNumber, req)
        +handleWebhook(body, signature)
        +confirmCardPayment(reservationNumber, body, req)
        +simulatePayment(reservationNumber, req)
        +performHandover(reservationNumber, body, req)
        +returnAndRefund(reservationNumber, body, req)
        +autoActivate()
        +checkExpired()
    }
    class FinanceService {
        <<Service>>
        -rental(db, id, customerId, lock)
        -reservation(db, id, customerId, lock)
        -audit(manager, actorId, action, entityType)
        +summary(rentalId, customerId)
        +reservationSummary(reservationId, customerId)
        +customerReservationSummaryByNumber(reservationNumber, customerId)
        +customerReservationSummaries(customerId)
        +recordReservationPayment(adminId, reservationId, dto)
        +recordPayment(adminId, rentalId, dto)
        -appendPayment(manager, adminId, reservation, dto)
        +recordDepositReceipt(adminId, reservationId, dto)
        -appendDepositReceipt(manager, adminId, reservation, amountCents)
        +holdDeposit(adminId, rentalId, dto)
        +settleDeposit(adminId, rentalId, dto)
        +addCharge(adminId, rentalId, input)
        +issueInvoice(adminId, rentalId)
        +document(rentalId, type, customerId)
        +paymentReceipt(paymentId, customerId)
    }
    class StripePaymentService {
        <<Service + Scheduler>>
        +logger: unknown
        +stripeClient: Stripe null
        +isTestMode: boolean
        +webhookSecret: string
        +frontendUrl: string
        +signingSecret: string
        +onModuleInit()
        +onModuleDestroy()
        -generatePaymentToken(reservationId, reservationNumber)
        +verifyPaymentToken(reservationId, reservationNumber, token)
        +createCheckoutSession(reservation, customerEmail, vehicleName, persist)
        +handleWebhookEvent(rawPayload, signatureHeader)
        +confirmPaidReservation(reservationId, reservationNumber, paymentDetails)
        +performHandover(reservationNumber, adminId, options)
        +processReturnAndRefund(reservationNumber, adminId, input)
        +autoActivateConfirmedRentals()
        +expireOverdueAwaitingPayments()
    }
    FinanceAdminController --> FinanceService : ledger, deposits & PDFs
    FinanceCustomerController --> FinanceService : customer receipts & PDFs
    AgencyPaymentController --> StripePaymentService : request/approve/reject agency payments
    StripeController --> StripePaymentService : checkout, webhooks & expiry
    StripePaymentService --> ReservationAutoArchiveService : reconciles paid/closed stays
```

## Source Files

- `FinanceAdminController` — [backend/src/finance/finance.controller.ts](../../../backend/src/finance/finance.controller.ts)
- `FinanceCustomerController` — [backend/src/finance/finance.controller.ts](../../../backend/src/finance/finance.controller.ts)
- `AgencyPaymentController` — [backend/src/finance/agency-payment.controller.ts](../../../backend/src/finance/agency-payment.controller.ts)
- `StripeController` — [backend/src/finance/stripe.controller.ts](../../../backend/src/finance/stripe.controller.ts)
- `FinanceService` — [backend/src/finance/finance.service.ts](../../../backend/src/finance/finance.service.ts)
- `StripePaymentService` — [backend/src/finance/stripe-payment.service.ts](../../../backend/src/finance/stripe-payment.service.ts)
