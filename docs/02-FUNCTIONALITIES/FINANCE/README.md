# Stripe Checkout, Agency Payments, Deposits & Native A4 PDFs

## 1. Simple Functional Explanation

Orchestrates online Stripe Checkout & HMAC webhooks, agency payment requests & approvals, immutable append-only payment accounting, security deposit holds/settlements, additional charges, and A4 PDF document rendering.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (Pay online, request agency payment, view personal invoices/receipts/contracts); Administrator (Approve/reject agency payments, log payments, settle deposits, issue charges & invoices)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Create Stripe Checkout Session & confirm card payments + verify Stripe webhooks
- Submit & approve/reject manual agency payment requests
- Record payments, additional_charges, security deposit holds & release/partial-retain settlements
- Generate bespoke native PDF 1.4 documents via luxury-pdf.ts: 1-page Commercial Invoice, 2-page Rental Contract, 1-page Payment Receipt

## 4. Business Rules

- SQL trigger reject_payment_mutation() forbids UPDATE/DELETE on payments (append-only ledger)
- stripe_processed_events enforces idempotent webhook handling
- 30s StripePaymentService scheduler auto-expires overdue unpaid holds and auto-activates eligible stays
- A rejected agency payment request does not overwrite an independent verified Stripe card payment (stripe-booking-lifecycle.e2e-spec.ts)

## 5. Frontend Pages

- `/account/payments`
- `/account/payments/[reservationNumber]`
- `/reservations/[reservationNumber]`
- `/reservations/[reservationNumber]/confirmation`
- `/admin/finance`

## 6. Backend Components

- `FinanceModule`
- `FinanceAdminController`
- `FinanceCustomerController`
- `AgencyPaymentController`
- `StripeController`
- `FinanceService`
- `StripePaymentService`
- `luxury-pdf.ts`

## 7. Related API Endpoints (31)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **POST** | `/finance/agency-payment/request/:reservationNumber` | `AgencyPaymentController.requestAgencyPayment` | JwtAuthGuard | — |
| **GET** | `/finance/admin/agency-payments/requests` | `AgencyPaymentController.listAgencyPaymentRequests` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/finance/admin/agency-payments/:reservationNumber/approve` | `AgencyPaymentController.approveAgencyPayment` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/agency-payments/:reservationNumber/reject` | `AgencyPaymentController.rejectAgencyPayment` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/overview` | `FinanceAdminController.overview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/reservations/:reservationId` | `FinanceAdminController.reservationSummary` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/reservations/:reservationId/payments` | `FinanceAdminController.reservationPayment` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/reservations/:reservationId/deposit/receipt` | `FinanceAdminController.reservationDepositReceipt` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/payments/:paymentId/receipt` | `FinanceAdminController.paymentReceipt` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/:rentalId` | `FinanceAdminController.summary` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/:rentalId/payments` | `FinanceAdminController.payment` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/:rentalId/deposit/hold` | `FinanceAdminController.hold` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/:rentalId/deposit/settle` | `FinanceAdminController.settle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/:rentalId/charges` | `FinanceAdminController.addCharge` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/admin/:rentalId/invoice` | `FinanceAdminController.issue` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/:rentalId/documents/contract` | `FinanceAdminController.adminContract` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/admin/:rentalId/documents/invoice` | `FinanceAdminController.adminInvoice` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/finance/me/reservations` | `FinanceCustomerController.reservations` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/finance/me/reservations/by-number/:reservationNumber` | `FinanceCustomerController.reservationByNumber` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/finance/me/payments/:paymentId/receipt` | `FinanceCustomerController.paymentReceipt` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/finance/me/:rentalId` | `FinanceCustomerController.summary` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/finance/me/:rentalId/documents/contract` | `FinanceCustomerController.contract` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/finance/me/:rentalId/documents/invoice` | `FinanceCustomerController.invoice` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **POST** | `/finance/stripe/checkout-session/:reservationNumber` | `StripeController.createSession` | JwtAuthGuard | — |
| **POST** | `/finance/stripe/webhook` | `StripeController.handleWebhook` | Public | — |
| **POST** | `/finance/stripe/confirm-card-payment/:reservationNumber` | `StripeController.confirmCardPayment` | JwtAuthGuard | — |
| **POST** | `/finance/stripe/simulate-payment/:reservationNumber` | `StripeController.simulatePayment` | JwtAuthGuard | — |
| **POST** | `/finance/stripe/admin/handover/:reservationNumber` | `StripeController.performHandover` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/stripe/admin/return-refund/:reservationNumber` | `StripeController.returnAndRefund` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/stripe/admin/auto-activate` | `StripeController.autoActivate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/finance/stripe/admin/check-expired` | `StripeController.checkExpired` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (9)

[`payments`](../../03-DATABASE/DATA_DICTIONARY.md#table-payments), [`security_deposits`](../../03-DATABASE/DATA_DICTIONARY.md#table-security_deposits), [`additional_charges`](../../03-DATABASE/DATA_DICTIONARY.md#table-additional_charges), [`invoices`](../../03-DATABASE/DATA_DICTIONARY.md#table-invoices), [`invoice_items`](../../03-DATABASE/DATA_DICTIONARY.md#table-invoice_items), [`credit_notes`](../../03-DATABASE/DATA_DICTIONARY.md#table-credit_notes), [`stripe_processed_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-stripe_processed_events), [`documents`](../../03-DATABASE/DATA_DICTIONARY.md#table-documents), [`document_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-document_events)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`05_FINANCE_STRIPE_PDF_CLASS.svg`](../../04-UML/CLASS/05_FINANCE_STRIPE_PDF_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/05_FINANCE_STRIPE_PDF_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.svg`](../../04-UML/SEQUENCE/06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/06_PAYMENT_STRIPE_WEBHOOK_AND_AGENCY.md))

## 12. Activity Diagram

- **Diagram:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`02_RENTAL_DEPOSIT_INVOICE_STATE.svg`](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`06_FINANCE_AND_DOCUMENTS.svg`](../../03-DATABASE/ERD_BY_MODULE/06_FINANCE_AND_DOCUMENTS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/06_FINANCE_AND_DOCUMENTS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Customer accessing another customer's rental PDF/receipt; 403 Non-elevated admin mutation; Invalid Stripe HMAC signature rejected.
- **Observed System Behavior Example:** GET /api/finance/me/:rentalId/documents/contract streams binary application/pdf rendered inline without Puppeteer or external Chromium overhead.

## 16. Related Automated Tests

- **Unit:** [`finance/finance.service.spec.ts`](../../../backend/src/finance/finance.service.spec.ts) (14 explicit cases)
- **Unit:** [`finance/luxury-pdf.spec.ts`](../../../backend/src/finance/luxury-pdf.spec.ts) (7 explicit cases)
- **Unit:** [`finance/stripe-auto-activate.spec.ts`](../../../backend/src/finance/stripe-auto-activate.spec.ts) (3 explicit cases)
- **E2E:** [`test/f18-finance.e2e-spec.ts`](../../../backend/test/f18-finance.e2e-spec.ts) (14 explicit cases)
- **E2E:** [`test/finance.e2e-spec.ts`](../../../backend/test/finance.e2e-spec.ts) (3 explicit cases)
- **E2E:** [`test/stripe-booking-lifecycle.e2e-spec.ts`](../../../backend/test/stripe-booking-lifecycle.e2e-spec.ts) (13 explicit cases)
