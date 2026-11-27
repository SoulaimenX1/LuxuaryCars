# ERD — Vehicle Availability, Unavailability Blocks & Maintenance

- **Domain Functionality:** Availability & Predictive Fleet Maintenance
- **Tables Covered (3):** [`vehicle_unavailability`](../DATA_DICTIONARY.md#table-vehicle_unavailability), [`vehicle_unavailability_audit`](../DATA_DICTIONARY.md#table-vehicle_unavailability_audit), [`vehicle_maintenance_logs`](../DATA_DICTIONARY.md#table-vehicle_maintenance_logs)
- **Rendered SVG Preview:** [`04_AVAILABILITY_AND_MAINTENANCE.svg`](04_AVAILABILITY_AND_MAINTENANCE.svg) · **Editable Mermaid Source:** [`04_AVAILABILITY_AND_MAINTENANCE.mmd`](04_AVAILABILITY_AND_MAINTENANCE.mmd)

```mermaid
erDiagram
    incident_vehicle_actions {
        uuid id PK
        uuid incident_id FK
        uuid vehicle_id FK
        uuid unavailability_id FK
    }
    users {
        uuid id PK
    }
    vehicle_maintenance_logs {
        uuid id PK
        uuid vehicle_id FK
        varchar reason
        timestamptz started_at
        uuid started_by FK
        timestamptz ended_at
        uuid ended_by FK
        boolean repairs_confirmed
        boolean safety_checks_confirmed
        text notes
        text completion_notes
    }
    vehicle_preparations {
        uuid id PK
        uuid vehicle_id FK
        uuid return_id FK
        uuid rental_id FK
    }
    vehicle_unavailability {
        uuid id PK
        uuid vehicle_id FK
        timestamptz starts_at
        timestamptz ends_at
        tstzrange period
        unavailability_reason reason
        text notes
        uuid created_by FK
        timestamptz created_at
    }
    vehicle_unavailability_audit {
        uuid id PK
        uuid unavailability_id
        uuid vehicle_id
        timestamptz starts_at
        timestamptz ends_at
        unavailability_reason reason
        text notes
        uuid created_by
        timestamptz created_at
        timestamptz released_at
        uuid released_by
        text release_reason
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        uuid home_location_id FK
        uuid current_location_id FK
    }
    users ||--o{ vehicle_maintenance_logs : "ended_by"
    users ||--o{ vehicle_maintenance_logs : "started_by"
    users ||--o{ vehicle_unavailability : "created_by"
    vehicle_unavailability ||--o{ incident_vehicle_actions : "unavailability_id"
    vehicle_unavailability ||--o{ vehicle_preparations : "preparation_unavailability_id"
    vehicles ||--o{ vehicle_maintenance_logs : "vehicle_id"
    vehicles ||--o{ vehicle_unavailability : "vehicle_id"
```
