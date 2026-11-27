# ERD — Rental Locations, Service Zones, Dispatch & Delays

- **Domain Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **Tables Covered (20):** [`rental_locations`](../DATA_DICTIONARY.md#table-rental_locations), [`location_hours`](../DATA_DICTIONARY.md#table-location_hours), [`vehicle_rental_locations`](../DATA_DICTIONARY.md#table-vehicle_rental_locations), [`agency_staff_assignments`](../DATA_DICTIONARY.md#table-agency_staff_assignments), [`driver_shifts`](../DATA_DICTIONARY.md#table-driver_shifts), [`service_zones`](../DATA_DICTIONARY.md#table-service_zones), [`transport_missions`](../DATA_DICTIONARY.md#table-transport_missions), [`mission_events`](../DATA_DICTIONARY.md#table-mission_events), [`mission_reassignments`](../DATA_DICTIONARY.md#table-mission_reassignments), [`reassignment_events`](../DATA_DICTIONARY.md#table-reassignment_events), [`relocation_requests`](../DATA_DICTIONARY.md#table-relocation_requests), [`relocation_events`](../DATA_DICTIONARY.md#table-relocation_events), [`customer_handovers`](../DATA_DICTIONARY.md#table-customer_handovers), [`customer_handover_events`](../DATA_DICTIONARY.md#table-customer_handover_events), [`collection_requests`](../DATA_DICTIONARY.md#table-collection_requests), [`collection_events`](../DATA_DICTIONARY.md#table-collection_events), [`operational_delays`](../DATA_DICTIONARY.md#table-operational_delays), [`delay_events`](../DATA_DICTIONARY.md#table-delay_events), [`delay_contact_attempts`](../DATA_DICTIONARY.md#table-delay_contact_attempts), [`delay_reschedules`](../DATA_DICTIONARY.md#table-delay_reschedules)
- **Rendered SVG Preview:** [`10_LOCATIONS_AND_LOGISTICS.svg`](10_LOCATIONS_AND_LOGISTICS.svg) · **Editable Mermaid Source:** [`10_LOCATIONS_AND_LOGISTICS.mmd`](10_LOCATIONS_AND_LOGISTICS.mmd)

```mermaid
erDiagram
    agency_staff_assignments {
        uuid user_id PK,FK
        uuid agency_id PK,FK
        uuid assigned_by FK
        timestamptz created_at
    }
    collection_events {
        uuid id PK
        uuid collection_id FK,UK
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
    collection_requests {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid mission_id FK
        varchar status
        varchar pickup_kind
        uuid pickup_location_id FK
        jsonb pickup_address
        uuid destination_location_id FK
        timestamptz scheduled_return_at
        timestamptz collected_at
        uuid collected_by FK
        integer collection_mileage_km
        smallint collection_fuel_pct
        condition_rating collection_condition
        text collection_notes
        jsonb collection_photo_urls
    }
    customer_handover_events {
        uuid id PK
        uuid handover_id FK,UK
        integer seq UK
        varchar event_type
        varchar from_state
        varchar to_state
        uuid actor_id FK
        varchar actor_role
        text reason
        jsonb metadata
        timestamptz server_ts
    }
    customer_handovers {
        uuid id PK
        uuid reservation_id FK
        uuid rental_id FK
        uuid mission_id FK
        uuid vehicle_id FK
        varchar mode
        varchar status
        timestamptz scheduled_pickup_at
        integer late_minutes
        boolean no_show_flag
        integer mileage_km
        smallint fuel_level_pct
        condition_rating overall_condition
        text inspection_notes
        boolean damage_detected
        text damage_notes
        jsonb photos
        uuid inspected_by FK
    }
    delay_contact_attempts {
        uuid id PK
        uuid delay_id FK
        varchar channel
        varchar outcome
        text notes
        uuid attempted_by FK
        timestamptz created_at
    }
    delay_events {
        uuid id PK
        uuid delay_id FK,UK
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
    delay_reschedules {
        uuid id PK
        uuid delay_id FK
        uuid mission_id FK
        uuid reservation_id FK
        timestamptz original_start_at
        timestamptz original_end_at
        timestamptz proposed_start_at
        timestamptz proposed_end_at
        uuid driver_user_id FK
        text reason
        varchar request_fingerprint
        boolean applied
        integer mission_revision
        uuid created_by FK
        timestamptz created_at
    }
    delivery_pricing_rules {
        uuid id PK
        uuid zone_id FK
        uuid created_by FK
    }
    delivery_quotes {
        uuid id PK
        uuid created_for FK
        uuid vehicle_id FK
        uuid zone_id FK
    }
    driver_profiles {
        uuid user_id PK,FK
    }
    driver_shifts {
        uuid id PK
        uuid driver_id FK
        varchar kind
        timestamptz starts_at
        timestamptz ends_at
        char country_code
        integer capacity
        varchar notes
        uuid created_by FK
        timestamptz created_at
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
    location_hours {
        uuid id PK
        uuid location_id FK,UK
        date date UK
        boolean is_closed
        time_without_time_zone opens_at
        time_without_time_zone closes_at
        varchar note
        timestamptz created_at
    }
    mission_events {
        uuid id PK
        uuid mission_id FK,UK
        integer seq UK
        varchar from_state
        varchar to_state
        varchar event_type
        uuid actor_id FK
        varchar actor_role
        timestamptz server_ts
        text reason
        jsonb evidence
        jsonb metadata
        varchar idempotency_key
    }
    mission_reassignments {
        uuid id PK
        varchar reference UK
        uuid mission_id FK
        uuid original_driver_id FK
        uuid replacement_driver_id FK
        varchar reason_code
        text reason
        varchar previous_state
        varchar status
        boolean custody_transferred
        jsonb custody_evidence
        uuid last_known_location_id FK
        uuid incident_id FK
        uuid delay_id FK
        uuid replacement_mission_id FK
        integer mission_revision_before
        integer mission_revision_after
        varchar request_fingerprint
    }
    operational_delays {
        uuid id PK
        varchar reference UK
        varchar delay_kind
        varchar status
        varchar severity
        varchar reason_code
        text reason
        uuid rental_id FK
        uuid reservation_id FK
        uuid handover_id FK
        uuid collection_id FK
        uuid relocation_id FK
        uuid mission_id FK
        uuid vehicle_id FK
        timestamptz scheduled_at
        timestamptz actual_arrival_at
        timestamptz estimated_arrival_at
        integer delay_minutes
    }
    reassignment_events {
        uuid id PK
        uuid reassignment_id FK,UK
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
    relocation_events {
        uuid id PK
        uuid relocation_id FK,UK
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
    relocation_requests {
        uuid id PK
        uuid vehicle_id FK
        uuid mission_id FK
        varchar status
        uuid origin_location_id FK
        uuid destination_location_id FK
        timestamptz requested_at
        varchar reason
        text notes
        timestamptz pickup_at
        uuid pickup_by FK
        integer pickup_mileage_km
        smallint pickup_fuel_pct
        condition_rating pickup_condition
        text pickup_notes
        jsonb pickup_photo_urls
        timestamptz delivered_at
        uuid delivered_by FK
    }
    rental_locations {
        uuid id PK
        varchar code UK
        varchar name
        varchar category
        varchar city
        varchar country
        varchar address
        numeric pickup_fee
        numeric dropoff_fee
        numeric one_way_fee
        boolean can_pickup
        boolean can_dropoff
        boolean enabled
        timestamptz created_at
        varchar timezone
        time_without_time_zone opens_at
        time_without_time_zone closes_at
        integer turnaround_minutes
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
    }
    reservation_preferences {
        uuid reservation_id PK,FK
        uuid pickup_location_id FK
        uuid dropoff_location_id FK
    }
    reservation_service_points {
        uuid reservation_id PK,FK
        varchar direction PK
        uuid location_id FK
    }
    reservations {
        uuid id PK
        uuid customer_id FK
        uuid vehicle_id FK
        uuid decided_by FK
    }
    service_zones {
        uuid id PK
        varchar code UK
        varchar name
        char country_code
        boolean active
        boolean address_service_enabled
        jsonb cities
        varchar timezone
        time_without_time_zone opens_at
        time_without_time_zone closes_at
        integer lead_time_minutes
        time_without_time_zone cutoff_time
        boolean after_hours_allowed
        jsonb holiday_exceptions
        jsonb fleet_restrictions
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    transport_missions {
        uuid id PK
        varchar mission_number UK
        varchar type
        uuid reservation_id FK
        uuid vehicle_id FK
        varchar origin_kind
        uuid origin_location_id FK
        jsonb origin_address
        varchar destination_kind
        uuid destination_location_id FK
        jsonb destination_address
        timestamptz planned_start
        timestamptz planned_end
        uuid assigned_driver_id FK
        varchar state
        jsonb issue_flags
        numeric distance_km
        jsonb evidence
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
    vehicle_rental_locations {
        uuid vehicle_id PK,FK
        uuid location_id PK,FK
        timestamptz created_at
    }
    vehicle_returns {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid vehicle_id FK
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        uuid home_location_id FK
        uuid current_location_id FK
    }
    collection_requests ||--o{ collection_events : "collection_id"
    collection_requests ||--o{ operational_delays : "collection_id"
    collection_requests ||--o{ vehicle_returns : "collection_id"
    customer_handovers ||--o{ customer_handover_events : "handover_id"
    customer_handovers ||--o{ operational_delays : "handover_id"
    driver_profiles ||--o{ driver_shifts : "driver_id"
    incidents ||--o{ mission_reassignments : "incident_id"
    mission_reassignments ||--o{ reassignment_events : "reassignment_id"
    operational_delays ||--o{ delay_contact_attempts : "delay_id"
    operational_delays ||--o{ delay_events : "delay_id"
    operational_delays ||--o{ delay_reschedules : "delay_id"
    operational_delays ||--o{ mission_reassignments : "delay_id"
    relocation_requests ||--o{ operational_delays : "relocation_id"
    relocation_requests ||--o{ relocation_events : "relocation_id"
    rental_locations ||--o{ agency_staff_assignments : "agency_id"
    rental_locations ||--o{ collection_requests : "destination_location_id"
    rental_locations ||--o{ collection_requests : "pickup_location_id"
    rental_locations ||--o{ incidents : "location_id"
    rental_locations ||--o{ location_hours : "location_id"
    rental_locations ||--o{ mission_reassignments : "last_known_location_id"
    rental_locations ||--o{ relocation_requests : "destination_location_id"
    rental_locations ||--o{ relocation_requests : "origin_location_id"
    rental_locations ||--o{ reservation_checkin_credentials : "agency_id"
    rental_locations ||--o{ reservation_preferences : "dropoff_location_id"
    rental_locations ||--o{ reservation_preferences : "pickup_location_id"
    rental_locations ||--o{ reservation_service_points : "location_id"
    rental_locations ||--o{ transport_missions : "destination_location_id"
    rental_locations ||--o{ transport_missions : "origin_location_id"
    rental_locations ||--o{ vehicle_location_events : "from_location_id"
    rental_locations ||--o{ vehicle_location_events : "to_location_id"
    rental_locations ||--o{ vehicle_preparations : "location_id"
    rental_locations ||--o{ vehicle_rental_locations : "location_id"
    rental_locations ||--o{ vehicle_returns : "return_location_id"
    rental_locations ||--o{ vehicles : "current_location_id"
    rental_locations ||--o{ vehicles : "home_location_id"
    rentals ||--o{ collection_requests : "rental_id"
    rentals ||--o{ customer_handovers : "rental_id"
    rentals ||--o{ operational_delays : "rental_id"
    reservations ||--o{ collection_requests : "reservation_id"
    reservations ||--o{ customer_handovers : "reservation_id"
    reservations ||--o{ delay_reschedules : "reservation_id"
    reservations ||--o{ operational_delays : "reservation_id"
    reservations ||--o{ transport_missions : "reservation_id"
    service_zones ||--o{ delivery_pricing_rules : "zone_id"
    service_zones ||--o{ delivery_quotes : "zone_id"
    transport_missions ||--o{ collection_requests : "mission_id"
    transport_missions ||--o{ customer_handovers : "mission_id"
    transport_missions ||--o{ delay_reschedules : "mission_id"
    transport_missions ||--o{ incidents : "mission_id"
    transport_missions ||--o{ inspections : "transport_mission_id"
    transport_missions ||--o{ mission_events : "mission_id"
    transport_missions ||--o{ mission_reassignments : "linked_previous_mission_id"
    transport_missions ||--o{ mission_reassignments : "mission_id"
    transport_missions ||--o{ mission_reassignments : "replacement_mission_id"
    transport_missions ||--o{ operational_delays : "mission_id"
    transport_missions ||--o{ relocation_requests : "mission_id"
    transport_missions ||--o{ vehicle_location_events : "mission_id"
    transport_missions ||--o{ vehicle_returns : "collection_mission_id"
    users ||--o{ agency_staff_assignments : "assigned_by"
    users ||--o{ agency_staff_assignments : "user_id"
    users ||--o{ collection_events : "actor_id"
    users ||--o{ collection_requests : "collected_by"
    users ||--o{ collection_requests : "created_by"
    users ||--o{ customer_handover_events : "actor_id"
    users ||--o{ customer_handovers : "approved_by"
    users ||--o{ customer_handovers : "failed_by"
    users ||--o{ customer_handovers : "inspected_by"
    users ||--o{ customer_handovers : "signed_by"
    users ||--o{ customer_handovers : "started_by"
    users ||--o{ delay_contact_attempts : "attempted_by"
    users ||--o{ delay_events : "actor_id"
    users ||--o{ delay_reschedules : "created_by"
    users ||--o{ delay_reschedules : "driver_user_id"
    users ||--o{ driver_shifts : "created_by"
    users ||--o{ mission_events : "actor_id"
    users ||--o{ mission_reassignments : "decided_by"
    users ||--o{ mission_reassignments : "original_driver_id"
    users ||--o{ mission_reassignments : "replacement_driver_id"
    users ||--o{ mission_reassignments : "requested_by"
    users ||--o{ operational_delays : "decided_by"
    users ||--o{ operational_delays : "reported_by"
    users ||--o{ operational_delays : "resolved_by"
    users ||--o{ operational_delays : "responsible_user_id"
    users ||--o{ reassignment_events : "actor_id"
    users ||--o{ relocation_events : "actor_id"
    users ||--o{ relocation_requests : "created_by"
    users ||--o{ relocation_requests : "delivered_by"
    users ||--o{ relocation_requests : "pickup_by"
    users ||--o{ transport_missions : "assigned_driver_id"
    users ||--o{ transport_missions : "created_by"
    vehicles ||--o{ collection_requests : "vehicle_id"
    vehicles ||--o{ customer_handovers : "vehicle_id"
    vehicles ||--o{ operational_delays : "vehicle_id"
    vehicles ||--o{ relocation_requests : "vehicle_id"
    vehicles ||--o{ transport_missions : "vehicle_id"
    vehicles ||--o{ vehicle_rental_locations : "vehicle_id"
```
