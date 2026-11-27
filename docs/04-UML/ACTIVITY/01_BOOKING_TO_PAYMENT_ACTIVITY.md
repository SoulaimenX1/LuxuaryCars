# Activity Diagram — End-to-End Customer Booking & Payment Workflow

Decision branches from vehicle selection through eligibility checks, server pricing quote, approval, and online or agency settlement.

- **Rendered SVG Preview:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](01_BOOKING_TO_PAYMENT_ACTIVITY.svg)
- **Editable Mermaid Source:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.mmd`](01_BOOKING_TO_PAYMENT_ACTIVITY.mmd)

```mermaid
flowchart TD
    Start(("Start Booking")) --> Browse["Browse Public Catalog & Vehicle Detail"]
    Browse --> SelectDates["Choose Pickup/Return Dates & Showroom"]
    SelectDates --> AvailCheck{"Vehicle Available?"}
    AvailCheck -- "No" --> AltShow["Show Alternatives & Next Available Dates"]
    AltShow --> SelectDates
    AvailCheck -- "Yes" --> AuthCheck{"User Authenticated?"}
    AuthCheck -- "No" --> LoginRedirect["Redirect to /login?redirect=/vehicles/:id/reserve"]
    LoginRedirect --> AuthCheck
    AuthCheck -- "Yes" --> ProfileCheck{"Driver Profile & Licence Valid?"}
    ProfileCheck -- "No" --> UpdateProfile["Complete /account/profile KYC"]
    UpdateProfile --> ProfileCheck
    ProfileCheck -- "Yes" --> ComputeQuote["Compute Authoritative Quote (POST /booking/quotes)"]
    ComputeQuote --> CreateRes["Submit Reservation -> status = pending"]
    CreateRes --> AdminDecision{"Admin Review Decision"}
    AdminDecision -- "Reject" --> Rejected(["End: status = rejected"])
    AdminDecision -- "Approve" --> PayWait["status = awaiting_payment (Deadline 24h default)"]
    PayWait --> PayTimeout{"Paid Before Deadline?"}
    PayTimeout -- "No (30s Scheduler)" --> ExpireCancel(["End: status = cancelled_unpaid / expired"])
    PayTimeout -- "Yes" --> PayRail{"Payment Method"}
    PayRail -- "Stripe Card" --> WebhookConfirm["Webhook Verifies Payment & Deposit Hold"]
    PayRail -- "Agency Request" --> AdminApprovePay["Admin Approves Agency Payment"]
    WebhookConfirm --> Confirmed(["Confirmed: status = confirmed -> Ready for Check-In"])
    AdminApprovePay --> Confirmed
```
