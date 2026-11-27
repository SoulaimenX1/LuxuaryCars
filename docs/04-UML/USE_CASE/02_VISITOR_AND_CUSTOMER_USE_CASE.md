# Use Case Diagram — Visitor & Customer Actor Flows

Detailed public discovery, authentication, booking checkout, documents, and loyalty workflows available to `Visitor` and `UserRole.CUSTOMER`.

- **Rendered SVG Preview:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](02_VISITOR_AND_CUSTOMER_USE_CASE.svg)
- **Editable Mermaid Source:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.mmd`](02_VISITOR_AND_CUSTOMER_USE_CASE.mmd)

```mermaid
flowchart LR
    V["Visitor"]
    C["Customer"]

    subgraph PublicAuth ["Public Showcase & Authentication"]
        UC1(["View Home & Catalog (/ , /vehicles)"])
        UC2(["Inspect Vehicle Specs, Agency & Gallery (/vehicles/:id)"])
        UC3(["Check Dates & Alternatives (/availability/check)"])
        UC4(["Register & Confirm Email Verification (<=300s)"])
        UC5(["Sign In via Password or WebAuthn Passkey"])
        UC6(["Request & Confirm Password Reset (3600s)"])
    end

    subgraph CustomerPortal ["Customer Account & Booking Portal (/account/**)"]
        UC7(["Maintain Personal & Licence Profile (/account/profile)"])
        UC8(["Compute Server Quote (/booking/quotes)"])
        UC9(["Submit & Cancel Reservation (/reservations)"])
        UC10(["Generate One-Time Check-In PIN"])
        UC11(["Checkout via Stripe or Request Agency Payment"])
        UC12(["Download Invoice, Contract & Payment Receipt PDFs"])
        UC13(["View Active Rentals & SSE Inbox Notifications"])
        UC14(["Save Favorites, View Loyalty Tier & Submit Reviews"])
    end

    V --> UC1
    V --> UC2
    V --> UC3
    V --> UC4
    V --> UC5
    V --> UC6

    C --> UC1
    C --> UC2
    C --> UC3
    C --> UC7
    C --> UC8
    C --> UC9
    C --> UC10
    C --> UC11
    C --> UC12
    C --> UC13
    C --> UC14
```
