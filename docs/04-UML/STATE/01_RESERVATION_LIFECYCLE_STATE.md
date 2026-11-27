# State Diagram — Reservation Lifecycle (All 13 `reservation_status` States)

Full state machine mapping every value of PostgreSQL enum `reservation_status`.

- **Rendered SVG Preview:** [`01_RESERVATION_LIFECYCLE_STATE.svg`](01_RESERVATION_LIFECYCLE_STATE.svg)
- **Editable Mermaid Source:** [`01_RESERVATION_LIFECYCLE_STATE.mmd`](01_RESERVATION_LIFECYCLE_STATE.mmd)

```mermaid
stateDiagram-v2
    [*] --> pending : Customer creates reservation
    pending --> awaiting_payment : Admin approves (requires payment)
    pending --> confirmed : Admin confirms / direct confirm
    pending --> rejected : Admin rejects
    pending --> cancelled : Customer cancels

    awaiting_payment --> confirmed : Stripe webhook / Agency payment approved
    awaiting_payment --> cancelled_unpaid : Payment deadline expired (30s worker) / Admin cancel
    awaiting_payment --> expired : Expiration sweep
    awaiting_payment --> cancelled : Customer cancels before paying

    confirmed --> active_rental : Check-in started / auto-activated
    confirmed --> converted : Legacy/direct rental conversion
    confirmed --> no_show : NoShowService past deadline + grace (120m)
    confirmed --> cancelled : Cancelled prior to pickup

    active_rental --> overdue : Return timestamp passed without return intake
    active_rental --> returned : Physical return recorded
    overdue --> returned : Late return recorded
    returned --> completed : Deposit settled & rental closed
    converted --> completed : Legacy rental closed

    rejected --> [*]
    cancelled --> [*]
    cancelled_unpaid --> [*]
    expired --> [*]
    no_show --> [*]
    completed --> [*]
```
