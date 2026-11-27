# Sequence Diagram — Real-Time Availability Check & Server Quote Calculation

Date conflict checking against confirmed bookings and maintenance blocks, alternative fleet discovery, and tamper-proof quote calculation (`POST /booking/quotes`).

- **Rendered SVG Preview:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](04_AVAILABILITY_CHECK_AND_QUOTE.svg)
- **Editable Mermaid Source:** [`04_AVAILABILITY_CHECK_AND_QUOTE.mmd`](04_AVAILABILITY_CHECK_AND_QUOTE.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant FE as Vehicle Booking Page (/vehicles/:id/reserve)
    participant Avail as AvailabilityController / AvailabilityService
    participant Deliv as DeliveryController / DeliveryService
    participant Pricing as DynamicPricingService
    participant DB as PostgreSQL (vehicles, reservations, vehicle_unavailability, delivery_quotes)

    C->>FE: Select pickup/return dates, agency & premium extras
    FE->>Avail: POST /api/availability/check (via BFF)
    Avail->>DB: Query overlapping active reservations + vehicle_unavailability + turnaround buffer
    alt Vehicle Unavailable
        DB-->>Avail: Conflict found
        Avail->>DB: Query find_available_vehicles() & next free slot
        Avail-->>FE: { available: false, alternatives: [...] }
    else Vehicle Available
        DB-->>Avail: No conflict
        Avail-->>FE: { available: true }
        FE->>Deliv: POST /api/booking/quotes
        Deliv->>DB: Load vehicle daily_price, assigned rental_location, extras & promo code
        Deliv->>Pricing: Compute dynamic pricing adjustments (if dynamic_pricing_enabled)
        Deliv->>DB: Persist time-limited snapshot in delivery_quotes
        Deliv-->>FE: 201 Quote { dailyRate, rentalAmount, vat, depositAmount, totalAmount, expiresAt }
    end
```
