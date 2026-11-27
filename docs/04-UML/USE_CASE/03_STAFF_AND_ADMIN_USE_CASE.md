# Use Case Diagram — Agency Staff & Zero-Trust Administrator Flows

Privileged operational, financial, maintenance, security, and platform configuration capabilities governed by `ADMIN_READ_ONLY`, 30-minute `ADMIN_VERIFIED` step-up, and 120-second `@RequireFreshStepUp`.

- **Rendered SVG Preview:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](03_STAFF_AND_ADMIN_USE_CASE.svg)
- **Editable Mermaid Source:** [`03_STAFF_AND_ADMIN_USE_CASE.mmd`](03_STAFF_AND_ADMIN_USE_CASE.mmd)

```mermaid
flowchart LR
    S["Staff (ADMIN / STAFF)"]
    A["Administrator (ADMIN)"]

    subgraph OpsStaff ["Showroom Operations (ADMIN & STAFF)"]
        UC_S1(["Verify Passkey or Recovery Code Step-Up (30m TTL)"])
        UC_S2(["Inspect All Reservations (/admin/reservations)"])
        UC_S3(["Verify Check-In PIN, Odometer & Handover Photos"])
        UC_S4(["Record Physical Return, Damages & Settlement"])
        UC_S5(["Update Return Fee Policy"])
    end

    subgraph AdminControl ["Executive Control Centre (ADMIN Only)"]
        UC_A1(["Approve, Reject, Edit, Archive & Restore Reservations"])
        UC_A2(["Manage Brands, Logos, Categories, Models & Fleet Media"])
        UC_A3(["Start & Finish Vehicle Maintenance + Unavailability Blocks"])
        UC_A4(["Approve/Reject Agency Payments, Hold & Settle Deposits"])
        UC_A5(["Generate Invoices & Financial Ledger Entries"])
        UC_A6(["Toggle Dynamic Pricing Rules & Predictive Simulations"])
        UC_A7(["Suspend/Reactivate Customers & Triage Operations Risk"])
        UC_A8(["Monitor Email Outbox, Passkeys, Audit Logs & Issue Enrollments"])
        UC_A9(["Update Platform Settings (Requires <=120s Fresh Step-Up)"])
    end

    S --> UC_S1
    S --> UC_S2
    S --> UC_S3
    S --> UC_S4
    S --> UC_S5

    A --> UC_S1
    A --> UC_S2
    A --> UC_S3
    A --> UC_S4
    A --> UC_S5
    A --> UC_A1
    A --> UC_A2
    A --> UC_A3
    A --> UC_A4
    A --> UC_A5
    A --> UC_A6
    A --> UC_A7
    A --> UC_A8
    A --> UC_A9
```
