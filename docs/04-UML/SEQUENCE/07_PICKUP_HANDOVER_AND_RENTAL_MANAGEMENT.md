# Sequence Diagram — Vehicle Pickup, Handover Inspection & Rental Extensions

One-time check-in PIN provisioning, staff odometer & photo capture enforced by `trg_inspection_mileage`, active rental activation, and duration extensions.

- **Rendered SVG Preview:** [`07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.svg`](07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.svg)
- **Editable Mermaid Source:** [`07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.mmd`](07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    actor S as Agency Staff / Admin
    participant Res as ReservationsController
    participant Rent as RentalsController & RentalsService
    participant DB as PostgreSQL (reservation_checkin_credentials, rentals, inspections, rental_extensions)

    C->>Res: POST /reservations/me/:num/check-in-code
    Res->>DB: Store hashed one-time PIN in reservation_checkin_credentials
    Res-->>C: Deliver PIN (email/inbox)

    C->>S: Arrive at showroom & present PIN + driving licence
    S->>Rent: POST /rentals/admin/start (reservationId, checkInCode, startMileage, fuelLevel)
    Rent->>DB: Verify hashed check-in PIN + payment settled
    Rent->>DB: INSERT rentals (status='active') & UPDATE reservations SET status='active_rental'
    Rent->>DB: INSERT inspections (type='handover') -> trg_inspection_mileage validates odometer >= previous

    opt Upload Pre-Rental Photos
        S->>Rent: POST /rentals/admin/:rentalId/check-in-photos (multipart image <=8MB)
        Rent->>DB: Save photographic evidence in inspection_photos
    end

    opt Extend Active Rental (Admin)
        S->>Rent: POST /rentals/admin/:rentalId/extend (newReturnAt)
        Rent->>DB: Check zero overlap on vehicle, compute extra days/price, insert rental_extensions
    end
```
