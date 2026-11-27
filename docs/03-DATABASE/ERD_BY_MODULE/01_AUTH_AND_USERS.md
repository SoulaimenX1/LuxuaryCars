# ERD — Authentication, Users & Customer Profiles

- **Domain Functionality:** Authentication & Customer Management
- **Tables Covered (5):** [`users`](../DATA_DICTIONARY.md#table-users), [`customer_profiles`](../DATA_DICTIONARY.md#table-customer_profiles), [`driver_profiles`](../DATA_DICTIONARY.md#table-driver_profiles), [`refresh_tokens`](../DATA_DICTIONARY.md#table-refresh_tokens), [`one_time_tokens`](../DATA_DICTIONARY.md#table-one_time_tokens)
- **Rendered SVG Preview:** [`01_AUTH_AND_USERS.svg`](01_AUTH_AND_USERS.svg) · **Editable Mermaid Source:** [`01_AUTH_AND_USERS.mmd`](01_AUTH_AND_USERS.mmd)

```mermaid
erDiagram
    additional_charges {
        uuid id PK
        uuid rental_id FK
        uuid inspection_damage_id FK
        uuid created_by FK
    }
    admin_mfa_elevations {
        uuid id PK
        uuid user_id FK
    }
    admin_security_enrollments {
        uuid id PK
        uuid user_id FK
        uuid issued_by FK
    }
    agency_staff_assignments {
        uuid user_id PK,FK
        uuid agency_id PK,FK
        uuid assigned_by FK
    }
    audit_logs {
        bigint id PK
        uuid actor_id FK
    }
    collection_events {
        uuid id PK
        uuid collection_id FK,UK
        uuid actor_id FK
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
    customer_email_outbox {
        uuid id PK
        uuid customer_id FK
        uuid notification_id FK
    }
    customer_handover_events {
        uuid id PK
        uuid handover_id FK,UK
        uuid actor_id FK
    }
    customer_handovers {
        uuid id PK
        uuid reservation_id FK
        uuid rental_id FK
        uuid mission_id FK
    }
    customer_profiles {
        uuid user_id PK,FK
        date date_of_birth
        varchar address_line
        varchar city
        varchar postal_code
        char country
        varchar license_number UK
        char license_country UK
        date license_issued_on
        date license_expires_on
        timestamptz license_verified_at
        uuid license_verified_by FK
    }
    delay_contact_attempts {
        uuid id PK
        uuid delay_id FK
        uuid attempted_by FK
    }
    delay_events {
        uuid id PK
        uuid delay_id FK,UK
        uuid actor_id FK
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
        uuid created_by FK
    }
    delivery_quotes {
        uuid id PK
        uuid created_for FK
        uuid vehicle_id FK
        uuid zone_id FK
    }
    document_events {
        uuid id PK
        uuid document_id FK,UK
        uuid actor_id FK
    }
    documents {
        uuid id PK
        uuid rental_id FK
        uuid invoice_id FK
        uuid generated_by FK
    }
    driver_profiles {
        uuid user_id PK,FK
        jsonb service_country_codes
        jsonb vehicle_groups
        boolean active
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    driver_shifts {
        uuid id PK
        uuid driver_id FK
        uuid created_by FK
    }
    favorite_vehicles {
        uuid customer_id PK,FK
        uuid vehicle_id PK,FK
    }
    incident_damages {
        uuid id PK
        uuid incident_id FK
        uuid reference_inspection_id FK
        uuid reviewed_by FK
    }
    incident_events {
        uuid id PK
        uuid incident_id FK,UK
        uuid actor_id FK
    }
    incident_evidence {
        uuid id PK
        uuid incident_id FK
        uuid uploaded_by FK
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
    inspections {
        uuid id PK
        uuid rental_id FK,UK
        uuid performed_by FK
        uuid transport_mission_id FK
    }
    invoices {
        uuid id PK
        uuid rental_id FK
        uuid issued_by FK
    }
    mfa_recovery_codes {
        uuid id PK
        uuid user_id FK
    }
    mfa_verification_attempts {
        bigint id PK
        uuid user_id FK
    }
    mission_events {
        uuid id PK
        uuid mission_id FK,UK
        uuid actor_id FK
    }
    mission_reassignments {
        uuid id PK
        uuid mission_id FK
        uuid original_driver_id FK
        uuid replacement_driver_id FK
    }
    notification_preferences {
        uuid user_id PK,FK
    }
    one_time_tokens {
        uuid id PK
        uuid user_id FK
        token_type type
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    operational_delays {
        uuid id PK
        uuid rental_id FK
        uuid reservation_id FK
        uuid handover_id FK
    }
    passkey_credentials {
        uuid id PK
        uuid user_id FK
    }
    payments {
        uuid id PK
        uuid rental_id FK
        uuid recorded_by FK
        uuid reservation_id FK
    }
    platform_settings {
        varchar key PK
        uuid updated_by FK
    }
    preparation_cleaning_tasks {
        uuid id PK
        uuid preparation_id FK,UK
        uuid completed_by FK
    }
    preparation_events {
        uuid id PK
        uuid preparation_id FK,UK
        uuid actor_id FK
    }
    preparation_evidence {
        uuid id PK
        uuid preparation_id FK
        uuid uploaded_by FK
    }
    reassignment_events {
        uuid id PK
        uuid reassignment_id FK,UK
        uuid actor_id FK
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        inet ip_address
        text user_agent
        timestamptz created_at
        uuid session_id
        varchar admin_session_state
    }
    relocation_events {
        uuid id PK
        uuid relocation_id FK,UK
        uuid actor_id FK
    }
    relocation_requests {
        uuid id PK
        uuid vehicle_id FK
        uuid mission_id FK
        uuid origin_location_id FK
    }
    rental_extension_request_events {
        uuid id PK
        uuid request_id FK
        uuid rental_id FK
        uuid actor_id FK
    }
    rental_extension_requests {
        uuid id PK
        uuid rental_id FK
        uuid requested_by FK
        uuid decided_by FK
    }
    rental_extensions {
        uuid id PK
        uuid rental_id FK
        uuid extended_by FK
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
    reservation_service_point_revisions {
        uuid id PK
        uuid reservation_id FK,UK
        varchar direction FK,UK
        uuid changed_by FK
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
    return_events {
        uuid id PK
        uuid return_id FK,UK
        uuid actor_id FK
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
    transport_missions {
        uuid id PK
        uuid reservation_id FK
        uuid vehicle_id FK
        uuid origin_location_id FK
    }
    user_notifications {
        uuid id PK
        uuid recipient_id FK,UK
    }
    users {
        uuid id PK
        citext email UK
        text password_hash
        user_role role
        account_status status
        varchar first_name
        varchar last_name
        varchar phone
        timestamptz email_verified_at
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
        boolean mfa_enrolled
        boolean mfa_required
        timestamptz mfa_recovery_regenerated_at
    }
    vehicle_location_events {
        uuid id PK
        uuid vehicle_id FK
        uuid from_location_id FK
        uuid to_location_id FK
    }
    vehicle_maintenance_logs {
        uuid id PK
        uuid vehicle_id FK
        uuid started_by FK
        uuid ended_by FK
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
    vehicle_unavailability {
        uuid id PK
        uuid vehicle_id FK
        uuid created_by FK
    }
    webauthn_challenges {
        uuid id PK
        uuid user_id FK
    }
    customer_profiles ||--o{ reservations : "customer_id"
    driver_profiles ||--o{ driver_shifts : "driver_id"
    users ||--o{ additional_charges : "created_by"
    users ||--o{ admin_mfa_elevations : "user_id"
    users ||--o{ admin_security_enrollments : "issued_by"
    users ||--o{ admin_security_enrollments : "user_id"
    users ||--o{ agency_staff_assignments : "assigned_by"
    users ||--o{ agency_staff_assignments : "user_id"
    users ||--o{ audit_logs : "actor_id"
    users ||--o{ collection_events : "actor_id"
    users ||--o{ collection_requests : "collected_by"
    users ||--o{ collection_requests : "created_by"
    users ||--o{ credit_notes : "issued_by"
    users ||--o{ customer_email_outbox : "customer_id"
    users ||--o{ customer_handover_events : "actor_id"
    users ||--o{ customer_handovers : "approved_by"
    users ||--o{ customer_handovers : "failed_by"
    users ||--o{ customer_handovers : "inspected_by"
    users ||--o{ customer_handovers : "signed_by"
    users ||--o{ customer_handovers : "started_by"
    users ||--o{ customer_profiles : "license_verified_by"
    users ||--o{ delay_contact_attempts : "attempted_by"
    users ||--o{ delay_events : "actor_id"
    users ||--o{ delay_reschedules : "created_by"
    users ||--o{ delay_reschedules : "driver_user_id"
    users ||--o{ delivery_pricing_rules : "created_by"
    users ||--o{ delivery_quotes : "created_for"
    users ||--o{ document_events : "actor_id"
    users ||--o{ documents : "generated_by"
    users ||--o{ documents : "revoked_by"
    users ||--o{ documents : "signed_by"
    users ||--o{ driver_shifts : "created_by"
    users ||--o{ favorite_vehicles : "customer_id"
    users ||--o{ incident_damages : "reviewed_by"
    users ||--o{ incident_events : "actor_id"
    users ||--o{ incident_evidence : "uploaded_by"
    users ||--o{ incident_vehicle_actions : "actor_id"
    users ||--o{ incidents : "closed_by"
    users ||--o{ incidents : "decided_by"
    users ||--o{ incidents : "reported_by"
    users ||--o{ incidents : "resolved_by"
    users ||--o{ inspections : "performed_by"
    users ||--o{ invoices : "issued_by"
    users ||--o{ mfa_recovery_codes : "user_id"
    users ||--o{ mfa_verification_attempts : "user_id"
    users ||--o{ mission_events : "actor_id"
    users ||--o{ mission_reassignments : "decided_by"
    users ||--o{ mission_reassignments : "original_driver_id"
    users ||--o{ mission_reassignments : "replacement_driver_id"
    users ||--o{ mission_reassignments : "requested_by"
    users ||--o{ one_time_tokens : "user_id"
    users ||--o{ operational_delays : "decided_by"
    users ||--o{ operational_delays : "reported_by"
    users ||--o{ operational_delays : "resolved_by"
    users ||--o{ operational_delays : "responsible_user_id"
    users ||--o{ passkey_credentials : "user_id"
    users ||--o{ payments : "recorded_by"
    users ||--o{ platform_settings : "updated_by"
    users ||--o{ preparation_cleaning_tasks : "completed_by"
    users ||--o{ preparation_events : "actor_id"
    users ||--o{ preparation_evidence : "uploaded_by"
    users ||--o{ reassignment_events : "actor_id"
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ relocation_events : "actor_id"
    users ||--o{ relocation_requests : "created_by"
    users ||--o{ relocation_requests : "delivered_by"
    users ||--o{ relocation_requests : "pickup_by"
    users ||--o{ rental_extension_request_events : "actor_id"
    users ||--o{ rental_extension_requests : "decided_by"
    users ||--o{ rental_extension_requests : "requested_by"
    users ||--o{ rental_extensions : "extended_by"
    users ||--o{ rentals : "closed_by"
    users ||--o{ rentals : "opened_by"
    users ||--o{ reservation_checkin_credentials : "customer_id"
    users ||--o{ reservation_service_point_revisions : "changed_by"
    users ||--o{ reservations : "archived_by"
    users ||--o{ reservations : "decided_by"
    users ||--o{ reservations : "handover_by"
    users ||--o{ reservations : "return_confirmed_by"
    users ||--o{ return_damages : "reviewed_by"
    users ||--o{ return_events : "actor_id"
    users ||--o{ return_evidence : "uploaded_by"
    users ||--o{ return_inspections : "submitted_by"
    users ||--o{ transport_missions : "assigned_driver_id"
    users ||--o{ transport_missions : "created_by"
    users ||--o{ user_notifications : "recipient_id"
    users ||--o{ vehicle_location_events : "actor_id"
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
    users ||--o{ vehicle_reviews : "customer_id"
    users ||--o{ vehicle_unavailability : "created_by"
    users ||--o{ webauthn_challenges : "user_id"
    users ||--o| customer_profiles : "user_id"
    users ||--o| driver_profiles : "user_id"
    users ||--o| notification_preferences : "user_id"
```
