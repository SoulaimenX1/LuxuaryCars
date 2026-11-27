# Global Use Case Diagram — LUXUAR Platform

Top-level functional scope grouped by role actors enforced by `proxy.ts`, `JwtAuthGuard`, `RolesGuard`, `MfaGuard`, and `AdminZeroTrustInterceptor`.

- **Rendered SVG Preview:** [`01_GLOBAL_USE_CASE.svg`](01_GLOBAL_USE_CASE.svg)
- **Editable Mermaid Source:** [`01_GLOBAL_USE_CASE.mmd`](01_GLOBAL_USE_CASE.mmd)

```mermaid
flowchart LR
    Visitor["Visitor (Public)"]
    Customer["Customer (Authenticated)"]
    Staff["Agency Staff (MFA Step-Up)"]
    Admin["Administrator (Read-Only / MFA Step-Up)"]
    Stripe["Stripe Payment Gateway"]
    Mailpit["SMTP / Mailpit Relay"]

    subgraph System ["LUXUAR Luxury Car Rental Platform"]
        UC_Browse(["Browse Fleet, Agencies & Calendars"])
        UC_Auth(["Register, Verify Email & Login / Passkey"])
        UC_Quote(["Check Availability & Generate Quote"])
        UC_Reserve(["Create & Manage Reservations"])
        UC_Pay(["Pay via Stripe Card or Agency Request"])
        UC_Account(["Manage Profile, Licence, Favorites & Reviews"])
        UC_CheckIn(["Conduct Handover Check-In & Active Rentals"])
        UC_Return(["Inspect Vehicle Return, Damages & Preparation"])
        UC_Fleet(["Manage Brands, Models, Fleet, Maintenance & Blocks"])
        UC_Admin(["Approve Bookings, Finance PDFs, Pricing, Settings & Security Audit"])
    end

    Visitor --> UC_Browse
    Visitor --> UC_Auth
    Visitor --> UC_Quote

    Customer --> UC_Browse
    Customer --> UC_Auth
    Customer --> UC_Quote
    Customer --> UC_Reserve
    Customer --> UC_Pay
    Customer --> UC_Account

    Staff --> UC_CheckIn
    Staff --> UC_Return
    Staff --> UC_Auth

    Admin --> UC_Fleet
    Admin --> UC_Admin
    Admin --> UC_CheckIn
    Admin --> UC_Return

    UC_Pay --> Stripe
    UC_Auth --> Mailpit
    UC_Reserve --> Mailpit
```
