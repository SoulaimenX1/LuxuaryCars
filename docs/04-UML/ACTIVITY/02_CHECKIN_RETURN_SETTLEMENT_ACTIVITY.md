# Activity Diagram — Handover Check-In, Return Inspection & Deposit Settlement

Operational workflow executed by agency staff and admins from customer arrival through return inspection, detailing release, and reservation closure.

- **Rendered SVG Preview:** [`02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg`](02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg)
- **Editable Mermaid Source:** [`02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.mmd`](02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.mmd)

```mermaid
flowchart TD
    Start(("Confirmed Reservation")) --> CheckDeadline{"Picked Up Within Agency Window + 120m Grace?"}
    CheckDeadline -- "No (NoShowService 60s)" --> NoShow(["End: status = no_show, Slot Released"])
    CheckDeadline -- "Yes" --> IssuePin["Customer/System Generates Check-In PIN"]
    IssuePin --> VerifyPin["Staff Verifies PIN, Odometer & Handover Photos"]
    VerifyPin --> StartRental["Create Active Rental (rentals.status = active)"]
    StartRental --> Ongoing{"Extension Requested During Stay?"}
    Ongoing -- "Yes" --> CheckExtAvail{"Vehicle Free for Extended Dates?"}
    CheckExtAvail -- "Yes" --> RecordExt["Insert rental_extensions & Recalculate Fees"]
    CheckExtAvail -- "No" --> DenyExt["Reject Extension"]
    RecordExt --> Ongoing
    DenyExt --> ReturnIntake
    Ongoing -- "No (Vehicle Returned)" --> ReturnIntake["Record End Mileage, Fuel & Return Inspection"]
    ReturnIntake --> DamageCheck{"New Damage or Late/Fuel/Km Overages?"}
    DamageCheck -- "Yes" --> LogCharges["Insert return_damages + additional_charges + Photos"]
    DamageCheck -- "No" --> ZeroExtra["Zero Extra Surcharges"]
    LogCharges --> SettleDeposit["Settle Security Deposit (released / partially_retained / retained)"]
    ZeroExtra --> SettleDeposit
    SettleDeposit --> Prep["Complete Vehicle Preparation Cleaning Tasks"]
    Prep --> ReleaseVeh["Release Vehicle & Close Rental -> Eligible for AutoArchive"]
    ReleaseVeh --> Done(["Completed & Archived"])
```
