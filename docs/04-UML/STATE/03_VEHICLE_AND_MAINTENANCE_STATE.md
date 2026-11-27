# State Diagram — Vehicle Operational & Preparation States

Lifecycle covering `vehicle_status` (`active`, `maintenance`, `retired`, `inactive`) plus post-return turnaround.

- **Rendered SVG Preview:** [`03_VEHICLE_AND_MAINTENANCE_STATE.svg`](03_VEHICLE_AND_MAINTENANCE_STATE.svg)
- **Editable Mermaid Source:** [`03_VEHICLE_AND_MAINTENANCE_STATE.mmd`](03_VEHICLE_AND_MAINTENANCE_STATE.mmd)

```mermaid
stateDiagram-v2
    [*] --> active : Vehicle onboarded & assigned
    active --> maintenance : Admin starts maintenance window
    active --> inactive : Temporarily unlisted from showroom
    active --> retired : Decommissioned from fleet

    maintenance --> active : Maintenance finished & cleared
    inactive --> active : Re-enabled for booking
    inactive --> retired : Decommissioned

    note right of active
        Active vehicle bookings are additionally gated by:
        1. vehicle_unavailability intervals
        2. Pending vehicle_preparations turnaround hold
        3. Confirmed / active_rental booking ranges
    end note
```
