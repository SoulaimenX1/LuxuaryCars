# ERD — Reservations, Check-In Credentials, Quotes & Extras

- **Domain Functionality:** Reservations, Quotes & Premium Experience
- **Tables Covered (10):** [`reservations`](../DATA_DICTIONARY.md#table-reservations), [`reservation_preferences`](../DATA_DICTIONARY.md#table-reservation_preferences), [`reservation_service_points`](../DATA_DICTIONARY.md#table-reservation_service_points), [`reservation_service_point_revisions`](../DATA_DICTIONARY.md#table-reservation_service_point_revisions), [`reservation_checkin_credentials`](../DATA_DICTIONARY.md#table-reservation_checkin_credentials), [`premium_extras`](../DATA_DICTIONARY.md#table-premium_extras), [`premium_promotions`](../DATA_DICTIONARY.md#table-premium_promotions), [`reservation_extras`](../DATA_DICTIONARY.md#table-reservation_extras), [`delivery_quotes`](../DATA_DICTIONARY.md#table-delivery_quotes), [`delivery_pricing_rules`](../DATA_DICTIONARY.md#table-delivery_pricing_rules)
- **Rendered SVG Preview:** [`05_RESERVATIONS_AND_PRICING.svg`](05_RESERVATIONS_AND_PRICING.svg) · **Editable Mermaid Source:** [`05_RESERVATIONS_AND_PRICING.mmd`](05_RESERVATIONS_AND_PRICING.mmd)

```mermaid
erDiagram
    collection_requests {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    customer_handovers {
        uuid id PK
        uuid reservation_id FK
        uuid rental_id FK
        uuid mission_id FK
    }
    customer_profiles {
        uuid user_id PK,FK
        uuid license_verified_by FK
    }
    delay_reschedules {
        uuid id PK
        uuid delay_id FK
        uuid mission_id FK
        uuid reservation_id FK
    }
    delivery_pricing_rules {
        uuid id PK
        uuid zone_id FK
        varchar service_type
        varchar fee_mode
        numeric fixed_fee
        char currency
        numeric minimum_fee
        jsonb modifiers
        varchar status
        timestamptz effective_from
        timestamptz effective_to
        varchar notes
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    delivery_quotes {
        uuid id PK
        uuid created_for FK
        uuid vehicle_id FK
        timestamptz pickup_at
        timestamptz return_at
        uuid zone_id FK
        varchar pickup_method
        varchar dropoff_method
        jsonb pickup_point
        jsonb dropoff_point
        jsonb breakdown
        integer policy_version
        varchar status
        timestamptz calculated_at
        timestamptz expires_at
        uuid accepted_reservation_id FK
        timestamptz created_at
    }
    incidents {
        uuid id PK
        uuid vehicle_id FK
        uuid rental_id FK
        uuid reservation_id FK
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
    premium_extras {
        uuid id PK
        varchar code UK
        varchar name
        varchar description
        varchar category
        varchar pricing
        numeric amount
        boolean enabled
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
    rental_locations {
        uuid id PK
    }
    rentals {
        uuid id PK
        uuid reservation_id FK,UK
        uuid opened_by FK
        uuid closed_by FK
    }
    reservation_checkin_credentials {
        uuid reservation_id PK,FK
        uuid customer_id FK
        uuid agency_id FK
        char code_hash
        timestamptz expires_at
        smallint failed_attempts
        timestamptz first_viewed_at
        timestamptz last_rotated_at
        timestamptz consumed_at
        timestamptz revoked_at
        timestamptz created_at
    }
    reservation_extras {
        uuid reservation_id PK,FK
        uuid extra_id PK,FK
        varchar name_snapshot
        numeric amount_snapshot
        varchar pricing_snapshot
        numeric unit_price_snapshot
    }
    reservation_preferences {
        uuid reservation_id PK,FK
        varchar pickup_method
        varchar delivery_address
        varchar delivery_status
        timestamptz checkin_at
        varchar checkin_notes
        uuid pickup_location_id FK
        uuid dropoff_location_id FK
        varchar pickup_location_snapshot
        varchar dropoff_location_snapshot
        varchar pickup_address
        varchar dropoff_address
    }
    reservation_service_point_revisions {
        uuid id PK
        uuid reservation_id FK,UK
        varchar direction FK,UK
        integer revision UK
        jsonb snapshot
        uuid changed_by FK
        varchar reason
        timestamptz created_at
    }
    reservation_service_points {
        uuid reservation_id PK,FK
        varchar direction PK
        varchar method
        uuid location_id FK
        jsonb address
        timestamptz scheduled_at
        date local_date
        time_without_time_zone local_time
        varchar timezone
        varchar meeting_instructions
        text entry_notes
        varchar canonical
        boolean frozen
        timestamptz created_at
        timestamptz updated_at
    }
    reservations {
        uuid id PK
        varchar reservation_number UK
        uuid customer_id FK
        uuid vehicle_id FK
        timestamptz pickup_at
        timestamptz return_at
        tstzrange period
        integer rental_days
        numeric daily_price
        numeric deposit_amount
        numeric total_amount
        reservation_status status
        text customer_notes
        uuid decided_by FK
        timestamptz decided_at
        text decision_reason
        timestamptz created_at
        timestamptz updated_at
    }
    security_deposits {
        uuid id PK
        uuid rental_id FK,UK
        uuid reservation_id FK
    }
    service_zones {
        uuid id PK
    }
    stripe_processed_events {
        uuid id PK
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
    vehicles {
        uuid id PK
        uuid model_id FK
        uuid home_location_id FK
        uuid current_location_id FK
    }
    customer_profiles ||--o{ reservations : "customer_id"
    premium_extras ||--o{ reservation_extras : "extra_id"
    rental_locations ||--o{ reservation_checkin_credentials : "agency_id"
    rental_locations ||--o{ reservation_preferences : "dropoff_location_id"
    rental_locations ||--o{ reservation_preferences : "pickup_location_id"
    rental_locations ||--o{ reservation_service_points : "location_id"
    reservation_service_points ||--o{ reservation_service_point_revisions : "direction"
    reservation_service_points ||--o{ reservation_service_point_revisions : "reservation_id"
    reservations ||--o{ collection_requests : "reservation_id"
    reservations ||--o{ customer_handovers : "reservation_id"
    reservations ||--o{ delay_reschedules : "reservation_id"
    reservations ||--o{ delivery_quotes : "accepted_reservation_id"
    reservations ||--o{ incidents : "reservation_id"
    reservations ||--o{ operational_delays : "reservation_id"
    reservations ||--o{ payments : "reservation_id"
    reservations ||--o{ reservation_extras : "reservation_id"
    reservations ||--o{ reservation_service_points : "reservation_id"
    reservations ||--o{ security_deposits : "reservation_id"
    reservations ||--o{ stripe_processed_events : "reservation_id"
    reservations ||--o{ transport_missions : "reservation_id"
    reservations ||--o{ vehicle_location_events : "reservation_id"
    reservations ||--o{ vehicle_preparations : "reservation_id"
    reservations ||--o{ vehicle_returns : "reservation_id"
    reservations ||--o{ vehicle_reviews : "reservation_id"
    reservations ||--o| rentals : "reservation_id"
    reservations ||--o| reservation_checkin_credentials : "reservation_id"
    reservations ||--o| reservation_preferences : "reservation_id"
    service_zones ||--o{ delivery_pricing_rules : "zone_id"
    service_zones ||--o{ delivery_quotes : "zone_id"
    users ||--o{ delivery_pricing_rules : "created_by"
    users ||--o{ delivery_quotes : "created_for"
    users ||--o{ reservation_checkin_credentials : "customer_id"
    users ||--o{ reservation_service_point_revisions : "changed_by"
    users ||--o{ reservations : "archived_by"
    users ||--o{ reservations : "decided_by"
    users ||--o{ reservations : "handover_by"
    users ||--o{ reservations : "return_confirmed_by"
    vehicles ||--o{ delivery_quotes : "vehicle_id"
    vehicles ||--o{ reservations : "vehicle_id"
```
