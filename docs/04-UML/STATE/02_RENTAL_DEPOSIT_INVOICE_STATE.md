# State Diagram — Rental, Security Deposit & Invoice Lifecycles

State transitions for `rental_status`, `deposit_status`, and `invoice_status`.

- **Rendered SVG Preview:** [`02_RENTAL_DEPOSIT_INVOICE_STATE.svg`](02_RENTAL_DEPOSIT_INVOICE_STATE.svg)
- **Editable Mermaid Source:** [`02_RENTAL_DEPOSIT_INVOICE_STATE.mmd`](02_RENTAL_DEPOSIT_INVOICE_STATE.mmd)

```mermaid
stateDiagram-v2
    state "Rental Lifecycle (rental_status)" as Rental {
        [*] --> active : Check-in handover completed
        active --> returned : Physical return recorded
        returned --> closed : Preparation released & charges finalized
        closed --> [*]
    }

    state "Security Deposit Lifecycle (deposit_status)" as Deposit {
        [*] --> pending : Reservation created
        pending --> held : Payment / deposit hold authorized
        held --> released : Full refund after clean return
        held --> partially_retained : Partial deduction for charges/damage
        held --> retained : Full retention for major damage/forfeit
        released --> [*]
        partially_retained --> [*]
        retained --> [*]
    }

    state "Invoice Lifecycle (invoice_status)" as Invoice {
        [*] --> draft : Generated before issue
        draft --> issued : Invoice issued to customer
        draft --> paid : Immediate paid Stripe/agency settlement
        issued --> paid : Settlement confirmed
        issued --> void : Voided / credited
        paid --> [*]
        void --> [*]
    }
```
