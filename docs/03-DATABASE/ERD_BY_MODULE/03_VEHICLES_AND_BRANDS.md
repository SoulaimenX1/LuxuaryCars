# ERD — Vehicles, Brands, Categories, Models & Media

- **Domain Functionality:** Fleet Catalog & Reviews
- **Tables Covered (9):** [`brands`](../DATA_DICTIONARY.md#table-brands), [`categories`](../DATA_DICTIONARY.md#table-categories), [`vehicle_models`](../DATA_DICTIONARY.md#table-vehicle_models), [`vehicles`](../DATA_DICTIONARY.md#table-vehicles), [`vehicle_images`](../DATA_DICTIONARY.md#table-vehicle_images), [`vehicle_reviews`](../DATA_DICTIONARY.md#table-vehicle_reviews), [`vehicle_editorial_reviews`](../DATA_DICTIONARY.md#table-vehicle_editorial_reviews), [`favorite_vehicles`](../DATA_DICTIONARY.md#table-favorite_vehicles), [`vehicle_location_events`](../DATA_DICTIONARY.md#table-vehicle_location_events)
- **Rendered SVG Preview:** [`03_VEHICLES_AND_BRANDS.svg`](03_VEHICLES_AND_BRANDS.svg) · **Editable Mermaid Source:** [`03_VEHICLES_AND_BRANDS.mmd`](03_VEHICLES_AND_BRANDS.mmd)

```mermaid
erDiagram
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
    delivery_quotes {
        uuid id PK
        uuid created_for FK
        uuid vehicle_id FK
        uuid zone_id FK
    }
    favorite_vehicles {
        uuid customer_id PK,FK
        uuid vehicle_id PK,FK
        timestamptz created_at
    }
    incident_vehicle_actions {
        uuid id PK
        uuid incident_id FK
        uuid vehicle_id FK
        uuid unavailability_id FK
    }
    incidents {
        uuid id PK
        uuid vehicle_id FK
        uuid rental_id FK
        uuid reservation_id FK
    }
    notifications {
        uuid id PK
        uuid vehicle_id FK
    }
    operational_delays {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid handover_id FK
    }
    relocation_requests {
        uuid id PK
        uuid vehicle_id FK
        uuid mission_id FK
        uuid origin_location_id FK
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
    transport_missions {
        uuid id PK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid origin_location_id FK
    }
    users {
        uuid id PK
    }
    vehicle_editorial_reviews {
        uuid id PK
        uuid vehicle_id FK,UK
        char language UK
        varchar headline
        text body
        varchar verdict
        varchar source
        smallint sort_order
        boolean is_published
        timestamptz created_at
        timestamptz updated_at
    }
    vehicle_images {
        uuid id PK
        uuid vehicle_id FK
        text storage_path
        varchar alt_text
        boolean is_primary
        smallint sort_order
        timestamptz created_at
        media_type media_type
        text poster_path
    }
    vehicle_location_events {
        uuid id PK
        uuid vehicle_id FK
        varchar event_kind
        timestamptz occurred_at
        uuid from_location_id FK
        uuid to_location_id FK
        jsonb from_address
        jsonb to_address
        uuid mission_id FK
        uuid reservation_id FK
        uuid rental_id FK
        uuid actor_id FK
        varchar source
        timestamptz verified_at
        text note
    }
    vehicle_maintenance_logs {
        uuid id PK
        uuid vehicle_id FK
        uuid started_by FK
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
        uuid vehicle_id FK
        uuid return_id FK
        uuid rental_id FK
    }
    vehicle_rental_locations {
        uuid vehicle_id PK,FK
        uuid location_id PK,FK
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
        smallint rating
        varchar title
        varchar comment
        timestamptz created_at
        uuid reservation_id FK
        smallint service_rating
        varchar service_comment
    }
    vehicle_unavailability {
        uuid id PK
        uuid vehicle_id FK
        uuid created_by FK
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        smallint manufacture_year
        varchar license_plate UK
        char vin UK
        varchar color
        transmission_type transmission
        fuel_type fuel_type
        smallint seats
        smallint power_hp
        numeric daily_price
        numeric security_deposit
        integer mileage_km
        text description
        vehicle_status status
        timestamptz created_at
        timestamptz updated_at
        varchar engine
    }
    brands ||--o{ vehicle_models : "brand_id"
    categories ||--o{ vehicle_models : "category_id"
    rental_locations ||--o{ vehicle_location_events : "from_location_id"
    rental_locations ||--o{ vehicle_location_events : "to_location_id"
    rental_locations ||--o{ vehicles : "current_location_id"
    rental_locations ||--o{ vehicles : "home_location_id"
    rentals ||--o{ vehicle_location_events : "rental_id"
    rentals ||--o| vehicle_reviews : "rental_id"
    reservations ||--o{ vehicle_location_events : "reservation_id"
    reservations ||--o{ vehicle_reviews : "reservation_id"
    transport_missions ||--o{ vehicle_location_events : "mission_id"
    users ||--o{ favorite_vehicles : "customer_id"
    users ||--o{ vehicle_location_events : "actor_id"
    users ||--o{ vehicle_reviews : "customer_id"
    vehicle_models ||--o{ vehicles : "model_id"
    vehicles ||--o{ collection_requests : "vehicle_id"
    vehicles ||--o{ customer_handovers : "vehicle_id"
    vehicles ||--o{ delivery_quotes : "vehicle_id"
    vehicles ||--o{ favorite_vehicles : "vehicle_id"
    vehicles ||--o{ incident_vehicle_actions : "vehicle_id"
    vehicles ||--o{ incidents : "vehicle_id"
    vehicles ||--o{ notifications : "vehicle_id"
    vehicles ||--o{ operational_delays : "vehicle_id"
    vehicles ||--o{ relocation_requests : "vehicle_id"
    vehicles ||--o{ reservations : "vehicle_id"
    vehicles ||--o{ transport_missions : "vehicle_id"
    vehicles ||--o{ vehicle_editorial_reviews : "vehicle_id"
    vehicles ||--o{ vehicle_images : "vehicle_id"
    vehicles ||--o{ vehicle_location_events : "vehicle_id"
    vehicles ||--o{ vehicle_maintenance_logs : "vehicle_id"
    vehicles ||--o{ vehicle_preparations : "vehicle_id"
    vehicles ||--o{ vehicle_rental_locations : "vehicle_id"
    vehicles ||--o{ vehicle_returns : "vehicle_id"
    vehicles ||--o{ vehicle_reviews : "vehicle_id"
    vehicles ||--o{ vehicle_unavailability : "vehicle_id"
```
