# Database Constraints (589 Total)

| Constraint Type | Code | Verified Count | Purpose |
| :--- | :---: | :---: | :--- |
| Primary Key | `p` | 92 | Unique row identity across tables |
| Foreign Key | `f` | 255 | Referential integrity across domains |
| Unique | `u` | 48 | Business key uniqueness (emails, plates, invoice numbers, event deduplication) |
| Check | `c` | 189 | Non-negative financials, valid date intervals (`return_at > pickup_at`), VIN format, ratings |
| Exclusion (GiST) | `x` | 5 | Atomic database-level prevention of overlapping active reservations on the same physical vehicle |

## Exclusion Constraints (Double-Booking Prevention)

| Table | Constraint Name | Definition |
| :--- | :--- | :--- |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `ex_driver_shifts_no_overlap` | `EXCLUDE USING gist (driver_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `ex_res_no_double_booking` | `EXCLUDE USING gist (vehicle_id WITH =, period WITH &&) WHERE (status = ANY (ARRAY['pending'::reservation_status, 'awaiting_payment'::reservation_status, 'confirmed'::reservation_status, 'active_rental'::reservation_status, 'converted'::reservation_status]))` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `ex_missions_driver_no_overlap` | `EXCLUDE USING gist (assigned_driver_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (assigned_driver_id IS NOT NULL AND (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[])))` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `ex_missions_vehicle_no_overlap` | `EXCLUDE USING gist (vehicle_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[]))` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `ex_unavail_no_overlap` | `EXCLUDE USING gist (vehicle_id WITH =, period WITH &&)` |

## Check Constraints

| Table | Constraint Name | Definition |
| :--- | :--- | :--- |
| [`additional_charges`](DATA_DICTIONARY.md#table-additional_charges) | `additional_charges_amount_check` | `CHECK (amount > 0::numeric)` |
| [`admin_mfa_elevations`](DATA_DICTIONARY.md#table-admin_mfa_elevations) | `admin_mfa_elevations_method_check` | `CHECK (method::text = ANY (ARRAY['webauthn'::character varying, 'recovery_code'::character varying]::text[]))` |
| [`admin_mfa_elevations`](DATA_DICTIONARY.md#table-admin_mfa_elevations) | `chk_admin_mfa_elevations_max_ttl` | `CHECK (expires_at <= (granted_at + '00:30:00'::interval))` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `chk_collection_pickup_shape` | `CHECK (pickup_kind::text = 'LOCATION'::text AND pickup_location_id IS NOT NULL AND pickup_address IS NULL OR pickup_kind::text = 'ADDRESS'::text AND pickup_location_id IS NULL AND pickup_address IS NOT NULL)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_collection_fuel_pct_check` | `CHECK (collection_fuel_pct IS NULL OR collection_fuel_pct >= 0 AND collection_fuel_pct <= 100)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_collection_mileage_km_check` | `CHECK (collection_mileage_km IS NULL OR collection_mileage_km >= 0)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_pickup_kind_check` | `CHECK (pickup_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_status_check` | `CHECK (status::text = ANY (ARRAY['scheduled'::character varying, 'driver_assigned'::character varying, 'accepted'::character varying, 'en_route'::character varying, 'arrived'::character varying, 'collected'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_amount_check` | `CHECK (amount > 0::numeric)` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_attempt_count_check` | `CHECK (attempt_count >= 0)` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_max_attempts_check` | `CHECK (max_attempts >= 1)` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_status_check` | `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'sent'::character varying, 'failed'::character varying]::text[]))` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_approval_status_check` | `CHECK (approval_status::text = ANY (ARRAY['not_required'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_fuel_level_pct_check` | `CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_mileage_km_check` | `CHECK (mileage_km IS NULL OR mileage_km >= 0)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_mode_check` | `CHECK (mode::text = ANY (ARRAY['AGENCY'::character varying, 'DELIVERY'::character varying]::text[]))` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_status_check` | `CHECK (status::text = ANY (ARRAY['in_progress'::character varying, 'awaiting_damage_approval'::character varying, 'awaiting_signature'::character varying, 'signed'::character varying, 'completed'::character varying, 'failed'::character varying]::text[]))` |
| [`customer_profiles`](DATA_DICTIONARY.md#table-customer_profiles) | `chk_license_dates` | `CHECK (license_expires_on > license_issued_on)` |
| [`delay_contact_attempts`](DATA_DICTIONARY.md#table-delay_contact_attempts) | `delay_contact_attempts_channel_check` | `CHECK (channel::text = ANY (ARRAY['phone'::character varying, 'sms'::character varying, 'email'::character varying, 'app'::character varying, 'in_person'::character varying, 'other'::character varying]::text[]))` |
| [`delay_contact_attempts`](DATA_DICTIONARY.md#table-delay_contact_attempts) | `delay_contact_attempts_outcome_check` | `CHECK (outcome::text = ANY (ARRAY['answered'::character varying, 'no_answer'::character varying, 'voicemail'::character varying, 'message_left'::character varying, 'failed'::character varying, 'other'::character varying]::text[]))` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `chk_reschedule_window` | `CHECK (proposed_end_at > proposed_start_at)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `chk_delivery_pricing_window` | `CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to > effective_from)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_fee_mode_check` | `CHECK (fee_mode::text = ANY (ARRAY['fixed'::character varying, 'formula'::character varying]::text[]))` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_fixed_fee_check` | `CHECK (fixed_fee >= 0::numeric)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_minimum_fee_check` | `CHECK (minimum_fee >= 0::numeric)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_service_type_check` | `CHECK (service_type::text = ANY (ARRAY['door_pickup'::character varying, 'door_dropoff'::character varying, 'reposition'::character varying]::text[]))` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_status_check` | `CHECK (status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'retired'::character varying]::text[]))` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `chk_delivery_quote_expiry` | `CHECK (expires_at > calculated_at)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `chk_delivery_quote_window` | `CHECK (return_at > pickup_at)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_dropoff_method_check` | `CHECK (dropoff_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_pickup_method_check` | `CHECK (pickup_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_policy_version_check` | `CHECK (policy_version >= 1)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_status_check` | `CHECK (status::text = ANY (ARRAY['issued'::character varying, 'accepted'::character varying, 'expired'::character varying, 'superseded'::character varying]::text[]))` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_revision_check` | `CHECK (revision > 0)` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_signature_kind_check` | `CHECK (signature_kind IS NULL OR (signature_kind::text = ANY (ARRAY['handover_acknowledgement'::character varying, 'contract_acceptance'::character varying]::text[])))` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_size_bytes_check` | `CHECK (size_bytes > 0)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `chk_driver_shifts_window` | `CHECK (ends_at > starts_at)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_capacity_check` | `CHECK (capacity >= 0)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_country_code_check` | `CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_kind_check` | `CHECK (kind::text = ANY (ARRAY['shift'::character varying, 'absence'::character varying]::text[]))` |
| [`incident_damages`](DATA_DICTIONARY.md#table-incident_damages) | `incident_damages_severity_check` | `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[]))` |
| [`incident_evidence`](DATA_DICTIONARY.md#table-incident_evidence) | `incident_evidence_kind_check` | `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_action_check` | `CHECK (action::text = ANY (ARRAY['flag_inspection'::character varying, 'maintenance_required'::character varying, 'block_handover'::character varying, 'return_to_service'::character varying]::text[]))` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `chk_incident_ref_shape` | `CHECK (location_kind::text = 'LOCATION'::text AND location_id IS NOT NULL AND incident_address IS NULL OR location_kind::text = 'ADDRESS'::text AND location_id IS NULL AND incident_address IS NOT NULL OR location_kind::text = 'UNKNOWN'::text AND location_id IS NULL AND incident_address IS NULL)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_incident_type_check` | `CHECK (incident_type::text = ANY (ARRAY['vehicle_damage'::character varying, 'traffic_accident'::character varying, 'mechanical_breakdown'::character varying, 'theft_or_loss'::character varying, 'missing_equipment'::character varying, 'customer_reported_problem'::character varying, 'driver_reported_problem'::character varying, 'other'::character varying]::text[]))` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_location_kind_check` | `CHECK (location_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying, 'UNKNOWN'::character varying]::text[]))` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_reporter_role_check` | `CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[]))` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_severity_check` | `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[]))` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_status_check` | `CHECK (status::text = ANY (ARRAY['reported'::character varying, 'under_review'::character varying, 'action_required'::character varying, 'resolved'::character varying, 'closed'::character varying, 'rejected'::character varying]::text[]))` |
| [`inspection_damages`](DATA_DICTIONARY.md#table-inspection_damages) | `inspection_damages_estimated_repair_cost_check` | `CHECK (estimated_repair_cost >= 0::numeric)` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_fuel_level_pct_check` | `CHECK (fuel_level_pct >= 0 AND fuel_level_pct <= 100)` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_mileage_km_check` | `CHECK (mileage_km >= 0)` |
| [`invoice_items`](DATA_DICTIONARY.md#table-invoice_items) | `invoice_items_quantity_check` | `CHECK (quantity > 0::numeric)` |
| [`invoice_items`](DATA_DICTIONARY.md#table-invoice_items) | `invoice_items_unit_price_check` | `CHECK (unit_price >= 0::numeric)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `chk_invoice_issued` | `CHECK (status = 'draft'::invoice_status OR invoice_number IS NOT NULL AND issued_at IS NOT NULL)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `chk_invoice_total` | `CHECK (total_amount = (subtotal + tax_amount))` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_subtotal_check` | `CHECK (subtotal >= 0::numeric)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_tax_amount_check` | `CHECK (tax_amount >= 0::numeric)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_tax_rate_check` | `CHECK (tax_rate >= 0::numeric AND tax_rate <= 100::numeric)` |
| [`location_hours`](DATA_DICTIONARY.md#table-location_hours) | `chk_location_hours_open` | `CHECK (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `chk_reassignment_not_self` | `CHECK (original_driver_id IS NULL OR original_driver_id <> replacement_driver_id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_reason_code_check` | `CHECK (reason_code::text = ANY (ARRAY['driver_unavailable'::character varying, 'driver_absent_no_show'::character varying, 'driver_delay'::character varying, 'mechanical_breakdown'::character varying, 'driver_emergency'::character varying, 'mission_refusal'::character varying, 'scheduling_conflict'::character varying, 'operational_manager_decision'::character varying]::text[]))` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_status_check` | `CHECK (status::text = ANY (ARRAY['requested'::character varying, 'approved'::character varying, 'rejected'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'recovery_required'::character varying]::text[]))` |
| [`notification_delivery_logs`](DATA_DICTIONARY.md#table-notification_delivery_logs) | `notification_delivery_logs_channel_check` | `CHECK (channel::text = ANY (ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying]::text[]))` |
| [`notification_delivery_logs`](DATA_DICTIONARY.md#table-notification_delivery_logs) | `notification_delivery_logs_status_check` | `CHECK (status::text = ANY (ARRAY['queued'::character varying, 'sent'::character varying, 'failed'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_attendance_status_check` | `CHECK (attendance_status::text = ANY (ARRAY['early'::character varying, 'on_time'::character varying, 'late'::character varying, 'no_show'::character varying, 'unknown'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_contact_attempts_check` | `CHECK (contact_attempts >= 0)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_delay_kind_check` | `CHECK (delay_kind::text = ANY (ARRAY['customer_handover'::character varying, 'driver_delivery'::character varying, 'driver_collection'::character varying, 'driver_relocation'::character varying, 'customer_no_show_collection'::character varying, 'operational_interruption'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_delay_minutes_check` | `CHECK (delay_minutes IS NULL OR delay_minutes >= 0)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_reason_code_check` | `CHECK (reason_code::text = ANY (ARRAY['traffic_delay'::character varying, 'mechanical_problem'::character varying, 'operational_interruption'::character varying, 'location_access_difficulty'::character varying, 'customer_unreachable'::character varying, 'late_arrival'::character varying, 'other'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_reporter_role_check` | `CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_severity_check` | `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[]))` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_status_check` | `CHECK (status::text = ANY (ARRAY['reported'::character varying, 'acknowledged'::character varying, 'action_pending'::character varying, 'resolved'::character varying, 'cancelled'::character varying, 'dismissed'::character varying]::text[]))` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `payments_amount_check` | `CHECK (amount > 0::numeric)` |
| [`premium_extras`](DATA_DICTIONARY.md#table-premium_extras) | `premium_extras_amount_check` | `CHECK (amount >= 0::numeric)` |
| [`premium_extras`](DATA_DICTIONARY.md#table-premium_extras) | `premium_extras_category_check` | `CHECK (category::text = ANY (ARRAY['equipment'::character varying, 'driver'::character varying, 'protection'::character varying]::text[]))` |
| [`premium_extras`](DATA_DICTIONARY.md#table-premium_extras) | `premium_extras_pricing_check` | `CHECK (pricing::text = ANY (ARRAY['daily'::character varying, 'once'::character varying]::text[]))` |
| [`premium_promotions`](DATA_DICTIONARY.md#table-premium_promotions) | `chk_promotion_dates` | `CHECK (expires_at > starts_at)` |
| [`premium_promotions`](DATA_DICTIONARY.md#table-premium_promotions) | `premium_promotions_max_uses_check` | `CHECK (max_uses > 0)` |
| [`premium_promotions`](DATA_DICTIONARY.md#table-premium_promotions) | `premium_promotions_percentage_check` | `CHECK (percentage >= 1 AND percentage <= 50)` |
| [`premium_promotions`](DATA_DICTIONARY.md#table-premium_promotions) | `premium_promotions_uses_check` | `CHECK (uses >= 0)` |
| [`preparation_cleaning_tasks`](DATA_DICTIONARY.md#table-preparation_cleaning_tasks) | `preparation_cleaning_tasks_task_key_check` | `CHECK (task_key::text = ANY (ARRAY['return_cleaning'::character varying, 'exterior_wash'::character varying, 'interior_cleaning'::character varying, 'seat_upholstery'::character varying, 'dashboard_surfaces'::character varying, 'windows_mirrors'::character varying, 'wheel_cleaning'::character varying, 'odor_verification'::character varying, 'personal_belongings_check'::character varying, 'luxury_presentation'::character varying]::text[]))` |
| [`preparation_evidence`](DATA_DICTIONARY.md#table-preparation_evidence) | `preparation_evidence_kind_check` | `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))` |
| [`preparation_evidence`](DATA_DICTIONARY.md#table-preparation_evidence) | `preparation_evidence_stage_check` | `CHECK (stage::text = ANY (ARRAY['inspection'::character varying, 'cleaning'::character varying, 'maintenance'::character varying, 'quality'::character varying]::text[]))` |
| [`refresh_tokens`](DATA_DICTIONARY.md#table-refresh_tokens) | `chk_refresh_tokens_admin_session_state` | `CHECK (admin_session_state IS NULL OR (admin_session_state::text = ANY (ARRAY['ADMIN_READ_ONLY'::character varying, 'ADMIN_VERIFIED'::character varying, 'ADMIN_SECURITY_SETUP_REQUIRED'::character varying]::text[])))` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `chk_relocation_distinct_points` | `CHECK (origin_location_id <> destination_location_id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_delivery_fuel_pct_check` | `CHECK (delivery_fuel_pct IS NULL OR delivery_fuel_pct >= 0 AND delivery_fuel_pct <= 100)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_delivery_mileage_km_check` | `CHECK (delivery_mileage_km IS NULL OR delivery_mileage_km >= 0)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_pickup_fuel_pct_check` | `CHECK (pickup_fuel_pct IS NULL OR pickup_fuel_pct >= 0 AND pickup_fuel_pct <= 100)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_pickup_mileage_km_check` | `CHECK (pickup_mileage_km IS NULL OR pickup_mileage_km >= 0)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_status_check` | `CHECK (status::text = ANY (ARRAY['requested'::character varying, 'scheduled'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `chk_extension_request_status` | `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_status_check` | `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `chk_extension_amount` | `CHECK (additional_amount = (new_total_amount - old_total_amount))` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `chk_extension_later` | `CHECK (new_return_at > old_return_at)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_additional_amount_check` | `CHECK (additional_amount >= 0::numeric)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_check` | `CHECK (new_total_amount >= old_total_amount)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_old_total_amount_check` | `CHECK (old_total_amount >= 0::numeric)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_excess_mileage_fee_check` | `CHECK (excess_mileage_fee >= 0::numeric)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_fuel_fee_per_percent_check` | `CHECK (fuel_fee_per_percent >= 0::numeric)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_id_check` | `CHECK (id = 1)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_late_fee_per_day_check` | `CHECK (late_fee_per_day >= 0::numeric)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_mileage_allowance_per_day_check` | `CHECK (mileage_allowance_per_day >= 0)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `chk_location_hours` | `CHECK (closes_at > opens_at)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `chk_location_turnaround` | `CHECK (turnaround_minutes >= 0)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `chk_rental_locations_country_code` | `CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `chk_rental_locations_kind` | `CHECK (kind::text = ANY (ARRAY['AGENCY'::character varying, 'SHOWROOM'::character varying, 'APPROVED_POINT'::character varying, 'AIRPORT'::character varying, 'HOTEL'::character varying, 'PARKING'::character varying, 'CUSTOMER_ADDRESS'::character varying]::text[]))` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_category_check` | `CHECK (category::text = ANY (ARRAY['showroom'::character varying, 'airport'::character varying, 'hotel'::character varying, 'city_center'::character varying, 'custom'::character varying]::text[]))` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_dropoff_fee_check` | `CHECK (dropoff_fee >= 0::numeric)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_one_way_fee_check` | `CHECK (one_way_fee >= 0::numeric)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_pickup_fee_check` | `CHECK (pickup_fee >= 0::numeric)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `chk_rental_dates` | `CHECK (expected_return_at > started_at)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `chk_rental_lifecycle` | `CHECK (status = 'active'::rental_status AND returned_at IS NULL AND closed_at IS NULL OR status = 'returned'::rental_status AND returned_at IS NOT NULL AND closed_at IS NULL OR status = 'closed'::rental_status AND closed_at IS NOT NULL)` |
| [`reservation_checkin_credentials`](DATA_DICTIONARY.md#table-reservation_checkin_credentials) | `reservation_checkin_credentials_failed_attempts_check` | `CHECK (failed_attempts >= 0 AND failed_attempts <= 5)` |
| [`reservation_extras`](DATA_DICTIONARY.md#table-reservation_extras) | `reservation_extras_pricing_snapshot_check` | `CHECK (pricing_snapshot::text = ANY (ARRAY['once'::character varying, 'daily'::character varying]::text[]))` |
| [`reservation_extras`](DATA_DICTIONARY.md#table-reservation_extras) | `reservation_extras_unit_price_snapshot_check` | `CHECK (unit_price_snapshot >= 0::numeric)` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `chk_delivery_address` | `CHECK (pickup_method::text <> 'hotel'::text OR NULLIF(TRIM(BOTH FROM delivery_address), ''::text) IS NOT NULL)` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_delivery_status_check` | `CHECK (delivery_status::text = ANY (ARRAY['requested'::character varying, 'accepted'::character varying, 'rejected'::character varying]::text[]))` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_pickup_method_check` | `CHECK (pickup_method::text = ANY (ARRAY['branch'::character varying, 'airport'::character varying, 'hotel'::character varying]::text[]))` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `chk_service_point_shape` | `CHECK (method::text = 'APPROVED_POINT'::text AND location_id IS NOT NULL AND address IS NULL OR method::text = 'DOOR_TO_DOOR'::text AND location_id IS NULL AND address IS NOT NULL)` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `reservation_service_points_direction_check` | `CHECK (direction::text = ANY (ARRAY['pickup'::character varying, 'dropoff'::character varying]::text[]))` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `reservation_service_points_method_check` | `CHECK (method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `chk_res_dates` | `CHECK (return_at > pickup_at)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `chk_res_total` | `CHECK (total_amount = (rental_days::numeric * daily_price + extras_amount + delivery_amount - discount_amount) AND discount_amount <= (rental_days::numeric * daily_price + extras_amount + delivery_amount))` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_daily_price_check` | `CHECK (daily_price > 0::numeric)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_delivery_amount_check` | `CHECK (delivery_amount >= 0::numeric)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_deposit_amount_check` | `CHECK (deposit_amount >= 0::numeric)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_discount_amount_check` | `CHECK (discount_amount >= 0::numeric)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_extras_amount_check` | `CHECK (extras_amount >= 0::numeric)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_rental_days_check` | `CHECK (rental_days > 0)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_total_amount_check` | `CHECK (total_amount >= 0::numeric)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_severity_check` | `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[]))` |
| [`return_evidence`](DATA_DICTIONARY.md#table-return_evidence) | `return_evidence_kind_check` | `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_fuel_level_pct_check` | `CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_keys_count_check` | `CHECK (keys_count IS NULL OR keys_count >= 0)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_mileage_km_check` | `CHECK (mileage_km IS NULL OR mileage_km >= 0)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `chk_retained_le_amount` | `CHECK (retained_amount <= amount)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `chk_retention_reason` | `CHECK (retained_amount = 0::numeric OR retention_reason IS NOT NULL)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_amount_check` | `CHECK (amount >= 0::numeric)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_retained_amount_check` | `CHECK (retained_amount >= 0::numeric)` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `chk_service_zones_hours` | `CHECK (closes_at > opens_at)` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `service_zones_country_code_check` | `CHECK (country_code ~ '^[A-Z]{2}$'::text)` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `service_zones_lead_time_minutes_check` | `CHECK (lead_time_minutes >= 0)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `chk_missions_dest_shape` | `CHECK (destination_kind::text = 'LOCATION'::text AND destination_location_id IS NOT NULL AND destination_address IS NULL OR destination_kind::text = 'ADDRESS'::text AND destination_location_id IS NULL AND destination_address IS NOT NULL)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `chk_missions_points_shape` | `CHECK (origin_kind::text = 'LOCATION'::text AND origin_location_id IS NOT NULL AND origin_address IS NULL OR origin_kind::text = 'ADDRESS'::text AND origin_location_id IS NULL AND origin_address IS NOT NULL)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `chk_missions_reservation_required` | `CHECK (reservation_id IS NOT NULL OR type::text = 'REPOSITIONING'::text)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `chk_missions_window` | `CHECK (planned_end > planned_start)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_destination_kind_check` | `CHECK (destination_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_distance_km_check` | `CHECK (distance_km IS NULL OR distance_km >= 0::numeric)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_origin_kind_check` | `CHECK (origin_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_revision_check` | `CHECK (revision >= 1)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_state_check` | `CHECK (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_type_check` | `CHECK (type::text = ANY (ARRAY['DELIVERY'::character varying, 'COLLECTION'::character varying, 'REPOSITIONING'::character varying]::text[]))` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `chk_notification_audience` | `CHECK (audience::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying, 'user'::character varying]::text[]))` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `chk_notification_internal_url` | `CHECK (action_url IS NULL OR "left"(action_url::text, 1) = '/'::text AND "left"(action_url::text, 2) <> '//'::text)` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `user_notifications_category_check` | `CHECK (category::text = ANY (ARRAY['reservations'::character varying, 'rentals'::character varying, 'payments'::character varying, 'security'::character varying, 'fleet'::character varying, 'general'::character varying]::text[]))` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `user_notifications_priority_check` | `CHECK (priority::text = ANY (ARRAY['info'::character varying, 'success'::character varying, 'warning'::character varying, 'critical'::character varying]::text[]))` |
| [`users`](DATA_DICTIONARY.md#table-users) | `chk_users_password` | `CHECK (status = 'invited'::account_status OR password_hash IS NOT NULL)` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `chk_editorial_body` | `CHECK (length(btrim(body)) > 0)` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `chk_editorial_headline` | `CHECK (length(btrim(headline::text)) > 0)` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `chk_editorial_language` | `CHECK (language ~ '^[a-z]{2}$'::text)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_event_kind_check` | `CHECK (event_kind::text = ANY (ARRAY['reservation_pickup'::character varying, 'reservation_return'::character varying, 'mission_parked_confirmed'::character varying, 'mission_reposition'::character varying, 'admin_manual'::character varying, 'maintenance'::character varying, 'correction'::character varying]::text[]))` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_source_check` | `CHECK (source::text = ANY (ARRAY['system'::character varying, 'driver'::character varying, 'admin'::character varying]::text[]))` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_final_fuel_level_pct_check` | `CHECK (final_fuel_level_pct IS NULL OR final_fuel_level_pct >= 0 AND final_fuel_level_pct <= 100)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_final_mileage_km_check` | `CHECK (final_mileage_km IS NULL OR final_mileage_km >= 0)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_status_check` | `CHECK (status::text = ANY (ARRAY['awaiting_preparation'::character varying, 'inspection'::character varying, 'cleaning'::character varying, 'maintenance_if_required'::character varying, 'final_quality_check'::character varying, 'ready_for_service'::character varying, 'blocked'::character varying, 'requires_additional_repair'::character varying, 'failed_quality_check'::character varying, 'cancelled'::character varying]::text[]))` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `chk_agency_return_location` | `CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `chk_return_location_shape` | `CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `chk_return_scenario_collection` | `CHECK (scenario::text = 'AGENCY'::text AND collection_id IS NULL OR scenario::text = 'COLLECTION'::text AND collection_id IS NOT NULL)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_overdue_minutes_check` | `CHECK (overdue_minutes IS NULL OR overdue_minutes >= 0)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_scenario_check` | `CHECK (scenario::text = ANY (ARRAY['AGENCY'::character varying, 'COLLECTION'::character varying]::text[]))` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_status_check` | `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'vehicle_received'::character varying, 'inspection_in_progress'::character varying, 'inspection_completed'::character varying, 'additional_info_required'::character varying, 'management_review'::character varying, 'disputed'::character varying, 'rejected_correction'::character varying, 'validated'::character varying, 'pending_settlement'::character varying, 'closed'::character varying]::text[]))` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `chk_review_service_pair` | `CHECK ((service_rating IS NULL) = (service_comment IS NULL))` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `chk_review_service_rating` | `CHECK (service_rating IS NULL OR service_rating >= 1 AND service_rating <= 5)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `chk_review_target` | `CHECK (rental_id IS NOT NULL OR reservation_id IS NOT NULL)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_rating_check` | `CHECK (rating >= 1 AND rating <= 5)` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `chk_unavail_dates` | `CHECK (ends_at > starts_at)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_acceleration_0_100_check` | `CHECK (acceleration_0_100 > 0::numeric)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_consumption_l_100km_check` | `CHECK (consumption_l_100km > 0::numeric)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_daily_price_check` | `CHECK (daily_price > 0::numeric)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_edition_size_check` | `CHECK (edition_size > 0)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_manufacture_year_check` | `CHECK (manufacture_year >= 1990 AND manufacture_year <= 2100)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_mileage_km_check` | `CHECK (mileage_km >= 0)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_power_hp_check` | `CHECK (power_hp > 0)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_seats_check` | `CHECK (seats >= 1 AND seats <= 9)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_security_deposit_check` | `CHECK (security_deposit >= 0::numeric)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_top_speed_kmh_check` | `CHECK (top_speed_kmh > 0)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_torque_nm_check` | `CHECK (torque_nm > 0)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_vehicle_value_check` | `CHECK (vehicle_value > 0::numeric)` |

## Unique Constraints

| Table | Constraint Name | Definition |
| :--- | :--- | :--- |
| [`admin_security_enrollments`](DATA_DICTIONARY.md#table-admin_security_enrollments) | `admin_security_enrollments_token_hash_key` | `UNIQUE (token_hash)` |
| [`brands`](DATA_DICTIONARY.md#table-brands) | `brands_name_key` | `UNIQUE (name)` |
| [`categories`](DATA_DICTIONARY.md#table-categories) | `categories_name_key` | `UNIQUE (name)` |
| [`collection_events`](DATA_DICTIONARY.md#table-collection_events) | `uq_collection_event_seq` | `UNIQUE (collection_id, seq)` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_reference_key` | `UNIQUE (reference)` |
| [`customer_handover_events`](DATA_DICTIONARY.md#table-customer_handover_events) | `uq_customer_handover_event_seq` | `UNIQUE (handover_id, seq)` |
| [`customer_profiles`](DATA_DICTIONARY.md#table-customer_profiles) | `uq_license` | `UNIQUE (license_country, license_number)` |
| [`delay_events`](DATA_DICTIONARY.md#table-delay_events) | `uq_delay_event_seq` | `UNIQUE (delay_id, seq)` |
| [`document_events`](DATA_DICTIONARY.md#table-document_events) | `uq_document_event_seq` | `UNIQUE (document_id, seq)` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_storage_path_key` | `UNIQUE (storage_path)` |
| [`incident_events`](DATA_DICTIONARY.md#table-incident_events) | `uq_incident_event_seq` | `UNIQUE (incident_id, seq)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_reference_key` | `UNIQUE (reference)` |
| [`inspection_photos`](DATA_DICTIONARY.md#table-inspection_photos) | `inspection_photos_photo_path_key` | `UNIQUE (photo_path)` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `uq_inspection_per_type` | `UNIQUE (rental_id, type)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_invoice_number_key` | `UNIQUE (invoice_number)` |
| [`location_hours`](DATA_DICTIONARY.md#table-location_hours) | `uq_location_hours` | `UNIQUE (location_id, date)` |
| [`mission_events`](DATA_DICTIONARY.md#table-mission_events) | `uq_mission_event_seq` | `UNIQUE (mission_id, seq)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_reference_key` | `UNIQUE (reference)` |
| [`one_time_tokens`](DATA_DICTIONARY.md#table-one_time_tokens) | `one_time_tokens_token_hash_key` | `UNIQUE (token_hash)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_reference_key` | `UNIQUE (reference)` |
| [`passkey_credentials`](DATA_DICTIONARY.md#table-passkey_credentials) | `passkey_credentials_credential_id_key` | `UNIQUE (credential_id)` |
| [`premium_extras`](DATA_DICTIONARY.md#table-premium_extras) | `premium_extras_code_key` | `UNIQUE (code)` |
| [`preparation_cleaning_tasks`](DATA_DICTIONARY.md#table-preparation_cleaning_tasks) | `uq_cleaning_task` | `UNIQUE (preparation_id, task_key)` |
| [`preparation_events`](DATA_DICTIONARY.md#table-preparation_events) | `uq_prep_event_seq` | `UNIQUE (preparation_id, seq)` |
| [`reassignment_events`](DATA_DICTIONARY.md#table-reassignment_events) | `uq_reassignment_event_seq` | `UNIQUE (reassignment_id, seq)` |
| [`refresh_tokens`](DATA_DICTIONARY.md#table-refresh_tokens) | `refresh_tokens_token_hash_key` | `UNIQUE (token_hash)` |
| [`relocation_events`](DATA_DICTIONARY.md#table-relocation_events) | `uq_relocation_event_seq` | `UNIQUE (relocation_id, seq)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_code_key` | `UNIQUE (code)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_contract_number_key` | `UNIQUE (contract_number)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_reservation_id_key` | `UNIQUE (reservation_id)` |
| [`reservation_service_point_revisions`](DATA_DICTIONARY.md#table-reservation_service_point_revisions) | `uq_service_point_revision` | `UNIQUE (reservation_id, direction, revision)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_reservation_number_key` | `UNIQUE (reservation_number)` |
| [`return_events`](DATA_DICTIONARY.md#table-return_events) | `uq_return_event_seq` | `UNIQUE (return_id, seq)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_return_id_key` | `UNIQUE (return_id)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_rental_id_key` | `UNIQUE (rental_id)` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `service_zones_code_key` | `UNIQUE (code)` |
| [`stripe_processed_events`](DATA_DICTIONARY.md#table-stripe_processed_events) | `stripe_processed_events_event_id_key` | `UNIQUE (event_id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_mission_number_key` | `UNIQUE (mission_number)` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `uq_user_notification_event` | `UNIQUE (recipient_id, event_key)` |
| [`users`](DATA_DICTIONARY.md#table-users) | `users_email_key` | `UNIQUE (email)` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `uq_editorial_review_vehicle_language` | `UNIQUE (vehicle_id, language)` |
| [`vehicle_models`](DATA_DICTIONARY.md#table-vehicle_models) | `uq_model` | `UNIQUE (brand_id, name)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_reference_key` | `UNIQUE (reference)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_reference_key` | `UNIQUE (reference)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_rental_id_key` | `UNIQUE (rental_id)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_license_plate_key` | `UNIQUE (license_plate)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_vin_key` | `UNIQUE (vin)` |
| [`webauthn_challenges`](DATA_DICTIONARY.md#table-webauthn_challenges) | `webauthn_challenges_challenge_key` | `UNIQUE (challenge)` |

## Primary Keys

| Table | Constraint Name | Definition |
| :--- | :--- | :--- |
| [`additional_charges`](DATA_DICTIONARY.md#table-additional_charges) | `additional_charges_pkey` | `PRIMARY KEY (id)` |
| [`admin_mfa_elevations`](DATA_DICTIONARY.md#table-admin_mfa_elevations) | `admin_mfa_elevations_pkey` | `PRIMARY KEY (id)` |
| [`admin_security_enrollments`](DATA_DICTIONARY.md#table-admin_security_enrollments) | `admin_security_enrollments_pkey` | `PRIMARY KEY (id)` |
| [`agency_staff_assignments`](DATA_DICTIONARY.md#table-agency_staff_assignments) | `agency_staff_assignments_pkey` | `PRIMARY KEY (user_id, agency_id)` |
| [`audit_logs`](DATA_DICTIONARY.md#table-audit_logs) | `audit_logs_pkey` | `PRIMARY KEY (id)` |
| [`brands`](DATA_DICTIONARY.md#table-brands) | `brands_pkey` | `PRIMARY KEY (id)` |
| [`categories`](DATA_DICTIONARY.md#table-categories) | `categories_pkey` | `PRIMARY KEY (id)` |
| [`collection_events`](DATA_DICTIONARY.md#table-collection_events) | `collection_events_pkey` | `PRIMARY KEY (id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_pkey` | `PRIMARY KEY (id)` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_pkey` | `PRIMARY KEY (id)` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_pkey` | `PRIMARY KEY (id)` |
| [`customer_handover_events`](DATA_DICTIONARY.md#table-customer_handover_events) | `customer_handover_events_pkey` | `PRIMARY KEY (id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_pkey` | `PRIMARY KEY (id)` |
| [`customer_profiles`](DATA_DICTIONARY.md#table-customer_profiles) | `customer_profiles_pkey` | `PRIMARY KEY (user_id)` |
| [`delay_contact_attempts`](DATA_DICTIONARY.md#table-delay_contact_attempts) | `delay_contact_attempts_pkey` | `PRIMARY KEY (id)` |
| [`delay_events`](DATA_DICTIONARY.md#table-delay_events) | `delay_events_pkey` | `PRIMARY KEY (id)` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_pkey` | `PRIMARY KEY (id)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_pkey` | `PRIMARY KEY (id)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_pkey` | `PRIMARY KEY (id)` |
| [`document_events`](DATA_DICTIONARY.md#table-document_events) | `document_events_pkey` | `PRIMARY KEY (id)` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_pkey` | `PRIMARY KEY (id)` |
| [`driver_profiles`](DATA_DICTIONARY.md#table-driver_profiles) | `driver_profiles_pkey` | `PRIMARY KEY (user_id)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_pkey` | `PRIMARY KEY (id)` |
| [`favorite_vehicles`](DATA_DICTIONARY.md#table-favorite_vehicles) | `favorite_vehicles_pkey` | `PRIMARY KEY (customer_id, vehicle_id)` |
| [`incident_damages`](DATA_DICTIONARY.md#table-incident_damages) | `incident_damages_pkey` | `PRIMARY KEY (id)` |
| [`incident_events`](DATA_DICTIONARY.md#table-incident_events) | `incident_events_pkey` | `PRIMARY KEY (id)` |
| [`incident_evidence`](DATA_DICTIONARY.md#table-incident_evidence) | `incident_evidence_pkey` | `PRIMARY KEY (id)` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_pkey` | `PRIMARY KEY (id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_pkey` | `PRIMARY KEY (id)` |
| [`inspection_damages`](DATA_DICTIONARY.md#table-inspection_damages) | `inspection_damages_pkey` | `PRIMARY KEY (id)` |
| [`inspection_photos`](DATA_DICTIONARY.md#table-inspection_photos) | `inspection_photos_pkey` | `PRIMARY KEY (id)` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_pkey` | `PRIMARY KEY (id)` |
| [`invoice_items`](DATA_DICTIONARY.md#table-invoice_items) | `invoice_items_pkey` | `PRIMARY KEY (id)` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_pkey` | `PRIMARY KEY (id)` |
| [`location_hours`](DATA_DICTIONARY.md#table-location_hours) | `location_hours_pkey` | `PRIMARY KEY (id)` |
| [`mfa_recovery_codes`](DATA_DICTIONARY.md#table-mfa_recovery_codes) | `mfa_recovery_codes_pkey` | `PRIMARY KEY (id)` |
| [`mfa_verification_attempts`](DATA_DICTIONARY.md#table-mfa_verification_attempts) | `mfa_verification_attempts_pkey` | `PRIMARY KEY (id)` |
| [`mission_events`](DATA_DICTIONARY.md#table-mission_events) | `mission_events_pkey` | `PRIMARY KEY (id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_pkey` | `PRIMARY KEY (id)` |
| [`notification_delivery_logs`](DATA_DICTIONARY.md#table-notification_delivery_logs) | `notification_delivery_logs_pkey` | `PRIMARY KEY (id)` |
| [`notification_preferences`](DATA_DICTIONARY.md#table-notification_preferences) | `notification_preferences_pkey` | `PRIMARY KEY (user_id)` |
| [`notifications`](DATA_DICTIONARY.md#table-notifications) | `notifications_pkey` | `PRIMARY KEY (id)` |
| [`one_time_tokens`](DATA_DICTIONARY.md#table-one_time_tokens) | `one_time_tokens_pkey` | `PRIMARY KEY (id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_pkey` | `PRIMARY KEY (id)` |
| [`passkey_credentials`](DATA_DICTIONARY.md#table-passkey_credentials) | `passkey_credentials_pkey` | `PRIMARY KEY (id)` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `payments_pkey` | `PRIMARY KEY (id)` |
| [`platform_settings`](DATA_DICTIONARY.md#table-platform_settings) | `platform_settings_pkey` | `PRIMARY KEY (key)` |
| [`premium_extras`](DATA_DICTIONARY.md#table-premium_extras) | `premium_extras_pkey` | `PRIMARY KEY (id)` |
| [`premium_promotions`](DATA_DICTIONARY.md#table-premium_promotions) | `premium_promotions_pkey` | `PRIMARY KEY (code)` |
| [`preparation_cleaning_tasks`](DATA_DICTIONARY.md#table-preparation_cleaning_tasks) | `preparation_cleaning_tasks_pkey` | `PRIMARY KEY (id)` |
| [`preparation_events`](DATA_DICTIONARY.md#table-preparation_events) | `preparation_events_pkey` | `PRIMARY KEY (id)` |
| [`preparation_evidence`](DATA_DICTIONARY.md#table-preparation_evidence) | `preparation_evidence_pkey` | `PRIMARY KEY (id)` |
| [`reassignment_events`](DATA_DICTIONARY.md#table-reassignment_events) | `reassignment_events_pkey` | `PRIMARY KEY (id)` |
| [`refresh_tokens`](DATA_DICTIONARY.md#table-refresh_tokens) | `refresh_tokens_pkey` | `PRIMARY KEY (id)` |
| [`relocation_events`](DATA_DICTIONARY.md#table-relocation_events) | `relocation_events_pkey` | `PRIMARY KEY (id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_pkey` | `PRIMARY KEY (id)` |
| [`rental_extension_request_events`](DATA_DICTIONARY.md#table-rental_extension_request_events) | `rental_extension_request_events_pkey` | `PRIMARY KEY (id)` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_pkey` | `PRIMARY KEY (id)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_pkey` | `PRIMARY KEY (id)` |
| [`rental_fee_policy`](DATA_DICTIONARY.md#table-rental_fee_policy) | `rental_fee_policy_pkey` | `PRIMARY KEY (id)` |
| [`rental_locations`](DATA_DICTIONARY.md#table-rental_locations) | `rental_locations_pkey` | `PRIMARY KEY (id)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_pkey` | `PRIMARY KEY (id)` |
| [`reservation_checkin_credentials`](DATA_DICTIONARY.md#table-reservation_checkin_credentials) | `reservation_checkin_credentials_pkey` | `PRIMARY KEY (reservation_id)` |
| [`reservation_extras`](DATA_DICTIONARY.md#table-reservation_extras) | `reservation_extras_pkey` | `PRIMARY KEY (reservation_id, extra_id)` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_pkey` | `PRIMARY KEY (reservation_id)` |
| [`reservation_service_point_revisions`](DATA_DICTIONARY.md#table-reservation_service_point_revisions) | `reservation_service_point_revisions_pkey` | `PRIMARY KEY (id)` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `reservation_service_points_pkey` | `PRIMARY KEY (reservation_id, direction)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_pkey` | `PRIMARY KEY (id)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_pkey` | `PRIMARY KEY (id)` |
| [`return_events`](DATA_DICTIONARY.md#table-return_events) | `return_events_pkey` | `PRIMARY KEY (id)` |
| [`return_evidence`](DATA_DICTIONARY.md#table-return_evidence) | `return_evidence_pkey` | `PRIMARY KEY (id)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_pkey` | `PRIMARY KEY (id)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_pkey` | `PRIMARY KEY (id)` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `service_zones_pkey` | `PRIMARY KEY (id)` |
| [`stripe_processed_events`](DATA_DICTIONARY.md#table-stripe_processed_events) | `stripe_processed_events_pkey` | `PRIMARY KEY (id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_pkey` | `PRIMARY KEY (id)` |
| [`typeorm_migrations`](DATA_DICTIONARY.md#table-typeorm_migrations) | `PK_bb2f075707dd300ba86d0208923` | `PRIMARY KEY (id)` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `user_notifications_pkey` | `PRIMARY KEY (id)` |
| [`users`](DATA_DICTIONARY.md#table-users) | `users_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `vehicle_editorial_reviews_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_images`](DATA_DICTIONARY.md#table-vehicle_images) | `vehicle_images_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_maintenance_logs`](DATA_DICTIONARY.md#table-vehicle_maintenance_logs) | `vehicle_maintenance_logs_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_models`](DATA_DICTIONARY.md#table-vehicle_models) | `vehicle_models_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_rental_locations`](DATA_DICTIONARY.md#table-vehicle_rental_locations) | `vehicle_rental_locations_pkey` | `PRIMARY KEY (vehicle_id, location_id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `vehicle_unavailability_pkey` | `PRIMARY KEY (id)` |
| [`vehicle_unavailability_audit`](DATA_DICTIONARY.md#table-vehicle_unavailability_audit) | `vehicle_unavailability_audit_pkey` | `PRIMARY KEY (id)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_pkey` | `PRIMARY KEY (id)` |
| [`webauthn_challenges`](DATA_DICTIONARY.md#table-webauthn_challenges) | `webauthn_challenges_pkey` | `PRIMARY KEY (id)` |

## Foreign Key Constraints

| Table | Constraint Name | Definition |
| :--- | :--- | :--- |
| [`additional_charges`](DATA_DICTIONARY.md#table-additional_charges) | `additional_charges_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`additional_charges`](DATA_DICTIONARY.md#table-additional_charges) | `additional_charges_inspection_damage_id_fkey` | `FOREIGN KEY (inspection_damage_id) REFERENCES inspection_damages(id) ON DELETE SET NULL` |
| [`additional_charges`](DATA_DICTIONARY.md#table-additional_charges) | `additional_charges_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE` |
| [`admin_mfa_elevations`](DATA_DICTIONARY.md#table-admin_mfa_elevations) | `admin_mfa_elevations_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`admin_security_enrollments`](DATA_DICTIONARY.md#table-admin_security_enrollments) | `admin_security_enrollments_issued_by_fkey` | `FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`admin_security_enrollments`](DATA_DICTIONARY.md#table-admin_security_enrollments) | `admin_security_enrollments_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`agency_staff_assignments`](DATA_DICTIONARY.md#table-agency_staff_assignments) | `agency_staff_assignments_agency_id_fkey` | `FOREIGN KEY (agency_id) REFERENCES rental_locations(id) ON DELETE RESTRICT` |
| [`agency_staff_assignments`](DATA_DICTIONARY.md#table-agency_staff_assignments) | `agency_staff_assignments_assigned_by_fkey` | `FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT` |
| [`agency_staff_assignments`](DATA_DICTIONARY.md#table-agency_staff_assignments) | `agency_staff_assignments_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT` |
| [`audit_logs`](DATA_DICTIONARY.md#table-audit_logs) | `audit_logs_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL` |
| [`collection_events`](DATA_DICTIONARY.md#table-collection_events) | `collection_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`collection_events`](DATA_DICTIONARY.md#table-collection_events) | `collection_events_collection_id_fkey` | `FOREIGN KEY (collection_id) REFERENCES collection_requests(id) ON DELETE RESTRICT` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_collected_by_fkey` | `FOREIGN KEY (collected_by) REFERENCES users(id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_destination_location_id_fkey` | `FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_pickup_location_id_fkey` | `FOREIGN KEY (pickup_location_id) REFERENCES rental_locations(id)` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`collection_requests`](DATA_DICTIONARY.md#table-collection_requests) | `collection_requests_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_document_id_fkey` | `FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_invoice_id_fkey` | `FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_issued_by_fkey` | `FOREIGN KEY (issued_by) REFERENCES users(id)` |
| [`credit_notes`](DATA_DICTIONARY.md#table-credit_notes) | `credit_notes_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`customer_email_outbox`](DATA_DICTIONARY.md#table-customer_email_outbox) | `customer_email_outbox_notification_id_fkey` | `FOREIGN KEY (notification_id) REFERENCES user_notifications(id) ON DELETE SET NULL` |
| [`customer_handover_events`](DATA_DICTIONARY.md#table-customer_handover_events) | `customer_handover_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`customer_handover_events`](DATA_DICTIONARY.md#table-customer_handover_events) | `customer_handover_events_handover_id_fkey` | `FOREIGN KEY (handover_id) REFERENCES customer_handovers(id) ON DELETE CASCADE` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_approved_by_fkey` | `FOREIGN KEY (approved_by) REFERENCES users(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_failed_by_fkey` | `FOREIGN KEY (failed_by) REFERENCES users(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_inspected_by_fkey` | `FOREIGN KEY (inspected_by) REFERENCES users(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_signed_by_fkey` | `FOREIGN KEY (signed_by) REFERENCES users(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_started_by_fkey` | `FOREIGN KEY (started_by) REFERENCES users(id)` |
| [`customer_handovers`](DATA_DICTIONARY.md#table-customer_handovers) | `customer_handovers_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`customer_profiles`](DATA_DICTIONARY.md#table-customer_profiles) | `customer_profiles_license_verified_by_fkey` | `FOREIGN KEY (license_verified_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`customer_profiles`](DATA_DICTIONARY.md#table-customer_profiles) | `customer_profiles_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`delay_contact_attempts`](DATA_DICTIONARY.md#table-delay_contact_attempts) | `delay_contact_attempts_attempted_by_fkey` | `FOREIGN KEY (attempted_by) REFERENCES users(id)` |
| [`delay_contact_attempts`](DATA_DICTIONARY.md#table-delay_contact_attempts) | `delay_contact_attempts_delay_id_fkey` | `FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE CASCADE` |
| [`delay_events`](DATA_DICTIONARY.md#table-delay_events) | `delay_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`delay_events`](DATA_DICTIONARY.md#table-delay_events) | `delay_events_delay_id_fkey` | `FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE RESTRICT` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_delay_id_fkey` | `FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE RESTRICT` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_driver_user_id_fkey` | `FOREIGN KEY (driver_user_id) REFERENCES users(id)` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`delay_reschedules`](DATA_DICTIONARY.md#table-delay_reschedules) | `delay_reschedules_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `delivery_pricing_rules_zone_id_fkey` | `FOREIGN KEY (zone_id) REFERENCES service_zones(id) ON DELETE CASCADE` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_accepted_reservation_id_fkey` | `FOREIGN KEY (accepted_reservation_id) REFERENCES reservations(id)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_created_for_fkey` | `FOREIGN KEY (created_for) REFERENCES users(id)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`delivery_quotes`](DATA_DICTIONARY.md#table-delivery_quotes) | `delivery_quotes_zone_id_fkey` | `FOREIGN KEY (zone_id) REFERENCES service_zones(id)` |
| [`document_events`](DATA_DICTIONARY.md#table-document_events) | `document_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`document_events`](DATA_DICTIONARY.md#table-document_events) | `document_events_document_id_fkey` | `FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_generated_by_fkey` | `FOREIGN KEY (generated_by) REFERENCES users(id)` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_invoice_id_fkey` | `FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_revoked_by_fkey` | `FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_signed_by_fkey` | `FOREIGN KEY (signed_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`documents`](DATA_DICTIONARY.md#table-documents) | `documents_supersedes_id_fkey` | `FOREIGN KEY (supersedes_id) REFERENCES documents(id) ON DELETE SET NULL` |
| [`driver_profiles`](DATA_DICTIONARY.md#table-driver_profiles) | `driver_profiles_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`driver_shifts`](DATA_DICTIONARY.md#table-driver_shifts) | `driver_shifts_driver_id_fkey` | `FOREIGN KEY (driver_id) REFERENCES driver_profiles(user_id) ON DELETE CASCADE` |
| [`favorite_vehicles`](DATA_DICTIONARY.md#table-favorite_vehicles) | `favorite_vehicles_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`favorite_vehicles`](DATA_DICTIONARY.md#table-favorite_vehicles) | `favorite_vehicles_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`incident_damages`](DATA_DICTIONARY.md#table-incident_damages) | `incident_damages_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE` |
| [`incident_damages`](DATA_DICTIONARY.md#table-incident_damages) | `incident_damages_reference_inspection_id_fkey` | `FOREIGN KEY (reference_inspection_id) REFERENCES inspections(id)` |
| [`incident_damages`](DATA_DICTIONARY.md#table-incident_damages) | `incident_damages_reviewed_by_fkey` | `FOREIGN KEY (reviewed_by) REFERENCES users(id)` |
| [`incident_events`](DATA_DICTIONARY.md#table-incident_events) | `incident_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`incident_events`](DATA_DICTIONARY.md#table-incident_events) | `incident_events_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT` |
| [`incident_evidence`](DATA_DICTIONARY.md#table-incident_evidence) | `incident_evidence_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE` |
| [`incident_evidence`](DATA_DICTIONARY.md#table-incident_evidence) | `incident_evidence_uploaded_by_fkey` | `FOREIGN KEY (uploaded_by) REFERENCES users(id)` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_unavailability_id_fkey` | `FOREIGN KEY (unavailability_id) REFERENCES vehicle_unavailability(id)` |
| [`incident_vehicle_actions`](DATA_DICTIONARY.md#table-incident_vehicle_actions) | `incident_vehicle_actions_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_closed_by_fkey` | `FOREIGN KEY (closed_by) REFERENCES users(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_location_id_fkey` | `FOREIGN KEY (location_id) REFERENCES rental_locations(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_reported_by_fkey` | `FOREIGN KEY (reported_by) REFERENCES users(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_resolved_by_fkey` | `FOREIGN KEY (resolved_by) REFERENCES users(id)` |
| [`incidents`](DATA_DICTIONARY.md#table-incidents) | `incidents_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`inspection_damages`](DATA_DICTIONARY.md#table-inspection_damages) | `inspection_damages_inspection_id_fkey` | `FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE` |
| [`inspection_photos`](DATA_DICTIONARY.md#table-inspection_photos) | `inspection_photos_inspection_id_fkey` | `FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE RESTRICT` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_performed_by_fkey` | `FOREIGN KEY (performed_by) REFERENCES users(id)` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `inspections_transport_mission_id_fkey` | `FOREIGN KEY (transport_mission_id) REFERENCES transport_missions(id)` |
| [`invoice_items`](DATA_DICTIONARY.md#table-invoice_items) | `invoice_items_additional_charge_id_fkey` | `FOREIGN KEY (additional_charge_id) REFERENCES additional_charges(id) ON DELETE SET NULL` |
| [`invoice_items`](DATA_DICTIONARY.md#table-invoice_items) | `invoice_items_invoice_id_fkey` | `FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_issued_by_fkey` | `FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `invoices_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`location_hours`](DATA_DICTIONARY.md#table-location_hours) | `location_hours_location_id_fkey` | `FOREIGN KEY (location_id) REFERENCES rental_locations(id) ON DELETE CASCADE` |
| [`mfa_recovery_codes`](DATA_DICTIONARY.md#table-mfa_recovery_codes) | `mfa_recovery_codes_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`mfa_verification_attempts`](DATA_DICTIONARY.md#table-mfa_verification_attempts) | `mfa_verification_attempts_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`mission_events`](DATA_DICTIONARY.md#table-mission_events) | `mission_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`mission_events`](DATA_DICTIONARY.md#table-mission_events) | `mission_events_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id) ON DELETE CASCADE` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_delay_id_fkey` | `FOREIGN KEY (delay_id) REFERENCES operational_delays(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_last_known_location_id_fkey` | `FOREIGN KEY (last_known_location_id) REFERENCES rental_locations(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_linked_previous_mission_id_fkey` | `FOREIGN KEY (linked_previous_mission_id) REFERENCES transport_missions(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_original_driver_id_fkey` | `FOREIGN KEY (original_driver_id) REFERENCES users(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_replacement_driver_id_fkey` | `FOREIGN KEY (replacement_driver_id) REFERENCES users(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_replacement_mission_id_fkey` | `FOREIGN KEY (replacement_mission_id) REFERENCES transport_missions(id)` |
| [`mission_reassignments`](DATA_DICTIONARY.md#table-mission_reassignments) | `mission_reassignments_requested_by_fkey` | `FOREIGN KEY (requested_by) REFERENCES users(id)` |
| [`notification_delivery_logs`](DATA_DICTIONARY.md#table-notification_delivery_logs) | `notification_delivery_logs_notification_id_fkey` | `FOREIGN KEY (notification_id) REFERENCES user_notifications(id) ON DELETE CASCADE` |
| [`notification_preferences`](DATA_DICTIONARY.md#table-notification_preferences) | `notification_preferences_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`notifications`](DATA_DICTIONARY.md#table-notifications) | `notifications_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`one_time_tokens`](DATA_DICTIONARY.md#table-one_time_tokens) | `one_time_tokens_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_collection_id_fkey` | `FOREIGN KEY (collection_id) REFERENCES collection_requests(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_handover_id_fkey` | `FOREIGN KEY (handover_id) REFERENCES customer_handovers(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_relocation_id_fkey` | `FOREIGN KEY (relocation_id) REFERENCES relocation_requests(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_reported_by_fkey` | `FOREIGN KEY (reported_by) REFERENCES users(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_resolved_by_fkey` | `FOREIGN KEY (resolved_by) REFERENCES users(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_responsible_user_id_fkey` | `FOREIGN KEY (responsible_user_id) REFERENCES users(id)` |
| [`operational_delays`](DATA_DICTIONARY.md#table-operational_delays) | `operational_delays_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`passkey_credentials`](DATA_DICTIONARY.md#table-passkey_credentials) | `passkey_credentials_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `payments_recorded_by_fkey` | `FOREIGN KEY (recorded_by) REFERENCES users(id)` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `payments_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `payments_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`platform_settings`](DATA_DICTIONARY.md#table-platform_settings) | `platform_settings_updated_by_fkey` | `FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`preparation_cleaning_tasks`](DATA_DICTIONARY.md#table-preparation_cleaning_tasks) | `preparation_cleaning_tasks_completed_by_fkey` | `FOREIGN KEY (completed_by) REFERENCES users(id)` |
| [`preparation_cleaning_tasks`](DATA_DICTIONARY.md#table-preparation_cleaning_tasks) | `preparation_cleaning_tasks_preparation_id_fkey` | `FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE CASCADE` |
| [`preparation_events`](DATA_DICTIONARY.md#table-preparation_events) | `preparation_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`preparation_events`](DATA_DICTIONARY.md#table-preparation_events) | `preparation_events_preparation_id_fkey` | `FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE RESTRICT` |
| [`preparation_evidence`](DATA_DICTIONARY.md#table-preparation_evidence) | `preparation_evidence_preparation_id_fkey` | `FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE CASCADE` |
| [`preparation_evidence`](DATA_DICTIONARY.md#table-preparation_evidence) | `preparation_evidence_uploaded_by_fkey` | `FOREIGN KEY (uploaded_by) REFERENCES users(id)` |
| [`reassignment_events`](DATA_DICTIONARY.md#table-reassignment_events) | `reassignment_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`reassignment_events`](DATA_DICTIONARY.md#table-reassignment_events) | `reassignment_events_reassignment_id_fkey` | `FOREIGN KEY (reassignment_id) REFERENCES mission_reassignments(id) ON DELETE RESTRICT` |
| [`refresh_tokens`](DATA_DICTIONARY.md#table-refresh_tokens) | `refresh_tokens_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`relocation_events`](DATA_DICTIONARY.md#table-relocation_events) | `relocation_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`relocation_events`](DATA_DICTIONARY.md#table-relocation_events) | `relocation_events_relocation_id_fkey` | `FOREIGN KEY (relocation_id) REFERENCES relocation_requests(id) ON DELETE RESTRICT` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_delivered_by_fkey` | `FOREIGN KEY (delivered_by) REFERENCES users(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_destination_location_id_fkey` | `FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_origin_location_id_fkey` | `FOREIGN KEY (origin_location_id) REFERENCES rental_locations(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_pickup_by_fkey` | `FOREIGN KEY (pickup_by) REFERENCES users(id)` |
| [`relocation_requests`](DATA_DICTIONARY.md#table-relocation_requests) | `relocation_requests_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`rental_extension_request_events`](DATA_DICTIONARY.md#table-rental_extension_request_events) | `rental_extension_request_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`rental_extension_request_events`](DATA_DICTIONARY.md#table-rental_extension_request_events) | `rental_extension_request_events_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`rental_extension_request_events`](DATA_DICTIONARY.md#table-rental_extension_request_events) | `rental_extension_request_events_request_id_fkey` | `FOREIGN KEY (request_id) REFERENCES rental_extension_requests(id) ON DELETE RESTRICT` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id)` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_extension_id_fkey` | `FOREIGN KEY (extension_id) REFERENCES rental_extensions(id)` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`rental_extension_requests`](DATA_DICTIONARY.md#table-rental_extension_requests) | `rental_extension_requests_requested_by_fkey` | `FOREIGN KEY (requested_by) REFERENCES users(id)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_extended_by_fkey` | `FOREIGN KEY (extended_by) REFERENCES users(id)` |
| [`rental_extensions`](DATA_DICTIONARY.md#table-rental_extensions) | `rental_extensions_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_closed_by_fkey` | `FOREIGN KEY (closed_by) REFERENCES users(id)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_opened_by_fkey` | `FOREIGN KEY (opened_by) REFERENCES users(id)` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `rentals_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`reservation_checkin_credentials`](DATA_DICTIONARY.md#table-reservation_checkin_credentials) | `reservation_checkin_credentials_agency_id_fkey` | `FOREIGN KEY (agency_id) REFERENCES rental_locations(id) ON DELETE RESTRICT` |
| [`reservation_checkin_credentials`](DATA_DICTIONARY.md#table-reservation_checkin_credentials) | `reservation_checkin_credentials_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE RESTRICT` |
| [`reservation_checkin_credentials`](DATA_DICTIONARY.md#table-reservation_checkin_credentials) | `reservation_checkin_credentials_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`reservation_extras`](DATA_DICTIONARY.md#table-reservation_extras) | `reservation_extras_extra_id_fkey` | `FOREIGN KEY (extra_id) REFERENCES premium_extras(id)` |
| [`reservation_extras`](DATA_DICTIONARY.md#table-reservation_extras) | `reservation_extras_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_dropoff_location_id_fkey` | `FOREIGN KEY (dropoff_location_id) REFERENCES rental_locations(id) ON DELETE SET NULL` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_pickup_location_id_fkey` | `FOREIGN KEY (pickup_location_id) REFERENCES rental_locations(id) ON DELETE SET NULL` |
| [`reservation_preferences`](DATA_DICTIONARY.md#table-reservation_preferences) | `reservation_preferences_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE` |
| [`reservation_service_point_revisions`](DATA_DICTIONARY.md#table-reservation_service_point_revisions) | `fk_service_point_revision` | `FOREIGN KEY (reservation_id, direction) REFERENCES reservation_service_points(reservation_id, direction) ON DELETE CASCADE` |
| [`reservation_service_point_revisions`](DATA_DICTIONARY.md#table-reservation_service_point_revisions) | `reservation_service_point_revisions_changed_by_fkey` | `FOREIGN KEY (changed_by) REFERENCES users(id)` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `reservation_service_points_location_id_fkey` | `FOREIGN KEY (location_id) REFERENCES rental_locations(id)` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `reservation_service_points_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_archived_by_fkey` | `FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES customer_profiles(user_id)` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_handover_by_fkey` | `FOREIGN KEY (handover_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_return_confirmed_by_fkey` | `FOREIGN KEY (return_confirmed_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `reservations_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_incident_damage_id_fkey` | `FOREIGN KEY (incident_damage_id) REFERENCES incident_damages(id)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_reference_inspection_id_fkey` | `FOREIGN KEY (reference_inspection_id) REFERENCES inspections(id)` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_return_id_fkey` | `FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE` |
| [`return_damages`](DATA_DICTIONARY.md#table-return_damages) | `return_damages_reviewed_by_fkey` | `FOREIGN KEY (reviewed_by) REFERENCES users(id)` |
| [`return_events`](DATA_DICTIONARY.md#table-return_events) | `return_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`return_events`](DATA_DICTIONARY.md#table-return_events) | `return_events_return_id_fkey` | `FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE RESTRICT` |
| [`return_evidence`](DATA_DICTIONARY.md#table-return_evidence) | `return_evidence_inspection_id_fkey` | `FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE` |
| [`return_evidence`](DATA_DICTIONARY.md#table-return_evidence) | `return_evidence_return_id_fkey` | `FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE` |
| [`return_evidence`](DATA_DICTIONARY.md#table-return_evidence) | `return_evidence_uploaded_by_fkey` | `FOREIGN KEY (uploaded_by) REFERENCES users(id)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_inspection_id_fkey` | `FOREIGN KEY (inspection_id) REFERENCES inspections(id)` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_return_id_fkey` | `FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE` |
| [`return_inspections`](DATA_DICTIONARY.md#table-return_inspections) | `return_inspections_submitted_by_fkey` | `FOREIGN KEY (submitted_by) REFERENCES users(id)` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `security_deposits_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`stripe_processed_events`](DATA_DICTIONARY.md#table-stripe_processed_events) | `stripe_processed_events_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE SET NULL` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_assigned_driver_id_fkey` | `FOREIGN KEY (assigned_driver_id) REFERENCES users(id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_destination_location_id_fkey` | `FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_origin_location_id_fkey` | `FOREIGN KEY (origin_location_id) REFERENCES rental_locations(id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `transport_missions_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`user_notifications`](DATA_DICTIONARY.md#table-user_notifications) | `user_notifications_recipient_id_fkey` | `FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `vehicle_editorial_reviews_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicle_images`](DATA_DICTIONARY.md#table-vehicle_images) | `vehicle_images_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_actor_id_fkey` | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_from_location_id_fkey` | `FOREIGN KEY (from_location_id) REFERENCES rental_locations(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_mission_id_fkey` | `FOREIGN KEY (mission_id) REFERENCES transport_missions(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_to_location_id_fkey` | `FOREIGN KEY (to_location_id) REFERENCES rental_locations(id)` |
| [`vehicle_location_events`](DATA_DICTIONARY.md#table-vehicle_location_events) | `vehicle_location_events_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicle_maintenance_logs`](DATA_DICTIONARY.md#table-vehicle_maintenance_logs) | `vehicle_maintenance_logs_ended_by_fkey` | `FOREIGN KEY (ended_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`vehicle_maintenance_logs`](DATA_DICTIONARY.md#table-vehicle_maintenance_logs) | `vehicle_maintenance_logs_started_by_fkey` | `FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE SET NULL` |
| [`vehicle_maintenance_logs`](DATA_DICTIONARY.md#table-vehicle_maintenance_logs) | `vehicle_maintenance_logs_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicle_models`](DATA_DICTIONARY.md#table-vehicle_models) | `vehicle_models_brand_id_fkey` | `FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE RESTRICT` |
| [`vehicle_models`](DATA_DICTIONARY.md#table-vehicle_models) | `vehicle_models_category_id_fkey` | `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_cleaning_assigned_to_fkey` | `FOREIGN KEY (cleaning_assigned_to) REFERENCES users(id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_location_id_fkey` | `FOREIGN KEY (location_id) REFERENCES rental_locations(id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_preparation_unavailability_id_fkey` | `FOREIGN KEY (preparation_unavailability_id) REFERENCES vehicle_unavailability(id) ON DELETE SET NULL` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_quality_checked_by_fkey` | `FOREIGN KEY (quality_checked_by) REFERENCES users(id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_reintegrated_by_fkey` | `FOREIGN KEY (reintegrated_by) REFERENCES users(id)` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_return_id_fkey` | `FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE RESTRICT` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_return_inspection_id_fkey` | `FOREIGN KEY (return_inspection_id) REFERENCES return_inspections(id) ON DELETE SET NULL` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_superseded_by_id_fkey` | `FOREIGN KEY (superseded_by_id) REFERENCES vehicle_preparations(id) ON DELETE SET NULL` |
| [`vehicle_preparations`](DATA_DICTIONARY.md#table-vehicle_preparations) | `vehicle_preparations_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`vehicle_rental_locations`](DATA_DICTIONARY.md#table-vehicle_rental_locations) | `vehicle_rental_locations_location_id_fkey` | `FOREIGN KEY (location_id) REFERENCES rental_locations(id) ON DELETE CASCADE` |
| [`vehicle_rental_locations`](DATA_DICTIONARY.md#table-vehicle_rental_locations) | `vehicle_rental_locations_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_closed_by_fkey` | `FOREIGN KEY (closed_by) REFERENCES users(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_collection_id_fkey` | `FOREIGN KEY (collection_id) REFERENCES collection_requests(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_collection_mission_id_fkey` | `FOREIGN KEY (collection_mission_id) REFERENCES transport_missions(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE RESTRICT` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_decided_by_fkey` | `FOREIGN KEY (decided_by) REFERENCES users(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_incident_id_fkey` | `FOREIGN KEY (incident_id) REFERENCES incidents(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_inspection_id_fkey` | `FOREIGN KEY (inspection_id) REFERENCES inspections(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_responsible_employee_id_fkey` | `FOREIGN KEY (responsible_employee_id) REFERENCES users(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_return_location_id_fkey` | `FOREIGN KEY (return_location_id) REFERENCES rental_locations(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_validated_by_fkey` | `FOREIGN KEY (validated_by) REFERENCES users(id)` |
| [`vehicle_returns`](DATA_DICTIONARY.md#table-vehicle_returns) | `vehicle_returns_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_customer_id_fkey` | `FOREIGN KEY (customer_id) REFERENCES users(id)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_rental_id_fkey` | `FOREIGN KEY (rental_id) REFERENCES rentals(id)` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_reservation_id_fkey` | `FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE` |
| [`vehicle_reviews`](DATA_DICTIONARY.md#table-vehicle_reviews) | `vehicle_reviews_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `vehicle_unavailability_created_by_fkey` | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `vehicle_unavailability_vehicle_id_fkey` | `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_current_location_id_fkey` | `FOREIGN KEY (current_location_id) REFERENCES rental_locations(id)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_home_location_id_fkey` | `FOREIGN KEY (home_location_id) REFERENCES rental_locations(id)` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `vehicles_model_id_fkey` | `FOREIGN KEY (model_id) REFERENCES vehicle_models(id) ON DELETE RESTRICT` |
| [`webauthn_challenges`](DATA_DICTIONARY.md#table-webauthn_challenges) | `webauthn_challenges_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
