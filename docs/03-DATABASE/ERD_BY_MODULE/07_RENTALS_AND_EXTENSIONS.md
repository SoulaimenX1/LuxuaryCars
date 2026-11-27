# ERD — Rentals, Handover Inspections & Extensions

- **Domain Functionality:** Active Rentals & Duration Extensions
- **Tables Covered (8):** [`rentals`](../DATA_DICTIONARY.md#table-rentals), [`rental_extensions`](../DATA_DICTIONARY.md#table-rental_extensions), [`rental_extension_requests`](../DATA_DICTIONARY.md#table-rental_extension_requests), [`rental_extension_request_events`](../DATA_DICTIONARY.md#table-rental_extension_request_events), [`rental_fee_policy`](../DATA_DICTIONARY.md#table-rental_fee_policy), [`inspections`](../DATA_DICTIONARY.md#table-inspections), [`inspection_photos`](../DATA_DICTIONARY.md#table-inspection_photos), [`inspection_damages`](../DATA_DICTIONARY.md#table-inspection_damages)
- **Rendered SVG Preview:** [`07_RENTALS_AND_EXTENSIONS.svg`](07_RENTALS_AND_EXTENSIONS.svg) · **Editable Mermaid Source:** [`07_RENTALS_AND_EXTENSIONS.mmd`](07_RENTALS_AND_EXTENSIONS.mmd)

```mermaid
erDiagram
    additional_charges {
        uuid id PK
        uuid rental_id FK
        uuid inspection_damage_id FK
        uuid created_by FK
    }
    collection_requests {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    credit_notes {
        uuid id PK
        uuid invoice_id FK
        uuid rental_id FK
        uuid document_id FK
    }
    customer_handovers {
        uuid id PK
        uuid reservation_id FK
        uuid rental_id FK
        uuid mission_id FK
    }
    documents {
        uuid id PK
        uuid rental_id FK
        uuid invoice_id FK
        uuid generated_by FK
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
    inspection_damages {
        uuid id PK
        uuid inspection_id FK
        varchar vehicle_zone
        text description
        damage_severity severity
        numeric estimated_repair_cost
        text photo_path
    }
    inspection_photos {
        uuid id PK
        uuid inspection_id FK
        text photo_path UK
        timestamptz created_at
    }
    inspections {
        uuid id PK
        uuid rental_id FK,UK
        inspection_type type UK
        timestamptz performed_at
        uuid performed_by FK
        integer mileage_km
        smallint fuel_level_pct
        condition_rating overall_condition
        text notes
        uuid transport_mission_id FK
    }
    invoices {
        uuid id PK
        uuid rental_id FK
        uuid issued_by FK
    }
    operational_delays {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid handover_id FK
    }
    payments {
        uuid id PK
        uuid rental_id FK
        uuid recorded_by FK
        uuid reservation_id FK
    }
    rental_extension_request_events {
        uuid id PK
        uuid request_id FK
        uuid rental_id FK
        varchar from_status
        varchar to_status
        uuid actor_id FK
        varchar message
        timestamptz created_at
    }
    rental_extension_requests {
        uuid id PK
        uuid rental_id FK
        uuid requested_by FK
        varchar requested_date
        varchar requested_time
        timestamptz requested_return_at
        varchar reason
        varchar status
        uuid decided_by FK
        timestamptz decided_at
        varchar decision_reason
        uuid extension_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    rental_extensions {
        uuid id PK
        uuid rental_id FK
        timestamptz old_return_at
        timestamptz new_return_at
        numeric old_total_amount
        numeric new_total_amount
        numeric additional_amount
        uuid extended_by FK
        varchar reason
        timestamptz created_at
    }
    rental_fee_policy {
        smallint id PK
        numeric late_fee_per_day
        numeric fuel_fee_per_percent
        integer mileage_allowance_per_day
        numeric excess_mileage_fee
        timestamptz updated_at
    }
    rentals {
        uuid id PK
        varchar contract_number UK
        uuid reservation_id FK,UK
        rental_status status
        timestamptz started_at
        timestamptz expected_return_at
        timestamptz returned_at
        timestamptz closed_at
        uuid opened_by FK
        uuid closed_by FK
        text notes
        timestamptz created_at
        timestamptz updated_at
        jsonb return_fee_policy_snapshot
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
    return_evidence {
        uuid id PK
        uuid return_id FK
        uuid inspection_id FK
        uuid uploaded_by FK
    }
    return_inspections {
        uuid id PK
        uuid return_id FK,UK
        uuid rental_id FK
        uuid inspection_id FK
    }
    security_deposits {
        uuid id PK
        uuid rental_id FK,UK
        uuid reservation_id FK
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
    vehicle_location_events {
        uuid id PK
        uuid vehicle_id FK
        uuid from_location_id FK
        uuid to_location_id FK
    }
    vehicle_preparations {
        uuid id PK
        uuid vehicle_id FK
        uuid return_id FK
        uuid rental_id FK
    }
    vehicle_returns {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    vehicle_reviews {
        uuid id PK
        uuid customer_id FK
        uuid rental_id FK,UK
        uuid vehicle_id FK
    }
    inspection_damages ||--o{ additional_charges : "inspection_damage_id"
    inspections ||--o{ incident_damages : "reference_inspection_id"
    inspections ||--o{ inspection_damages : "inspection_id"
    inspections ||--o{ inspection_photos : "inspection_id"
    inspections ||--o{ return_damages : "reference_inspection_id"
    inspections ||--o{ return_evidence : "inspection_id"
    inspections ||--o{ return_inspections : "inspection_id"
    inspections ||--o{ vehicle_returns : "inspection_id"
    rental_extension_requests ||--o{ rental_extension_request_events : "request_id"
    rental_extensions ||--o{ rental_extension_requests : "extension_id"
    rentals ||--o{ additional_charges : "rental_id"
    rentals ||--o{ collection_requests : "rental_id"
    rentals ||--o{ credit_notes : "rental_id"
    rentals ||--o{ customer_handovers : "rental_id"
    rentals ||--o{ documents : "rental_id"
    rentals ||--o{ incidents : "rental_id"
    rentals ||--o{ inspections : "rental_id"
    rentals ||--o{ invoices : "rental_id"
    rentals ||--o{ operational_delays : "rental_id"
    rentals ||--o{ payments : "rental_id"
    rentals ||--o{ rental_extension_request_events : "rental_id"
    rentals ||--o{ rental_extension_requests : "rental_id"
    rentals ||--o{ rental_extensions : "rental_id"
    rentals ||--o{ return_inspections : "rental_id"
    rentals ||--o{ vehicle_location_events : "rental_id"
    rentals ||--o{ vehicle_preparations : "rental_id"
    rentals ||--o{ vehicle_returns : "rental_id"
    rentals ||--o| security_deposits : "rental_id"
    rentals ||--o| vehicle_reviews : "rental_id"
    reservations ||--o| rentals : "reservation_id"
    transport_missions ||--o{ inspections : "transport_mission_id"
    users ||--o{ inspections : "performed_by"
    users ||--o{ rental_extension_request_events : "actor_id"
    users ||--o{ rental_extension_requests : "decided_by"
    users ||--o{ rental_extension_requests : "requested_by"
    users ||--o{ rental_extensions : "extended_by"
    users ||--o{ rentals : "closed_by"
    users ||--o{ rentals : "opened_by"
```
