# Sequence Diagram — Fleet Maintenance, Unavailability Blocks & Predictive Alerts

Creation of `vehicle_unavailability` windows guarded by mutual exclusion triggers, maintenance execution lifecycle, and predictive intelligence records.

- **Rendered SVG Preview:** [`09_MAINTENANCE_OPERATIONS.svg`](09_MAINTENANCE_OPERATIONS.svg)
- **Editable Mermaid Source:** [`09_MAINTENANCE_OPERATIONS.mmd`](09_MAINTENANCE_OPERATIONS.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin (MFA Elevated)
    participant Dash as DashboardController / FleetMaintenanceIntelligenceService
    participant Veh as VehiclesController / VehiclesService
    participant ResAdm as ReservationsAdminController
    participant DB as PostgreSQL (vehicles, vehicle_unavailability, vehicle_maintenance_logs)

    A->>Dash: GET /dashboard/admin/maintenance/overview
    Dash->>DB: Analyze vehicle odometer, age, incident history & upcoming reservations
    Dash-->>A: Maintenance alerts & affected booking references

    alt Block Dates on Calendar Only
        A->>ResAdm: POST /reservations/admin/unavailability (startsAt, endsAt, reason)
        ResAdm->>DB: trg_unavailability_vs_reservations rejects overlap with confirmed bookings (409)
        ResAdm->>DB: INSERT vehicle_unavailability + vehicle_unavailability_audit
    else Put Physical Vehicle Into Maintenance
        A->>Veh: POST /vehicles/:id/maintenance/start
        Veh->>DB: Set vehicle.status = 'maintenance' & insert vehicle_maintenance_logs
        Note over A,Veh: Vehicle remains hidden from public catalog & blocked from new bookings
        A->>Veh: POST /vehicles/:id/maintenance/finish
        Veh->>DB: Complete log cost/notes & restore vehicle.status = 'active'
    end
```
