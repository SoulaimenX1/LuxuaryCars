# Sequence Diagram — Reservation Creation, Admin Approval & Rejection

Transactional booking submission revalidating pricing server-side, GiST `EXCLUDE` concurrency protection, and admin approval (`awaiting_payment`) or rejection.

- **Rendered SVG Preview:** [`05_RESERVATION_CREATE_APPROVE_REJECT.svg`](05_RESERVATION_CREATE_APPROVE_REJECT.svg)
- **Editable Mermaid Source:** [`05_RESERVATION_CREATE_APPROVE_REJECT.mmd`](05_RESERVATION_CREATE_APPROVE_REJECT.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    actor A as Admin (MFA Elevated)
    participant BE_Res as ReservationsService / ReservationsAdminService
    participant DB as PostgreSQL (reservations, ex_res_no_double_booking)
    participant Notif as InboxService + EmailOutboxService

    C->>BE_Res: POST /reservations (vehicleId, dates, preferences, extras)
    BE_Res->>DB: BEGIN TX -> Revalidate vehicle, driver age/licence KYC & quote totals server-side
    BE_Res->>DB: INSERT reservations (status = 'pending') + service_points + reservation_extras
    DB-->>BE_Res: Committed (reservation_number RES-YYYY-NNNNNN)
    BE_Res->>Notif: Notify customer & enqueue confirmation email

    alt Admin Approves Reservation
        A->>BE_Res: PATCH /reservations/admin/by-number/:num/approve
        BE_Res->>DB: BEGIN TX -> Set status='confirmed' or 'awaiting_payment' + payment_deadline_at
        Note over DB: PostgreSQL GiST ex_res_no_double_booking rejects concurrent overlap with 409 Conflict
        BE_Res->>Notif: Push SSE inbox alert + enqueue approval/payment email
        BE_Res-->>A: 200 Approved
    else Admin Rejects Reservation
        A->>BE_Res: PATCH /reservations/admin/by-number/:num/reject (reason 5..500 chars)
        BE_Res->>DB: UPDATE status='rejected', cancellation_reason
        BE_Res->>Notif: Push SSE alert & email customer
        BE_Res-->>A: 200 Rejected
    end
```
