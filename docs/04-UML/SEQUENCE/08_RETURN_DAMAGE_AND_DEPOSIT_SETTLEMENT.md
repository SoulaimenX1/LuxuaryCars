# Sequence Diagram — Vehicle Return, Damage Assessment, Preparation & Deposit Settlement

Physical return checklist, fee calculation from `rental_fee_policy`, damage photo upload, partial/full security deposit settlement, cleaning turnaround gating (`vehicle_preparations`), and final closure.

- **Rendered SVG Preview:** [`08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.svg`](08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.svg)
- **Editable Mermaid Source:** [`08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.mmd`](08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor S as Staff / Admin
    participant Ret as ReturnsController & ReturnsService
    participant Fin as FinanceService
    participant DB as PostgreSQL (vehicle_returns, return_damages, additional_charges, security_deposits, vehicle_preparations)

    S->>Ret: POST /returns/admin/:rentalId/return (endMileage, fuelLevel, damages[])
    Ret->>DB: BEGIN TX -> Compute late/fuel/km surcharges via rental_fee_policy
    Ret->>DB: INSERT vehicle_returns, return_inspections, return_damages & additional_charges
    Ret->>DB: INSERT vehicle_preparations (blocks vehicle release until detailing finished)
    Ret->>DB: UPDATE rentals SET status='returned'

    opt Upload Damage Photographic Evidence
        S->>Ret: POST /returns/admin/damages/:damageId/photo
        Ret->>DB: Save binary/metadata into return_evidence
    end

    S->>Fin: POST /finance/admin/:rentalId/deposit/settle (refundAmount, retainedAmount)
    Fin->>DB: Update security_deposits (released / partially_retained / retained) & record append-only refund payment

    S->>Ret: POST /returns/admin/:rentalId/preparation/release
    Ret->>DB: Complete preparation_cleaning_tasks & unlock vehicle availability
    S->>Ret: POST /returns/admin/:rentalId/close
    Ret->>DB: Finalize rental (status='closed') & reservation (completed -> eligible for AutoArchive)
```
