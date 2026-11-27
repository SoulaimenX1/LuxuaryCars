# ERD — Operational Incidents & Vehicle Actions

- **Domain Functionality:** Incident Tracking & Risk Mitigation
- **Tables Covered (5):** [`incidents`](../DATA_DICTIONARY.md#table-incidents), [`incident_damages`](../DATA_DICTIONARY.md#table-incident_damages), [`incident_events`](../DATA_DICTIONARY.md#table-incident_events), [`incident_evidence`](../DATA_DICTIONARY.md#table-incident_evidence), [`incident_vehicle_actions`](../DATA_DICTIONARY.md#table-incident_vehicle_actions)
- **Rendered SVG Preview:** [`09_INCIDENTS.svg`](09_INCIDENTS.svg) · **Editable Mermaid Source:** [`09_INCIDENTS.mmd`](09_INCIDENTS.mmd)

```mermaid
erDiagram
    incident_damages {
        uuid id PK
        uuid incident_id FK
        varchar vehicle_zone
        text description
        varchar severity
        boolean pre_existing
        uuid reference_inspection_id FK
        text repair_recommendation
        text resolution_notes
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
    }
    incident_events {
        uuid id PK
        uuid incident_id FK,UK
        integer seq UK
        varchar event_type
        varchar from_status
        varchar to_status
        uuid actor_id FK
        varchar actor_role
        text reason
        jsonb evidence
        timestamptz server_ts
    }
    incident_evidence {
        uuid id PK
        uuid incident_id FK
        varchar kind
        text storage_path
        text caption
        uuid uploaded_by FK
        timestamptz created_at
    }
    incident_vehicle_actions {
        uuid id PK
        uuid incident_id FK
        uuid vehicle_id FK
        varchar action
        uuid unavailability_id FK
        text reason
        uuid actor_id FK
        timestamptz created_at
    }
    incidents {
        uuid id PK
        varchar reference UK
        uuid vehicle_id FK
        varchar incident_type
        varchar severity
        varchar status
        uuid rental_id FK
        uuid reservation_id FK
        uuid mission_id FK
        varchar location_kind
        uuid location_id FK
        jsonb incident_address
        text description
        timestamptz occurred_at
        uuid reported_by FK
        varchar reporter_role
        varchar request_fingerprint
        text decision_notes
    }
    inspections {
        uuid id PK
        uuid rental_id FK,UK
        uuid performed_by FK
        uuid transport_mission_id FK
    }
    mission_reassignments {
        uuid id PK
        uuid mission_id FK
        uuid original_driver_id FK
        uuid replacement_driver_id FK
    }
    rental_locations {
        uuid id PK
    }
    rentals {
        uuid id PK
        uuid reservation_id FK,UK
        uuid opened_by FK
        uuid closed_by FK
    }
    reservations {
        uuid id PK
        uuid customer_id FK
        uuid vehicle_id FK
        uuid decided_by FK
    }
    return_damages {
        uuid id PK
        uuid return_id FK
        uuid reference_inspection_id FK
        uuid incident_id FK
    }
    transport_missions {
        uuid id PK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid origin_location_id FK
    }
    users {
        uuid id PK
    }
    vehicle_returns {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    vehicle_unavailability {
        uuid id PK
        uuid vehicle_id FK
        uuid created_by FK
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        uuid home_location_id FK
        uuid current_location_id FK
    }
    incident_damages ||--o{ return_damages : "incident_damage_id"
    incidents ||--o{ incident_damages : "incident_id"
    incidents ||--o{ incident_events : "incident_id"
    incidents ||--o{ incident_evidence : "incident_id"
    incidents ||--o{ incident_vehicle_actions : "incident_id"
    incidents ||--o{ mission_reassignments : "incident_id"
    incidents ||--o{ return_damages : "incident_id"
    incidents ||--o{ vehicle_returns : "incident_id"
    inspections ||--o{ incident_damages : "reference_inspection_id"
    rental_locations ||--o{ incidents : "location_id"
    rentals ||--o{ incidents : "rental_id"
    reservations ||--o{ incidents : "reservation_id"
    transport_missions ||--o{ incidents : "mission_id"
    users ||--o{ incident_damages : "reviewed_by"
    users ||--o{ incident_events : "actor_id"
    users ||--o{ incident_evidence : "uploaded_by"
    users ||--o{ incident_vehicle_actions : "actor_id"
    users ||--o{ incidents : "closed_by"
    users ||--o{ incidents : "decided_by"
    users ||--o{ incidents : "reported_by"
    users ||--o{ incidents : "resolved_by"
    vehicle_unavailability ||--o{ incident_vehicle_actions : "unavailability_id"
    vehicles ||--o{ incident_vehicle_actions : "vehicle_id"
    vehicles ||--o{ incidents : "vehicle_id"
```
