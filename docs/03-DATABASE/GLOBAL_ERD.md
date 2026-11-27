# Global Entity-Relationship Diagram (LUXUAR Core Model)

Readable global ER overview illustrating the **32 primary backbone tables** linking Identity/Security, Fleet Catalog, Availability, Locations, Reservations, Rentals/Returns, Maintenance, Finance, and Notifications.

> **Rendered Preview:** [`global-erd.svg`](global-erd.svg) · **Editable Source:** [`global-erd.mmd`](global-erd.mmd) · **Full 92-Table Dictionaries & Domain ERDs:** [DATA_DICTIONARY.md](DATA_DICTIONARY.md) & [ERD_BY_MODULE/](ERD_BY_MODULE/)

```mermaid
erDiagram
    additional_charges {
        uuid id PK
        uuid rental_id FK
        charge_type type
        varchar description
        numeric amount
        uuid inspection_damage_id FK
        uuid created_by FK
    }
    admin_mfa_elevations {
        uuid id PK
        uuid user_id FK
        uuid session_id
        varchar method
        text credential_id
        timestamptz granted_at
        timestamptz expires_at
    }
    audit_logs {
        bigint id PK
        uuid actor_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb old_values
        jsonb new_values
    }
    brands {
        uuid id PK
        varchar name UK
        varchar logo_url
    }
    categories {
        uuid id PK
        varchar name UK
        text description
    }
    customer_email_outbox {
        uuid id PK
        uuid customer_id FK
        varchar subject
        text message
        varchar status
        timestamptz created_at
        timestamptz sent_at
    }
    customer_profiles {
        uuid user_id PK,FK
        date date_of_birth
        varchar address_line
        varchar city
        varchar postal_code
        char country
        varchar license_number UK
    }
    delivery_quotes {
        uuid id PK
        uuid created_for FK
        uuid vehicle_id FK
        timestamptz pickup_at
        timestamptz return_at
        uuid zone_id FK
        varchar pickup_method
    }
    documents {
        uuid id PK
        uuid rental_id FK
        uuid invoice_id FK
        document_type type
        varchar file_name
        text storage_path UK
        varchar mime_type
    }
    inspections {
        uuid id PK
        uuid rental_id FK,UK
        inspection_type type UK
        timestamptz performed_at
        uuid performed_by FK
        integer mileage_km
        smallint fuel_level_pct
    }
    invoices {
        uuid id PK
        varchar invoice_number UK
        uuid rental_id FK
        invoice_status status
        char currency
        numeric subtotal
        numeric tax_rate
    }
    passkey_credentials {
        uuid id PK
        uuid user_id FK
        text credential_id UK
        bytea public_key
        bigint counter
        varchar device_type
        boolean backed_up
    }
    payments {
        uuid id PK
        uuid rental_id FK
        payment_type type
        payment_method method
        numeric amount
        char currency
        timestamptz paid_at
    }
    platform_settings {
        varchar key PK
        text value
        varchar category
        text description
        uuid updated_by FK
        timestamptz updated_at
    }
    premium_extras {
        uuid id PK
        varchar code UK
        varchar name
        varchar description
        varchar category
        varchar pricing
        numeric amount
    }
    premium_promotions {
        varchar code PK
        smallint percentage
        timestamptz starts_at
        timestamptz expires_at
        integer max_uses
        integer uses
        boolean enabled
    }
    rental_extensions {
        uuid id PK
        uuid rental_id FK
        timestamptz old_return_at
        timestamptz new_return_at
        numeric old_total_amount
        numeric new_total_amount
        numeric additional_amount
    }
    rental_locations {
        uuid id PK
        varchar code UK
        varchar name
        varchar category
        varchar city
        varchar country
        varchar address
    }
    rentals {
        uuid id PK
        varchar contract_number UK
        uuid reservation_id FK,UK
        rental_status status
        timestamptz started_at
        timestamptz expected_return_at
        timestamptz returned_at
    }
    reservation_extras {
        uuid reservation_id PK,FK
        uuid extra_id PK,FK
        varchar name_snapshot
        numeric amount_snapshot
        varchar pricing_snapshot
        numeric unit_price_snapshot
    }
    reservations {
        uuid id PK
        varchar reservation_number UK
        uuid customer_id FK
        uuid vehicle_id FK
        timestamptz pickup_at
        timestamptz return_at
        tstzrange period
    }
    return_damages {
        uuid id PK
        uuid return_id FK
        varchar vehicle_zone
        text description
        varchar severity
        boolean pre_existing
        uuid reference_inspection_id FK
    }
    security_deposits {
        uuid id PK
        uuid rental_id FK,UK
        numeric amount
        deposit_status status
        numeric retained_amount
        text retention_reason
        timestamptz held_at
    }
    user_notifications {
        uuid id PK
        uuid recipient_id FK,UK
        varchar category
        varchar priority
        varchar title
        text message
        varchar entity_type
    }
    users {
        uuid id PK
        citext email UK
        text password_hash
        user_role role
        account_status status
        varchar first_name
        varchar last_name
    }
    vehicle_images {
        uuid id PK
        uuid vehicle_id FK
        text storage_path
        varchar alt_text
        boolean is_primary
        smallint sort_order
        timestamptz created_at
    }
    vehicle_maintenance_logs {
        uuid id PK
        uuid vehicle_id FK
        varchar reason
        timestamptz started_at
        uuid started_by FK
        timestamptz ended_at
        uuid ended_by FK
    }
    vehicle_models {
        uuid id PK
        uuid brand_id FK,UK
        uuid category_id FK
        varchar name UK
    }
    vehicle_preparations {
        uuid id PK
        varchar reference UK
        uuid vehicle_id FK
        uuid return_id FK
        uuid rental_id FK
        uuid reservation_id FK
        uuid return_inspection_id FK
    }
    vehicle_returns {
        uuid id PK
        varchar reference UK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid customer_id FK
        varchar scenario
    }
    vehicle_unavailability {
        uuid id PK
        uuid vehicle_id FK
        timestamptz starts_at
        timestamptz ends_at
        tstzrange period
        unavailability_reason reason
        text notes
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        smallint manufacture_year
        varchar license_plate UK
        char vin UK
        varchar color
        transmission_type transmission
    }
    brands ||--o{ vehicle_models : "brand_id"
    categories ||--o{ vehicle_models : "category_id"
    customer_profiles ||--o{ reservations : "customer_id"
    documents ||--o{ documents : "supersedes_id"
    inspections ||--o{ return_damages : "reference_inspection_id"
    inspections ||--o{ vehicle_returns : "inspection_id"
    invoices ||--o{ documents : "invoice_id"
    premium_extras ||--o{ reservation_extras : "extra_id"
    rental_locations ||--o{ vehicle_preparations : "location_id"
    rental_locations ||--o{ vehicle_returns : "return_location_id"
    rental_locations ||--o{ vehicles : "current_location_id"
    rental_locations ||--o{ vehicles : "home_location_id"
    rentals ||--o{ additional_charges : "rental_id"
    rentals ||--o{ documents : "rental_id"
    rentals ||--o{ inspections : "rental_id"
    rentals ||--o{ invoices : "rental_id"
    rentals ||--o{ payments : "rental_id"
    rentals ||--o{ rental_extensions : "rental_id"
    rentals ||--o{ vehicle_preparations : "rental_id"
    rentals ||--o{ vehicle_returns : "rental_id"
    rentals ||--o| security_deposits : "rental_id"
    reservations ||--o{ delivery_quotes : "accepted_reservation_id"
    reservations ||--o{ payments : "reservation_id"
    reservations ||--o{ reservation_extras : "reservation_id"
    reservations ||--o{ security_deposits : "reservation_id"
    reservations ||--o{ vehicle_preparations : "reservation_id"
    reservations ||--o{ vehicle_returns : "reservation_id"
    reservations ||--o| rentals : "reservation_id"
    user_notifications ||--o{ customer_email_outbox : "notification_id"
    users ||--o{ additional_charges : "created_by"
    users ||--o{ admin_mfa_elevations : "user_id"
    users ||--o{ audit_logs : "actor_id"
    users ||--o{ customer_email_outbox : "customer_id"
    users ||--o{ customer_profiles : "license_verified_by"
    users ||--o{ delivery_quotes : "created_for"
    users ||--o{ documents : "generated_by"
    users ||--o{ documents : "revoked_by"
    users ||--o{ documents : "signed_by"
    users ||--o{ inspections : "performed_by"
    users ||--o{ invoices : "issued_by"
    users ||--o{ passkey_credentials : "user_id"
    users ||--o{ payments : "recorded_by"
    users ||--o{ platform_settings : "updated_by"
    users ||--o{ rental_extensions : "extended_by"
    users ||--o{ rentals : "closed_by"
    users ||--o{ rentals : "opened_by"
    users ||--o{ reservations : "archived_by"
    users ||--o{ reservations : "decided_by"
    users ||--o{ reservations : "handover_by"
    users ||--o{ reservations : "return_confirmed_by"
    users ||--o{ return_damages : "reviewed_by"
    users ||--o{ user_notifications : "recipient_id"
    users ||--o{ vehicle_maintenance_logs : "ended_by"
    users ||--o{ vehicle_maintenance_logs : "started_by"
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
    users ||--o{ vehicle_unavailability : "created_by"
    users ||--o| customer_profiles : "user_id"
    vehicle_models ||--o{ vehicles : "model_id"
    vehicle_preparations ||--o{ vehicle_preparations : "superseded_by_id"
    vehicle_returns ||--o{ return_damages : "return_id"
    vehicle_returns ||--o{ vehicle_preparations : "return_id"
    vehicle_unavailability ||--o{ vehicle_preparations : "preparation_unavailability_id"
    vehicles ||--o{ delivery_quotes : "vehicle_id"
    vehicles ||--o{ reservations : "vehicle_id"
    vehicles ||--o{ vehicle_images : "vehicle_id"
    vehicles ||--o{ vehicle_maintenance_logs : "vehicle_id"
    vehicles ||--o{ vehicle_preparations : "vehicle_id"
    vehicles ||--o{ vehicle_returns : "vehicle_id"
    vehicles ||--o{ vehicle_unavailability : "vehicle_id"
```
