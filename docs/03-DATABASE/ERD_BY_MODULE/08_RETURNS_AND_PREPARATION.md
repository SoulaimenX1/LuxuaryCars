# ERD — Vehicle Returns, Damage Inspection & Preparation

- **Domain Functionality:** Returns Processing & Vehicle Preparation
- **Tables Covered (9):** [`vehicle_returns`](../DATA_DICTIONARY.md#table-vehicle_returns), [`return_inspections`](../DATA_DICTIONARY.md#table-return_inspections), [`return_damages`](../DATA_DICTIONARY.md#table-return_damages), [`return_events`](../DATA_DICTIONARY.md#table-return_events), [`return_evidence`](../DATA_DICTIONARY.md#table-return_evidence), [`vehicle_preparations`](../DATA_DICTIONARY.md#table-vehicle_preparations), [`preparation_cleaning_tasks`](../DATA_DICTIONARY.md#table-preparation_cleaning_tasks), [`preparation_events`](../DATA_DICTIONARY.md#table-preparation_events), [`preparation_evidence`](../DATA_DICTIONARY.md#table-preparation_evidence)
- **Rendered SVG Preview:** [`08_RETURNS_AND_PREPARATION.svg`](08_RETURNS_AND_PREPARATION.svg) · **Editable Mermaid Source:** [`08_RETURNS_AND_PREPARATION.mmd`](08_RETURNS_AND_PREPARATION.mmd)

```mermaid
erDiagram
    collection_requests {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    incident_damages {
        uuid id PK
        uuid incident_id FK
        uuid reference_inspection_id FK
        uuid reviewed_by FK
    }
    incidents {
        uuid id PK
        uuid vehicle_id FK
        uuid rental_id FK
        uuid reservation_id FK
    }
    inspections {
        uuid id PK
        uuid rental_id FK,UK
        uuid performed_by FK
        uuid transport_mission_id FK
    }
    preparation_cleaning_tasks {
        uuid id PK
        uuid preparation_id FK,UK
        varchar task_key UK
        boolean completed
        boolean required
        text notes
        jsonb photos
        uuid completed_by FK
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }
    preparation_events {
        uuid id PK
        uuid preparation_id FK,UK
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
    preparation_evidence {
        uuid id PK
        uuid preparation_id FK
        varchar stage
        varchar kind
        text storage_path
        text caption
        uuid uploaded_by FK
        timestamptz created_at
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
        varchar vehicle_zone
        text description
        varchar severity
        boolean pre_existing
        uuid reference_inspection_id FK
        uuid incident_id FK
        uuid incident_damage_id FK
        text photo_path
        jsonb evidence
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
    }
    return_events {
        uuid id PK
        uuid return_id FK,UK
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
    return_evidence {
        uuid id PK
        uuid return_id FK
        uuid inspection_id FK
        varchar kind
        text storage_path
        text caption
        uuid uploaded_by FK
        timestamptz created_at
    }
    return_inspections {
        uuid id PK
        uuid return_id FK,UK
        uuid rental_id FK
        uuid inspection_id FK
        integer mileage_km
        smallint fuel_level_pct
        condition_rating exterior_condition
        condition_rating interior_condition
        condition_rating tires_condition
        condition_rating glass_condition
        boolean mechanical_warnings
        text mechanical_notes
        condition_rating cleanliness
        boolean accessories_ok
        text accessories_notes
        boolean keys_returned
        smallint keys_count
        jsonb photos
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
    vehicle_preparations {
        uuid id PK
        varchar reference UK
        uuid vehicle_id FK
        uuid return_id FK
        uuid rental_id FK
        uuid reservation_id FK
        uuid return_inspection_id FK
        uuid preparation_unavailability_id FK
        varchar status
        uuid cleaning_assigned_to FK
        timestamptz cleaning_started_at
        timestamptz cleaning_completed_at
        boolean cleaning_completed
        boolean maintenance_required
        boolean maintenance_completed
        uuid quality_checked_by FK
        timestamptz quality_checked_at
        boolean quality_approved
    }
    vehicle_returns {
        uuid id PK
        varchar reference UK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid customer_id FK
        varchar scenario
        uuid collection_id FK
        uuid collection_mission_id FK
        timestamptz scheduled_return_at
        timestamptz actual_return_at
        uuid return_location_id FK
        jsonb return_address
        uuid responsible_employee_id FK
        varchar status
        uuid inspection_id FK
        jsonb condition_comparison
        boolean new_damage_found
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
    collection_requests ||--o{ vehicle_returns : "collection_id"
    incident_damages ||--o{ return_damages : "incident_damage_id"
    incidents ||--o{ return_damages : "incident_id"
    incidents ||--o{ vehicle_returns : "incident_id"
    inspections ||--o{ return_damages : "reference_inspection_id"
    inspections ||--o{ return_evidence : "inspection_id"
    inspections ||--o{ return_inspections : "inspection_id"
    inspections ||--o{ vehicle_returns : "inspection_id"
    rental_locations ||--o{ vehicle_preparations : "location_id"
    rental_locations ||--o{ vehicle_returns : "return_location_id"
    rentals ||--o{ return_inspections : "rental_id"
    rentals ||--o{ vehicle_preparations : "rental_id"
    rentals ||--o{ vehicle_returns : "rental_id"
    reservations ||--o{ vehicle_preparations : "reservation_id"
    reservations ||--o{ vehicle_returns : "reservation_id"
    return_inspections ||--o{ vehicle_preparations : "return_inspection_id"
    transport_missions ||--o{ vehicle_returns : "collection_mission_id"
    users ||--o{ preparation_cleaning_tasks : "completed_by"
    users ||--o{ preparation_events : "actor_id"
    users ||--o{ preparation_evidence : "uploaded_by"
    users ||--o{ return_damages : "reviewed_by"
    users ||--o{ return_events : "actor_id"
    users ||--o{ return_evidence : "uploaded_by"
    users ||--o{ return_inspections : "submitted_by"
    users ||--o{ vehicle_preparations : "cleaning_assigned_to"
    users ||--o{ vehicle_preparations : "created_by"
    users ||--o{ vehicle_preparations : "quality_checked_by"
    users ||--o{ vehicle_preparations : "reintegrated_by"
    users ||--o{ vehicle_returns : "closed_by"
    users ||--o{ vehicle_returns : "created_by"
    users ||--o{ vehicle_returns : "customer_id"
    users ||--o{ vehicle_returns : "decided_by"
    users ||--o{ vehicle_returns : "responsible_employee_id"
    users ||--o{ vehicle_returns : "validated_by"
    vehicle_preparations ||--o{ preparation_cleaning_tasks : "preparation_id"
    vehicle_preparations ||--o{ preparation_events : "preparation_id"
    vehicle_preparations ||--o{ preparation_evidence : "preparation_id"
    vehicle_preparations ||--o{ vehicle_preparations : "superseded_by_id"
    vehicle_returns ||--o{ return_damages : "return_id"
    vehicle_returns ||--o{ return_events : "return_id"
    vehicle_returns ||--o{ return_evidence : "return_id"
    vehicle_returns ||--o{ vehicle_preparations : "return_id"
    vehicle_returns ||--o| return_inspections : "return_id"
    vehicle_unavailability ||--o{ vehicle_preparations : "preparation_unavailability_id"
    vehicles ||--o{ vehicle_preparations : "vehicle_id"
    vehicles ||--o{ vehicle_returns : "vehicle_id"
```
