# Sequence Diagram — Stripe Checkout, Webhook Idempotency & Agency Payment Workflow

Dual payment rails: Stripe card Checkout verified by HMAC webhook idempotency ledger (`stripe_processed_events`), or manual agency payment approval with automated PDF receipt/invoice issuance.

- **Rendered SVG Preview:** [`06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.svg`](06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.svg)
- **Editable Mermaid Source:** [`06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.mmd`](06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    actor A as Admin (MFA Elevated)
    participant FE as Payment Console (/account/payments/:num)
    participant StripeGW as Stripe API / Webhook
    participant Fin as StripePaymentService & FinanceService
    participant DB as PostgreSQL (payments, invoices, security_deposits, stripe_processed_events)

    alt Online Card Payment (Stripe Checkout)
        C->>FE: Click Pay Online
        FE->>Fin: POST /finance/stripe/checkout-session/:num
        Fin->>StripeGW: Create Checkout session (rental + deposit)
        StripeGW-->>Fin: sessionId & paymentUrl
        C->>StripeGW: Complete card payment
        StripeGW->>Fin: POST /finance/stripe/webhook (stripe-signature HMAC)
        Fin->>DB: BEGIN TX -> INSERT INTO stripe_processed_events (idempotent check)
        Fin->>DB: INSERT append-only payments (card) + security_deposits (status='held') + invoices (paid)
        Fin->>DB: UPDATE reservations SET status='confirmed', paid_at=NOW()
    else Manual Agency Payment
        C->>FE: Click Request Payment at Agency
        FE->>Fin: POST /finance/agency-payment/request/:num
        Fin->>DB: Flag agency_payment_status = 'pending'
        A->>Fin: POST /finance/admin/agency-payments/:num/approve
        Fin->>DB: Record append-only manual_agency payment + security_deposit + issue PDF receipt
    end
```
