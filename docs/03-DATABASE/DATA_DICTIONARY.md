# Complete Data Dictionary (92 Live PostgreSQL Tables)

Exhaustive table-by-table dictionary covering every table in schema `public`, generated strictly from the live PostgreSQL `15+` catalog (`luxury_car_rental`).

## Quick Index by Domain

- **Authentication, Users & Customer Profiles:** [`users`](#table-users), [`customer_profiles`](#table-customer_profiles), [`driver_profiles`](#table-driver_profiles), [`refresh_tokens`](#table-refresh_tokens), [`one_time_tokens`](#table-one_time_tokens)
- **Zero-Trust MFA, Passkeys & Security Audit Logs:** [`passkey_credentials`](#table-passkey_credentials), [`webauthn_challenges`](#table-webauthn_challenges), [`mfa_recovery_codes`](#table-mfa_recovery_codes), [`mfa_verification_attempts`](#table-mfa_verification_attempts), [`admin_mfa_elevations`](#table-admin_mfa_elevations), [`admin_security_enrollments`](#table-admin_security_enrollments), [`audit_logs`](#table-audit_logs)
- **Vehicles, Brands, Categories, Models & Media:** [`brands`](#table-brands), [`categories`](#table-categories), [`vehicle_models`](#table-vehicle_models), [`vehicles`](#table-vehicles), [`vehicle_images`](#table-vehicle_images), [`vehicle_reviews`](#table-vehicle_reviews), [`vehicle_editorial_reviews`](#table-vehicle_editorial_reviews), [`favorite_vehicles`](#table-favorite_vehicles), [`vehicle_location_events`](#table-vehicle_location_events)
- **Vehicle Availability, Unavailability Blocks & Maintenance:** [`vehicle_unavailability`](#table-vehicle_unavailability), [`vehicle_unavailability_audit`](#table-vehicle_unavailability_audit), [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs)
- **Reservations, Check-In Credentials, Quotes & Extras:** [`reservations`](#table-reservations), [`reservation_preferences`](#table-reservation_preferences), [`reservation_service_points`](#table-reservation_service_points), [`reservation_service_point_revisions`](#table-reservation_service_point_revisions), [`reservation_checkin_credentials`](#table-reservation_checkin_credentials), [`premium_extras`](#table-premium_extras), [`premium_promotions`](#table-premium_promotions), [`reservation_extras`](#table-reservation_extras), [`delivery_quotes`](#table-delivery_quotes), [`delivery_pricing_rules`](#table-delivery_pricing_rules)
- **Payments, Security Deposits, Invoices & Documents:** [`payments`](#table-payments), [`security_deposits`](#table-security_deposits), [`additional_charges`](#table-additional_charges), [`invoices`](#table-invoices), [`invoice_items`](#table-invoice_items), [`credit_notes`](#table-credit_notes), [`stripe_processed_events`](#table-stripe_processed_events), [`documents`](#table-documents), [`document_events`](#table-document_events)
- **Rentals, Handover Inspections & Extensions:** [`rentals`](#table-rentals), [`rental_extensions`](#table-rental_extensions), [`rental_extension_requests`](#table-rental_extension_requests), [`rental_extension_request_events`](#table-rental_extension_request_events), [`rental_fee_policy`](#table-rental_fee_policy), [`inspections`](#table-inspections), [`inspection_photos`](#table-inspection_photos), [`inspection_damages`](#table-inspection_damages)
- **Vehicle Returns, Damage Inspection & Preparation:** [`vehicle_returns`](#table-vehicle_returns), [`return_inspections`](#table-return_inspections), [`return_damages`](#table-return_damages), [`return_events`](#table-return_events), [`return_evidence`](#table-return_evidence), [`vehicle_preparations`](#table-vehicle_preparations), [`preparation_cleaning_tasks`](#table-preparation_cleaning_tasks), [`preparation_events`](#table-preparation_events), [`preparation_evidence`](#table-preparation_evidence)
- **Operational Incidents & Vehicle Actions:** [`incidents`](#table-incidents), [`incident_damages`](#table-incident_damages), [`incident_events`](#table-incident_events), [`incident_evidence`](#table-incident_evidence), [`incident_vehicle_actions`](#table-incident_vehicle_actions)
- **Rental Locations, Service Zones, Dispatch & Delays:** [`rental_locations`](#table-rental_locations), [`location_hours`](#table-location_hours), [`vehicle_rental_locations`](#table-vehicle_rental_locations), [`agency_staff_assignments`](#table-agency_staff_assignments), [`driver_shifts`](#table-driver_shifts), [`service_zones`](#table-service_zones), [`transport_missions`](#table-transport_missions), [`mission_events`](#table-mission_events), [`mission_reassignments`](#table-mission_reassignments), [`reassignment_events`](#table-reassignment_events), [`relocation_requests`](#table-relocation_requests), [`relocation_events`](#table-relocation_events), [`customer_handovers`](#table-customer_handovers), [`customer_handover_events`](#table-customer_handover_events), [`collection_requests`](#table-collection_requests), [`collection_events`](#table-collection_events), [`operational_delays`](#table-operational_delays), [`delay_events`](#table-delay_events), [`delay_contact_attempts`](#table-delay_contact_attempts), [`delay_reschedules`](#table-delay_reschedules)
- **Notifications, User Inbox & Encrypted Email Outbox:** [`notifications`](#table-notifications), [`user_notifications`](#table-user_notifications), [`notification_preferences`](#table-notification_preferences), [`customer_email_outbox`](#table-customer_email_outbox), [`notification_delivery_logs`](#table-notification_delivery_logs)
- **Platform Settings, Dynamic Pricing Config & Migrations:** [`platform_settings`](#table-platform_settings), [`typeorm_migrations`](#table-typeorm_migrations)

---

## Domain: Authentication, Users & Customer Profiles

> **Application Functionality:** Authentication & Customer Management · [Domain ERD](ERD_BY_MODULE/01_AUTH_AND_USERS.md)

<a id="table-users"></a>
### `users`

- **Purpose:** Core identity table storing customer, staff, and admin credentials (citext email, Argon2 password hash), roles, and account lifecycle statuses.
- **Application Functionality:** Authentication & Customer Management
- **TypeORM Entity Mapping:** [`User`](../../backend/src/users/entities/user.entity.ts)
- **Live Snapshot:** ~`63` rows · `112 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`additional_charges`](#table-additional_charges), [`admin_mfa_elevations`](#table-admin_mfa_elevations), [`admin_security_enrollments`](#table-admin_security_enrollments), [`agency_staff_assignments`](#table-agency_staff_assignments), [`audit_logs`](#table-audit_logs), [`collection_events`](#table-collection_events), [`collection_requests`](#table-collection_requests), [`credit_notes`](#table-credit_notes), [`customer_email_outbox`](#table-customer_email_outbox), [`customer_handover_events`](#table-customer_handover_events), [`customer_handovers`](#table-customer_handovers), [`customer_profiles`](#table-customer_profiles), [`delay_contact_attempts`](#table-delay_contact_attempts), [`delay_events`](#table-delay_events), [`delay_reschedules`](#table-delay_reschedules), [`delivery_pricing_rules`](#table-delivery_pricing_rules), [`delivery_quotes`](#table-delivery_quotes), [`document_events`](#table-document_events), [`documents`](#table-documents), [`driver_profiles`](#table-driver_profiles), [`driver_shifts`](#table-driver_shifts), [`favorite_vehicles`](#table-favorite_vehicles), [`incident_damages`](#table-incident_damages), [`incident_events`](#table-incident_events), [`incident_evidence`](#table-incident_evidence), [`incident_vehicle_actions`](#table-incident_vehicle_actions), [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`invoices`](#table-invoices), [`mfa_recovery_codes`](#table-mfa_recovery_codes), [`mfa_verification_attempts`](#table-mfa_verification_attempts), [`mission_events`](#table-mission_events), [`mission_reassignments`](#table-mission_reassignments), [`notification_preferences`](#table-notification_preferences), [`one_time_tokens`](#table-one_time_tokens), [`operational_delays`](#table-operational_delays), [`passkey_credentials`](#table-passkey_credentials), [`payments`](#table-payments), [`platform_settings`](#table-platform_settings), [`preparation_cleaning_tasks`](#table-preparation_cleaning_tasks), [`preparation_events`](#table-preparation_events), [`preparation_evidence`](#table-preparation_evidence), [`reassignment_events`](#table-reassignment_events), [`refresh_tokens`](#table-refresh_tokens), [`relocation_events`](#table-relocation_events), [`relocation_requests`](#table-relocation_requests), [`rental_extension_request_events`](#table-rental_extension_request_events), [`rental_extension_requests`](#table-rental_extension_requests), [`rental_extensions`](#table-rental_extensions), [`rentals`](#table-rentals), [`reservation_checkin_credentials`](#table-reservation_checkin_credentials), [`reservation_service_point_revisions`](#table-reservation_service_point_revisions), [`reservations`](#table-reservations), [`return_damages`](#table-return_damages), [`return_events`](#table-return_events), [`return_evidence`](#table-return_evidence), [`return_inspections`](#table-return_inspections), [`transport_missions`](#table-transport_missions), [`user_notifications`](#table-user_notifications), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_returns`](#table-vehicle_returns), [`vehicle_reviews`](#table-vehicle_reviews), [`vehicle_unavailability`](#table-vehicle_unavailability), [`webauthn_challenges`](#table-webauthn_challenges)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `email` | `citext` | NO | — |
| `password_hash` | `text` | YES | — |
| `role` | `user_role` | NO | `'customer'::user_role` |
| `status` | `account_status` | NO | `'active'::account_status` |
| `first_name` | `character varying(100)` | NO | — |
| `last_name` | `character varying(100)` | NO | — |
| `phone` | `character varying(30)` | YES | — |
| `email_verified_at` | `timestamp with time zone` | YES | — |
| `last_login_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `mfa_enrolled` | `boolean` | NO | `false` |
| `mfa_required` | `boolean` | NO | `false` |
| `mfa_recovery_regenerated_at` | `timestamp with time zone` | YES | — |

#### Inbound Referencing Foreign Keys (103)
- [`additional_charges`](#table-additional_charges).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`admin_mfa_elevations`](#table-admin_mfa_elevations).`user_id` → `id` (`ON DELETE CASCADE`)
- [`admin_security_enrollments`](#table-admin_security_enrollments).`user_id` → `id` (`ON DELETE CASCADE`)
- [`admin_security_enrollments`](#table-admin_security_enrollments).`issued_by` → `id` (`ON DELETE SET NULL`)
- [`agency_staff_assignments`](#table-agency_staff_assignments).`assigned_by` → `id` (`ON DELETE RESTRICT`)
- [`agency_staff_assignments`](#table-agency_staff_assignments).`user_id` → `id` (`ON DELETE RESTRICT`)
- [`audit_logs`](#table-audit_logs).`actor_id` → `id` (`ON DELETE SET NULL`)
- [`collection_events`](#table-collection_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`collection_requests`](#table-collection_requests).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`collection_requests`](#table-collection_requests).`collected_by` → `id` (`ON DELETE NO ACTION`)
- [`credit_notes`](#table-credit_notes).`issued_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_email_outbox`](#table-customer_email_outbox).`customer_id` → `id` (`ON DELETE CASCADE`)
- [`customer_handover_events`](#table-customer_handover_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`approved_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`started_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`failed_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`inspected_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`signed_by` → `id` (`ON DELETE NO ACTION`)
- [`customer_profiles`](#table-customer_profiles).`license_verified_by` → `id` (`ON DELETE SET NULL`)
- [`customer_profiles`](#table-customer_profiles).`user_id` → `id` (`ON DELETE CASCADE`)
- [`delay_contact_attempts`](#table-delay_contact_attempts).`attempted_by` → `id` (`ON DELETE NO ACTION`)
- [`delay_events`](#table-delay_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`delay_reschedules`](#table-delay_reschedules).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`delay_reschedules`](#table-delay_reschedules).`driver_user_id` → `id` (`ON DELETE NO ACTION`)
- [`delivery_pricing_rules`](#table-delivery_pricing_rules).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`delivery_quotes`](#table-delivery_quotes).`created_for` → `id` (`ON DELETE NO ACTION`)
- [`document_events`](#table-document_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`documents`](#table-documents).`revoked_by` → `id` (`ON DELETE SET NULL`)
- [`documents`](#table-documents).`generated_by` → `id` (`ON DELETE NO ACTION`)
- [`documents`](#table-documents).`signed_by` → `id` (`ON DELETE SET NULL`)
- [`driver_profiles`](#table-driver_profiles).`user_id` → `id` (`ON DELETE CASCADE`)
- [`driver_shifts`](#table-driver_shifts).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`favorite_vehicles`](#table-favorite_vehicles).`customer_id` → `id` (`ON DELETE CASCADE`)
- [`incident_damages`](#table-incident_damages).`reviewed_by` → `id` (`ON DELETE NO ACTION`)
- [`incident_events`](#table-incident_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`incident_evidence`](#table-incident_evidence).`uploaded_by` → `id` (`ON DELETE NO ACTION`)
- [`incident_vehicle_actions`](#table-incident_vehicle_actions).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`closed_by` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`reported_by` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`decided_by` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`resolved_by` → `id` (`ON DELETE NO ACTION`)
- [`inspections`](#table-inspections).`performed_by` → `id` (`ON DELETE NO ACTION`)
- [`invoices`](#table-invoices).`issued_by` → `id` (`ON DELETE SET NULL`)
- [`mfa_recovery_codes`](#table-mfa_recovery_codes).`user_id` → `id` (`ON DELETE CASCADE`)
- [`mfa_verification_attempts`](#table-mfa_verification_attempts).`user_id` → `id` (`ON DELETE CASCADE`)
- [`mission_events`](#table-mission_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`requested_by` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`decided_by` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`original_driver_id` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`replacement_driver_id` → `id` (`ON DELETE NO ACTION`)
- [`notification_preferences`](#table-notification_preferences).`user_id` → `id` (`ON DELETE CASCADE`)
- [`one_time_tokens`](#table-one_time_tokens).`user_id` → `id` (`ON DELETE CASCADE`)
- [`operational_delays`](#table-operational_delays).`decided_by` → `id` (`ON DELETE NO ACTION`)
- [`operational_delays`](#table-operational_delays).`responsible_user_id` → `id` (`ON DELETE NO ACTION`)
- [`operational_delays`](#table-operational_delays).`reported_by` → `id` (`ON DELETE NO ACTION`)
- [`operational_delays`](#table-operational_delays).`resolved_by` → `id` (`ON DELETE NO ACTION`)
- [`passkey_credentials`](#table-passkey_credentials).`user_id` → `id` (`ON DELETE CASCADE`)
- [`payments`](#table-payments).`recorded_by` → `id` (`ON DELETE NO ACTION`)
- [`platform_settings`](#table-platform_settings).`updated_by` → `id` (`ON DELETE SET NULL`)
- [`preparation_cleaning_tasks`](#table-preparation_cleaning_tasks).`completed_by` → `id` (`ON DELETE NO ACTION`)
- [`preparation_events`](#table-preparation_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`preparation_evidence`](#table-preparation_evidence).`uploaded_by` → `id` (`ON DELETE NO ACTION`)
- [`reassignment_events`](#table-reassignment_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`refresh_tokens`](#table-refresh_tokens).`user_id` → `id` (`ON DELETE CASCADE`)
- [`relocation_events`](#table-relocation_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`pickup_by` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`delivered_by` → `id` (`ON DELETE NO ACTION`)
- [`rental_extension_request_events`](#table-rental_extension_request_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`rental_extension_requests`](#table-rental_extension_requests).`decided_by` → `id` (`ON DELETE NO ACTION`)
- [`rental_extension_requests`](#table-rental_extension_requests).`requested_by` → `id` (`ON DELETE NO ACTION`)
- [`rental_extensions`](#table-rental_extensions).`extended_by` → `id` (`ON DELETE NO ACTION`)
- [`rentals`](#table-rentals).`closed_by` → `id` (`ON DELETE NO ACTION`)
- [`rentals`](#table-rentals).`opened_by` → `id` (`ON DELETE NO ACTION`)
- [`reservation_checkin_credentials`](#table-reservation_checkin_credentials).`customer_id` → `id` (`ON DELETE RESTRICT`)
- [`reservation_service_point_revisions`](#table-reservation_service_point_revisions).`changed_by` → `id` (`ON DELETE NO ACTION`)
- [`reservations`](#table-reservations).`archived_by` → `id` (`ON DELETE SET NULL`)
- [`reservations`](#table-reservations).`decided_by` → `id` (`ON DELETE SET NULL`)
- [`reservations`](#table-reservations).`handover_by` → `id` (`ON DELETE SET NULL`)
- [`reservations`](#table-reservations).`return_confirmed_by` → `id` (`ON DELETE SET NULL`)
- [`return_damages`](#table-return_damages).`reviewed_by` → `id` (`ON DELETE NO ACTION`)
- [`return_events`](#table-return_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`return_evidence`](#table-return_evidence).`uploaded_by` → `id` (`ON DELETE NO ACTION`)
- [`return_inspections`](#table-return_inspections).`submitted_by` → `id` (`ON DELETE NO ACTION`)
- [`transport_missions`](#table-transport_missions).`assigned_driver_id` → `id` (`ON DELETE NO ACTION`)
- [`transport_missions`](#table-transport_missions).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`user_notifications`](#table-user_notifications).`recipient_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_location_events`](#table-vehicle_location_events).`actor_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs).`started_by` → `id` (`ON DELETE SET NULL`)
- [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs).`ended_by` → `id` (`ON DELETE SET NULL`)
- [`vehicle_preparations`](#table-vehicle_preparations).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`cleaning_assigned_to` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`quality_checked_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`reintegrated_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`validated_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`customer_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_returns`](#table-vehicle_returns).`responsible_employee_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`decided_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`closed_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_reviews`](#table-vehicle_reviews).`customer_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_unavailability`](#table-vehicle_unavailability).`created_by` → `id` (`ON DELETE NO ACTION`)
- [`webauthn_challenges`](#table-webauthn_challenges).`user_id` → `id` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_users_password`: `CHECK (status = 'invited'::account_status OR password_hash IS NOT NULL)`
- **UNIQUE** `users_email_key`: `UNIQUE (email)`

#### Indexes (3)
- `idx_users_mfa_enrolled`: `CREATE INDEX idx_users_mfa_enrolled ON public.users USING btree (mfa_enrolled) WHERE (role = ANY (ARRAY['admin'::user_role, 'staff'::user_role]))`
- `users_email_key` [UNIQUE]: `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)`
- `users_pkey` [PK]: `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`

#### Triggers (1)
- `trg_users_updated_at`: `CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-customer_profiles"></a>
### `customer_profiles`

- **Purpose:** 1:1 driver compliance extension for users holding birth date, postal address, and driving licence validity dates.
- **Application Functionality:** Authentication & Customer Management
- **TypeORM Entity Mapping:** [`CustomerProfile`](../../backend/src/customer-profiles/entities/customer-profile.entity.ts)
- **Live Snapshot:** ~`21` rows · `88 KB` total relation size
- **Primary Key:** `PRIMARY KEY (user_id)`
- **Related Tables:** [`reservations`](#table-reservations), [`users`](#table-users)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `user_id` | `uuid` | NO | — |
| `date_of_birth` | `date` | NO | — |
| `address_line` | `character varying(255)` | YES | — |
| `city` | `character varying(100)` | YES | — |
| `postal_code` | `character varying(20)` | YES | — |
| `country` | `character(2)` | YES | — |
| `license_number` | `character varying(50)` | NO | — |
| `license_country` | `character(2)` | NO | — |
| `license_issued_on` | `date` | NO | — |
| `license_expires_on` | `date` | NO | — |
| `license_verified_at` | `timestamp with time zone` | YES | — |
| `license_verified_by` | `uuid` | YES | — |

#### Outbound Foreign Keys (2)
- `license_verified_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `customer_profiles_license_verified_by_fkey`)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `customer_profiles_user_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`reservations`](#table-reservations).`customer_id` → `user_id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_license_dates`: `CHECK (license_expires_on > license_issued_on)`
- **UNIQUE** `uq_license`: `UNIQUE (license_country, license_number)`

#### Indexes (3)
- `customer_profiles_pkey` [PK]: `CREATE UNIQUE INDEX customer_profiles_pkey ON public.customer_profiles USING btree (user_id)`
- `idx_fk_customer_profiles_license_verified_by`: `CREATE INDEX idx_fk_customer_profiles_license_verified_by ON public.customer_profiles USING btree (license_verified_by)`
- `uq_license` [UNIQUE]: `CREATE UNIQUE INDEX uq_license ON public.customer_profiles USING btree (license_country, license_number)`

<a id="table-driver_profiles"></a>
### `driver_profiles`

- **Purpose:** Operational chauffeur/driver qualification and licence records linked to agency dispatch staff.
- **Application Functionality:** Authentication & Customer Management
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`5` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (user_id)`
- **Related Tables:** [`driver_shifts`](#table-driver_shifts), [`users`](#table-users)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `user_id` | `uuid` | NO | — |
| `service_country_codes` | `jsonb` | NO | `'[]'::jsonb` |
| `vehicle_groups` | `jsonb` | NO | `'[]'::jsonb` |
| `active` | `boolean` | NO | `false` |
| `notes` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `driver_profiles_user_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`driver_shifts`](#table-driver_shifts).`driver_id` → `user_id` (`ON DELETE CASCADE`)

#### Indexes (1)
- `driver_profiles_pkey` [PK]: `CREATE UNIQUE INDEX driver_profiles_pkey ON public.driver_profiles USING btree (user_id)`

#### Triggers (1)
- `trg_driver_profiles_updated_at`: `CREATE TRIGGER trg_driver_profiles_updated_at BEFORE UPDATE ON driver_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-refresh_tokens"></a>
### `refresh_tokens`

- **Purpose:** Hashed rotating JWT refresh tokens tracking session IDs, expiration, revocation, and token-reuse detection.
- **Application Functionality:** Authentication & Customer Management
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`1301` rows · `712 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (10)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `token_hash` | `text` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `revoked_at` | `timestamp with time zone` | YES | — |
| `ip_address` | `inet` | YES | — |
| `user_agent` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `session_id` | `uuid` | NO | `gen_random_uuid()` |
| `admin_session_state` | `character varying(40)` | YES | — |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `refresh_tokens_user_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_refresh_tokens_admin_session_state`: `CHECK (admin_session_state IS NULL OR (admin_session_state::text = ANY (ARRAY['ADMIN_READ_ONLY'::character varying, 'ADMIN_VERIFIED'::character varying, 'ADMIN_SECURITY_SETUP_REQUIRED'::character varying]::text[])))`
- **UNIQUE** `refresh_tokens_token_hash_key`: `UNIQUE (token_hash)`

#### Indexes (4)
- `idx_refresh_tokens_session_id`: `CREATE INDEX idx_refresh_tokens_session_id ON public.refresh_tokens USING btree (session_id)`
- `idx_refresh_tokens_user`: `CREATE INDEX idx_refresh_tokens_user ON public.refresh_tokens USING btree (user_id)`
- `refresh_tokens_pkey` [PK]: `CREATE UNIQUE INDEX refresh_tokens_pkey ON public.refresh_tokens USING btree (id)`
- `refresh_tokens_token_hash_key` [UNIQUE]: `CREATE UNIQUE INDEX refresh_tokens_token_hash_key ON public.refresh_tokens USING btree (token_hash)`

<a id="table-one_time_tokens"></a>
### `one_time_tokens`

- **Purpose:** Expiring hashed single-use verification tokens for email activation (<=300s) and password resets (3600s).
- **Application Functionality:** Authentication & Customer Management
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`54` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `type` | `token_type` | NO | — |
| `token_hash` | `text` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `used_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `one_time_tokens_user_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `one_time_tokens_token_hash_key`: `UNIQUE (token_hash)`

#### Indexes (3)
- `idx_one_time_tokens_user`: `CREATE INDEX idx_one_time_tokens_user ON public.one_time_tokens USING btree (user_id)`
- `one_time_tokens_pkey` [PK]: `CREATE UNIQUE INDEX one_time_tokens_pkey ON public.one_time_tokens USING btree (id)`
- `one_time_tokens_token_hash_key` [UNIQUE]: `CREATE UNIQUE INDEX one_time_tokens_token_hash_key ON public.one_time_tokens USING btree (token_hash)`

---

## Domain: Zero-Trust MFA, Passkeys & Security Audit Logs

> **Application Functionality:** Zero-Trust Security, Passkeys & Governance · [Domain ERD](ERD_BY_MODULE/02_ZERO_TRUST_SECURITY.md)

<a id="table-passkey_credentials"></a>
### `passkey_credentials`

- **Purpose:** WebAuthn/FIDO2 public key credentials registered to user accounts for passwordless sign-in and admin MFA step-up.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`2` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `credential_id` | `text` | NO | — |
| `public_key` | `bytea` | NO | — |
| `counter` | `bigint` | NO | `0` |
| `device_type` | `character varying(32)` | NO | `'single_device'::character varying` |
| `backed_up` | `boolean` | NO | `false` |
| `transports` | `text[]` | YES | `'{}'::text[]` |
| `aaguid` | `uuid` | YES | — |
| `device_name` | `character varying(100)` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `last_used_at` | `timestamp with time zone` | YES | — |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `passkey_credentials_user_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `passkey_credentials_credential_id_key`: `UNIQUE (credential_id)`

#### Indexes (3)
- `idx_passkey_credentials_user`: `CREATE INDEX idx_passkey_credentials_user ON public.passkey_credentials USING btree (user_id)`
- `passkey_credentials_credential_id_key` [UNIQUE]: `CREATE UNIQUE INDEX passkey_credentials_credential_id_key ON public.passkey_credentials USING btree (credential_id)`
- `passkey_credentials_pkey` [PK]: `CREATE UNIQUE INDEX passkey_credentials_pkey ON public.passkey_credentials USING btree (id)`

<a id="table-webauthn_challenges"></a>
### `webauthn_challenges`

- **Purpose:** Ephemeral cryptographic WebAuthn registration and authentication challenges with strict expiration timestamps.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`6` rows · `128 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | YES | — |
| `challenge` | `text` | NO | — |
| `purpose` | `character varying(32)` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `webauthn_challenges_user_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `webauthn_challenges_challenge_key`: `UNIQUE (challenge)`

#### Indexes (5)
- `idx_fk_webauthn_challenges_user_id`: `CREATE INDEX idx_fk_webauthn_challenges_user_id ON public.webauthn_challenges USING btree (user_id)`
- `idx_webauthn_challenges_expires`: `CREATE INDEX idx_webauthn_challenges_expires ON public.webauthn_challenges USING btree (expires_at)`
- `idx_webauthn_challenges_purpose_expires`: `CREATE INDEX idx_webauthn_challenges_purpose_expires ON public.webauthn_challenges USING btree (purpose, expires_at)`
- `webauthn_challenges_challenge_key` [UNIQUE]: `CREATE UNIQUE INDEX webauthn_challenges_challenge_key ON public.webauthn_challenges USING btree (challenge)`
- `webauthn_challenges_pkey` [PK]: `CREATE UNIQUE INDEX webauthn_challenges_pkey ON public.webauthn_challenges USING btree (id)`

<a id="table-mfa_recovery_codes"></a>
### `mfa_recovery_codes`

- **Purpose:** Argon2-hashed single-use backup recovery codes issued for admin/staff zero-trust step-up authentication.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`71` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `code_hash` | `character varying(255)` | NO | — |
| `used_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `revoked_at` | `timestamp with time zone` | YES | — |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `mfa_recovery_codes_user_id_fkey`)

#### Indexes (2)
- `idx_mfa_recovery_codes_user_active`: `CREATE INDEX idx_mfa_recovery_codes_user_active ON public.mfa_recovery_codes USING btree (user_id) WHERE ((used_at IS NULL) AND (revoked_at IS NULL))`
- `mfa_recovery_codes_pkey` [PK]: `CREATE UNIQUE INDEX mfa_recovery_codes_pkey ON public.mfa_recovery_codes USING btree (id)`

<a id="table-mfa_verification_attempts"></a>
### `mfa_verification_attempts`

- **Purpose:** Telemetry table logging passkey and recovery-code verification attempts for brute-force window rate limiting.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`16` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `bigint` | NO | GENERATED ALWAYS AS IDENTITY |
| `user_id` | `uuid` | YES | — |
| `ip_address` | `inet` | YES | — |
| `attempt_type` | `character varying(32)` | NO | — |
| `succeeded` | `boolean` | NO | `false` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `mfa_verification_attempts_user_id_fkey`)

#### Indexes (3)
- `idx_mfa_attempts_ip_type_time`: `CREATE INDEX idx_mfa_attempts_ip_type_time ON public.mfa_verification_attempts USING btree (ip_address, attempt_type, created_at DESC) WHERE (succeeded = false)`
- `idx_mfa_attempts_user_type_time`: `CREATE INDEX idx_mfa_attempts_user_type_time ON public.mfa_verification_attempts USING btree (user_id, attempt_type, created_at DESC) WHERE (succeeded = false)`
- `mfa_verification_attempts_pkey` [PK]: `CREATE UNIQUE INDEX mfa_verification_attempts_pkey ON public.mfa_verification_attempts USING btree (id)`

<a id="table-admin_mfa_elevations"></a>
### `admin_mfa_elevations`

- **Purpose:** Active server-side 30-minute (1800s) Zero-Trust privilege elevation sessions authorizing mutating admin/staff requests.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`13` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `session_id` | `uuid` | NO | — |
| `method` | `character varying(32)` | NO | — |
| `credential_id` | `text` | YES | — |
| `granted_at` | `timestamp with time zone` | NO | `now()` |
| `expires_at` | `timestamp with time zone` | NO | — |
| `revoked_at` | `timestamp with time zone` | YES | — |
| `revoked_reason` | `character varying(64)` | YES | — |
| `ip_address` | `inet` | YES | — |
| `user_agent` | `text` | YES | — |
| `last_activity_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `admin_mfa_elevations_user_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `admin_mfa_elevations_method_check`: `CHECK (method::text = ANY (ARRAY['webauthn'::character varying, 'recovery_code'::character varying]::text[]))`
- **CHECK** `chk_admin_mfa_elevations_max_ttl`: `CHECK (expires_at <= (granted_at + '00:30:00'::interval))`

#### Indexes (3)
- `admin_mfa_elevations_pkey` [PK]: `CREATE UNIQUE INDEX admin_mfa_elevations_pkey ON public.admin_mfa_elevations USING btree (id)`
- `idx_admin_mfa_elevations_active`: `CREATE INDEX idx_admin_mfa_elevations_active ON public.admin_mfa_elevations USING btree (user_id, session_id, expires_at DESC) WHERE (revoked_at IS NULL)`
- `idx_admin_mfa_elevations_activity`: `CREATE INDEX idx_admin_mfa_elevations_activity ON public.admin_mfa_elevations USING btree (user_id, session_id, last_activity_at DESC) WHERE (revoked_at IS NULL)`

<a id="table-admin_security_enrollments"></a>
### `admin_security_enrollments`

- **Purpose:** One-time enrollment invitations allowing primary admins to onboard secondary admins into mandatory MFA setup.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `40 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | — |
| `token_hash` | `text` | NO | — |
| `issued_by` | `uuid` | YES | — |
| `verification_note` | `text` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `used_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `admin_security_enrollments_user_id_fkey`)
- `issued_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `admin_security_enrollments_issued_by_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `admin_security_enrollments_token_hash_key`: `UNIQUE (token_hash)`

#### Indexes (4)
- `admin_security_enrollments_pkey` [PK]: `CREATE UNIQUE INDEX admin_security_enrollments_pkey ON public.admin_security_enrollments USING btree (id)`
- `admin_security_enrollments_token_hash_key` [UNIQUE]: `CREATE UNIQUE INDEX admin_security_enrollments_token_hash_key ON public.admin_security_enrollments USING btree (token_hash)`
- `idx_admin_security_enrollments_user_active`: `CREATE INDEX idx_admin_security_enrollments_user_active ON public.admin_security_enrollments USING btree (user_id, expires_at DESC) WHERE (used_at IS NULL)`
- `idx_fk_admin_security_enrollments_issued_by`: `CREATE INDEX idx_fk_admin_security_enrollments_issued_by ON public.admin_security_enrollments USING btree (issued_by)`

<a id="table-audit_logs"></a>
### `audit_logs`

- **Purpose:** Append-only immutable audit ledger protected by protect_financial_audit_log() recording critical security, pricing, and financial mutations.
- **Application Functionality:** Zero-Trust Security, Passkeys & Governance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`251` rows · `224 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (9)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `bigint` | NO | GENERATED ALWAYS AS IDENTITY |
| `actor_id` | `uuid` | YES | — |
| `action` | `character varying(50)` | NO | — |
| `entity_type` | `character varying(50)` | NO | — |
| `entity_id` | `uuid` | YES | — |
| `old_values` | `jsonb` | YES | — |
| `new_values` | `jsonb` | YES | — |
| `ip_address` | `inet` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `audit_logs_actor_id_fkey`)

#### Indexes (3)
- `audit_logs_pkey` [PK]: `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)`
- `idx_audit_actor`: `CREATE INDEX idx_audit_actor ON public.audit_logs USING btree (actor_id, created_at DESC)`
- `idx_audit_entity`: `CREATE INDEX idx_audit_entity ON public.audit_logs USING btree (entity_type, entity_id)`

#### Triggers (1)
- `trg_financial_audit_immutable`: `CREATE TRIGGER trg_financial_audit_immutable BEFORE DELETE OR UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION protect_financial_audit_log()`

---

## Domain: Vehicles, Brands, Categories, Models & Media

> **Application Functionality:** Fleet Catalog & Reviews · [Domain ERD](ERD_BY_MODULE/03_VEHICLES_AND_BRANDS.md)

<a id="table-brands"></a>
### `brands`

- **Purpose:** Vehicle manufacturers (e.g., Ferrari, Aston Martin, Porsche) with unique names and optional uploaded brand emblem URLs.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** [`Brand`](../../backend/src/vehicles/entities/brand.entity.ts)
- **Live Snapshot:** ~`14` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`vehicle_models`](#table-vehicle_models)

#### Columns (3)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `name` | `character varying(80)` | NO | — |
| `logo_url` | `character varying` | YES | — |

#### Inbound Referencing Foreign Keys (1)
- [`vehicle_models`](#table-vehicle_models).`brand_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `brands_name_key`: `UNIQUE (name)`

#### Indexes (2)
- `brands_name_key` [UNIQUE]: `CREATE UNIQUE INDEX brands_name_key ON public.brands USING btree (name)`
- `brands_pkey` [PK]: `CREATE UNIQUE INDEX brands_pkey ON public.brands USING btree (id)`

<a id="table-categories"></a>
### `categories`

- **Purpose:** Fleet classifications (e.g., Supercar, Hypercar, Grand Tourer, Luxury SUV) used for showroom filtering and minimum driver age policies.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** [`Category`](../../backend/src/vehicles/entities/category.entity.ts)
- **Live Snapshot:** ~`8` rows · `48 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`vehicle_models`](#table-vehicle_models)

#### Columns (3)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `name` | `character varying(80)` | NO | — |
| `description` | `text` | YES | — |

#### Inbound Referencing Foreign Keys (1)
- [`vehicle_models`](#table-vehicle_models).`category_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `categories_name_key`: `UNIQUE (name)`

#### Indexes (2)
- `categories_name_key` [UNIQUE]: `CREATE UNIQUE INDEX categories_name_key ON public.categories USING btree (name)`
- `categories_pkey` [PK]: `CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)`

<a id="table-vehicle_models"></a>
### `vehicle_models`

- **Purpose:** Brand + category + model year catalog specifications (engine, horsepower, seats, acceleration) shared by individual physical vehicles.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** [`VehicleModel`](../../backend/src/vehicles/entities/vehicle-model.entity.ts)
- **Live Snapshot:** ~`60` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`brands`](#table-brands), [`categories`](#table-categories), [`vehicles`](#table-vehicles)

#### Columns (4)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `brand_id` | `uuid` | NO | — |
| `category_id` | `uuid` | NO | — |
| `name` | `character varying(100)` | NO | — |

#### Outbound Foreign Keys (2)
- `brand_id` → [`brands`](#table-brands).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_models_brand_id_fkey`)
- `category_id` → [`categories`](#table-categories).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_models_category_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`vehicles`](#table-vehicles).`model_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_model`: `UNIQUE (brand_id, name)`

#### Indexes (3)
- `idx_vehicle_models_category`: `CREATE INDEX idx_vehicle_models_category ON public.vehicle_models USING btree (category_id)`
- `uq_model` [UNIQUE]: `CREATE UNIQUE INDEX uq_model ON public.vehicle_models USING btree (brand_id, name)`
- `vehicle_models_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_models_pkey ON public.vehicle_models USING btree (id)`

<a id="table-vehicles"></a>
### `vehicles`

- **Purpose:** Physical fleet units identified by unique uppercase license plate, VIN, daily tariff, security deposit, mileage, home agency, and vehicle_status.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** [`Vehicle`](../../backend/src/vehicles/entities/vehicle.entity.ts)
- **Live Snapshot:** ~`59` rows · `184 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`customer_handovers`](#table-customer_handovers), [`delivery_quotes`](#table-delivery_quotes), [`favorite_vehicles`](#table-favorite_vehicles), [`incident_vehicle_actions`](#table-incident_vehicle_actions), [`incidents`](#table-incidents), [`notifications`](#table-notifications), [`operational_delays`](#table-operational_delays), [`relocation_requests`](#table-relocation_requests), [`rental_locations`](#table-rental_locations), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`vehicle_editorial_reviews`](#table-vehicle_editorial_reviews), [`vehicle_images`](#table-vehicle_images), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs), [`vehicle_models`](#table-vehicle_models), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_rental_locations`](#table-vehicle_rental_locations), [`vehicle_returns`](#table-vehicle_returns), [`vehicle_reviews`](#table-vehicle_reviews), [`vehicle_unavailability`](#table-vehicle_unavailability)

#### Columns (29)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `model_id` | `uuid` | NO | — |
| `manufacture_year` | `smallint` | NO | — |
| `license_plate` | `character varying(20)` | NO | — |
| `vin` | `character(17)` | NO | — |
| `color` | `character varying(40)` | YES | — |
| `transmission` | `transmission_type` | NO | — |
| `fuel_type` | `fuel_type` | NO | — |
| `seats` | `smallint` | NO | `2` |
| `power_hp` | `smallint` | YES | — |
| `daily_price` | `numeric(10,2)` | NO | — |
| `security_deposit` | `numeric(10,2)` | NO | — |
| `mileage_km` | `integer` | NO | `0` |
| `description` | `text` | YES | — |
| `status` | `vehicle_status` | NO | `'active'::vehicle_status` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `engine` | `character varying(120)` | YES | — |
| `torque_nm` | `integer` | YES | — |
| `acceleration_0_100` | `numeric(4,1)` | YES | — |
| `top_speed_kmh` | `smallint` | YES | — |
| `consumption_l_100km` | `numeric(4,1)` | YES | — |
| `is_special` | `boolean` | NO | `false` |
| `is_limited` | `boolean` | NO | `false` |
| `edition_size` | `integer` | YES | — |
| `announced_at` | `timestamp with time zone` | NO | `now()` |
| `vehicle_value` | `numeric(12,2)` | NO | — |
| `home_location_id` | `uuid` | YES | — |
| `current_location_id` | `uuid` | YES | — |

#### Outbound Foreign Keys (3)
- `home_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicles_home_location_id_fkey`)
- `model_id` → [`vehicle_models`](#table-vehicle_models).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicles_model_id_fkey`)
- `current_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicles_current_location_id_fkey`)

#### Inbound Referencing Foreign Keys (20)
- [`collection_requests`](#table-collection_requests).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`customer_handovers`](#table-customer_handovers).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`delivery_quotes`](#table-delivery_quotes).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`favorite_vehicles`](#table-favorite_vehicles).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`incident_vehicle_actions`](#table-incident_vehicle_actions).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`incidents`](#table-incidents).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`notifications`](#table-notifications).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`operational_delays`](#table-operational_delays).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`reservations`](#table-reservations).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`transport_missions`](#table-transport_missions).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_editorial_reviews`](#table-vehicle_editorial_reviews).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_images`](#table-vehicle_images).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_location_events`](#table-vehicle_location_events).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_maintenance_logs`](#table-vehicle_maintenance_logs).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_preparations`](#table-vehicle_preparations).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_rental_locations`](#table-vehicle_rental_locations).`vehicle_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_returns`](#table-vehicle_returns).`vehicle_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_reviews`](#table-vehicle_reviews).`vehicle_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_unavailability`](#table-vehicle_unavailability).`vehicle_id` → `id` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (14)
- **CHECK** `vehicles_acceleration_0_100_check`: `CHECK (acceleration_0_100 > 0::numeric)`
- **CHECK** `vehicles_consumption_l_100km_check`: `CHECK (consumption_l_100km > 0::numeric)`
- **CHECK** `vehicles_daily_price_check`: `CHECK (daily_price > 0::numeric)`
- **CHECK** `vehicles_edition_size_check`: `CHECK (edition_size > 0)`
- **CHECK** `vehicles_manufacture_year_check`: `CHECK (manufacture_year >= 1990 AND manufacture_year <= 2100)`
- **CHECK** `vehicles_mileage_km_check`: `CHECK (mileage_km >= 0)`
- **CHECK** `vehicles_power_hp_check`: `CHECK (power_hp > 0)`
- **CHECK** `vehicles_seats_check`: `CHECK (seats >= 1 AND seats <= 9)`
- **CHECK** `vehicles_security_deposit_check`: `CHECK (security_deposit >= 0::numeric)`
- **CHECK** `vehicles_top_speed_kmh_check`: `CHECK (top_speed_kmh > 0)`
- **CHECK** `vehicles_torque_nm_check`: `CHECK (torque_nm > 0)`
- **CHECK** `vehicles_vehicle_value_check`: `CHECK (vehicle_value > 0::numeric)`
- **UNIQUE** `vehicles_license_plate_key`: `UNIQUE (license_plate)`
- **UNIQUE** `vehicles_vin_key`: `UNIQUE (vin)`

#### Indexes (7)
- `idx_fk_vehicles_current_location_id`: `CREATE INDEX idx_fk_vehicles_current_location_id ON public.vehicles USING btree (current_location_id)`
- `idx_fk_vehicles_home_location_id`: `CREATE INDEX idx_fk_vehicles_home_location_id ON public.vehicles USING btree (home_location_id)`
- `idx_vehicles_model`: `CREATE INDEX idx_vehicles_model ON public.vehicles USING btree (model_id)`
- `idx_vehicles_status`: `CREATE INDEX idx_vehicles_status ON public.vehicles USING btree (status)`
- `vehicles_license_plate_key` [UNIQUE]: `CREATE UNIQUE INDEX vehicles_license_plate_key ON public.vehicles USING btree (license_plate)`
- `vehicles_pkey` [PK]: `CREATE UNIQUE INDEX vehicles_pkey ON public.vehicles USING btree (id)`
- `vehicles_vin_key` [UNIQUE]: `CREATE UNIQUE INDEX vehicles_vin_key ON public.vehicles USING btree (vin)`

#### Triggers (1)
- `trg_vehicles_updated_at`: `CREATE TRIGGER trg_vehicles_updated_at BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-vehicle_images"></a>
### `vehicle_images`

- **Purpose:** Ordered photo/video gallery media rows associated with individual physical vehicles, including primary showroom image designation.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** [`VehicleImage`](../../backend/src/vehicles/entities/vehicle-image.entity.ts)
- **Live Snapshot:** ~`275` rows · `136 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`vehicles`](#table-vehicles)

#### Columns (9)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `storage_path` | `text` | NO | — |
| `alt_text` | `character varying(255)` | YES | — |
| `is_primary` | `boolean` | NO | `false` |
| `sort_order` | `smallint` | NO | `0` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `media_type` | `media_type` | NO | `'image'::media_type` |
| `poster_path` | `text` | YES | — |

#### Outbound Foreign Keys (1)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_images_vehicle_id_fkey`)

#### Indexes (3)
- `idx_vehicle_images_vehicle`: `CREATE INDEX idx_vehicle_images_vehicle ON public.vehicle_images USING btree (vehicle_id)`
- `uq_vehicle_primary_media` [UNIQUE]: `CREATE UNIQUE INDEX uq_vehicle_primary_media ON public.vehicle_images USING btree (vehicle_id, media_type) WHERE is_primary`
- `vehicle_images_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_images_pkey ON public.vehicle_images USING btree (id)`

<a id="table-vehicle_reviews"></a>
### `vehicle_reviews`

- **Purpose:** Verified customer post-rental ratings and review comments tied to completed reservations/vehicles.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`3` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `customer_id` | `uuid` | NO | — |
| `rental_id` | `uuid` | YES | — |
| `vehicle_id` | `uuid` | NO | — |
| `rating` | `smallint` | NO | — |
| `title` | `character varying(100)` | NO | — |
| `comment` | `character varying(1500)` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `reservation_id` | `uuid` | YES | — |
| `service_rating` | `smallint` | YES | — |
| `service_comment` | `character varying(1500)` | YES | — |

#### Outbound Foreign Keys (4)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_reviews_rental_id_fkey`)
- `customer_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_reviews_customer_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_reviews_vehicle_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_reviews_reservation_id_fkey`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_review_service_pair`: `CHECK ((service_rating IS NULL) = (service_comment IS NULL))`
- **CHECK** `chk_review_service_rating`: `CHECK (service_rating IS NULL OR service_rating >= 1 AND service_rating <= 5)`
- **CHECK** `chk_review_target`: `CHECK (rental_id IS NOT NULL OR reservation_id IS NOT NULL)`
- **CHECK** `vehicle_reviews_rating_check`: `CHECK (rating >= 1 AND rating <= 5)`
- **UNIQUE** `vehicle_reviews_rental_id_key`: `UNIQUE (rental_id)`

#### Indexes (5)
- `idx_reviews_customer`: `CREATE INDEX idx_reviews_customer ON public.vehicle_reviews USING btree (customer_id)`
- `idx_reviews_vehicle`: `CREATE INDEX idx_reviews_vehicle ON public.vehicle_reviews USING btree (vehicle_id, created_at DESC)`
- `uq_review_reservation` [UNIQUE]: `CREATE UNIQUE INDEX uq_review_reservation ON public.vehicle_reviews USING btree (reservation_id) WHERE (reservation_id IS NOT NULL)`
- `vehicle_reviews_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_reviews_pkey ON public.vehicle_reviews USING btree (id)`
- `vehicle_reviews_rental_id_key` [UNIQUE]: `CREATE UNIQUE INDEX vehicle_reviews_rental_id_key ON public.vehicle_reviews USING btree (rental_id)`

<a id="table-vehicle_editorial_reviews"></a>
### `vehicle_editorial_reviews`

- **Purpose:** Curated editorial test-drive commentary displayed on public vehicle showcase pages.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`vehicles`](#table-vehicles)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `language` | `character(2)` | NO | `'en'::bpchar` |
| `headline` | `character varying(160)` | NO | — |
| `body` | `text` | NO | — |
| `verdict` | `character varying(240)` | YES | — |
| `source` | `character varying(60)` | NO | `'MAISON'::character varying` |
| `sort_order` | `smallint` | NO | `0` |
| `is_published` | `boolean` | NO | `true` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_editorial_reviews_vehicle_id_fkey`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `chk_editorial_body`: `CHECK (length(btrim(body)) > 0)`
- **CHECK** `chk_editorial_headline`: `CHECK (length(btrim(headline::text)) > 0)`
- **CHECK** `chk_editorial_language`: `CHECK (language ~ '^[a-z]{2}$'::text)`
- **UNIQUE** `uq_editorial_review_vehicle_language`: `UNIQUE (vehicle_id, language)`

#### Indexes (3)
- `idx_editorial_reviews_vehicle`: `CREATE INDEX idx_editorial_reviews_vehicle ON public.vehicle_editorial_reviews USING btree (vehicle_id) WHERE is_published`
- `uq_editorial_review_vehicle_language` [UNIQUE]: `CREATE UNIQUE INDEX uq_editorial_review_vehicle_language ON public.vehicle_editorial_reviews USING btree (vehicle_id, language)`
- `vehicle_editorial_reviews_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_editorial_reviews_pkey ON public.vehicle_editorial_reviews USING btree (id)`

#### Triggers (1)
- `trg_editorial_reviews_updated`: `CREATE TRIGGER trg_editorial_reviews_updated BEFORE UPDATE ON vehicle_editorial_reviews FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-favorite_vehicles"></a>
### `favorite_vehicles`

- **Purpose:** Customer wishlist join table linking customer users to starred luxury vehicles.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`2` rows · `40 KB` total relation size
- **Primary Key:** `PRIMARY KEY (customer_id, vehicle_id)`
- **Related Tables:** [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (3)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `customer_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `favorite_vehicles_vehicle_id_fkey`)
- `customer_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `favorite_vehicles_customer_id_fkey`)

#### Indexes (2)
- `favorite_vehicles_pkey` [PK]: `CREATE UNIQUE INDEX favorite_vehicles_pkey ON public.favorite_vehicles USING btree (customer_id, vehicle_id)`
- `idx_fk_favorite_vehicles_vehicle_id`: `CREATE INDEX idx_fk_favorite_vehicles_vehicle_id ON public.favorite_vehicles USING btree (vehicle_id)`

<a id="table-vehicle_location_events"></a>
### `vehicle_location_events`

- **Purpose:** Historical log of physical vehicle movements across rental locations and home-agency reassignments.
- **Application Functionality:** Fleet Catalog & Reviews
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`22` rows · `136 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `event_kind` | `character varying(24)` | NO | — |
| `occurred_at` | `timestamp with time zone` | NO | `now()` |
| `from_location_id` | `uuid` | YES | — |
| `to_location_id` | `uuid` | YES | — |
| `from_address` | `jsonb` | YES | — |
| `to_address` | `jsonb` | YES | — |
| `mission_id` | `uuid` | YES | — |
| `reservation_id` | `uuid` | YES | — |
| `rental_id` | `uuid` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `source` | `character varying(16)` | NO | `'system'::character varying` |
| `verified_at` | `timestamp with time zone` | YES | — |
| `note` | `text` | YES | — |

#### Outbound Foreign Keys (7)
- `to_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_to_location_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_mission_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_reservation_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_rental_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_actor_id_fkey`)
- `from_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_location_events_from_location_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_location_events_vehicle_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `vehicle_location_events_event_kind_check`: `CHECK (event_kind::text = ANY (ARRAY['reservation_pickup'::character varying, 'reservation_return'::character varying, 'mission_parked_confirmed'::character varying, 'mission_reposition'::character varying, 'admin_manual'::character varying, 'maintenance'::character varying, 'correction'::character varying]::text[]))`
- **CHECK** `vehicle_location_events_source_check`: `CHECK (source::text = ANY (ARRAY['system'::character varying, 'driver'::character varying, 'admin'::character varying]::text[]))`

#### Indexes (8)
- `idx_fk_vehicle_location_events_actor_id`: `CREATE INDEX idx_fk_vehicle_location_events_actor_id ON public.vehicle_location_events USING btree (actor_id)`
- `idx_fk_vehicle_location_events_from_location_id`: `CREATE INDEX idx_fk_vehicle_location_events_from_location_id ON public.vehicle_location_events USING btree (from_location_id)`
- `idx_fk_vehicle_location_events_rental_id`: `CREATE INDEX idx_fk_vehicle_location_events_rental_id ON public.vehicle_location_events USING btree (rental_id)`
- `idx_fk_vehicle_location_events_reservation_id`: `CREATE INDEX idx_fk_vehicle_location_events_reservation_id ON public.vehicle_location_events USING btree (reservation_id)`
- `idx_fk_vehicle_location_events_to_location_id`: `CREATE INDEX idx_fk_vehicle_location_events_to_location_id ON public.vehicle_location_events USING btree (to_location_id)`
- `idx_vehicle_location_events_mission`: `CREATE INDEX idx_vehicle_location_events_mission ON public.vehicle_location_events USING btree (mission_id) WHERE (mission_id IS NOT NULL)`
- `idx_vehicle_location_events_vehicle_time`: `CREATE INDEX idx_vehicle_location_events_vehicle_time ON public.vehicle_location_events USING btree (vehicle_id, occurred_at DESC)`
- `vehicle_location_events_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_location_events_pkey ON public.vehicle_location_events USING btree (id)`

---

## Domain: Vehicle Availability, Unavailability Blocks & Maintenance

> **Application Functionality:** Availability & Predictive Fleet Maintenance · [Domain ERD](ERD_BY_MODULE/04_AVAILABILITY_AND_MAINTENANCE.md)

<a id="table-vehicle_unavailability"></a>
### `vehicle_unavailability`

- **Purpose:** Scheduled maintenance, repair, inspection, or admin block intervals guarded by triggers preventing overlap with confirmed bookings.
- **Application Functionality:** Availability & Predictive Fleet Maintenance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`7` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incident_vehicle_actions`](#table-incident_vehicle_actions), [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicles`](#table-vehicles)

#### Columns (9)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `starts_at` | `timestamp with time zone` | NO | — |
| `ends_at` | `timestamp with time zone` | NO | — |
| `period` | `tstzrange` | YES | `tstzrange(starts_at, ends_at, '[)'::text)` |
| `reason` | `unavailability_reason` | NO | — |
| `notes` | `text` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_unavailability_created_by_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_unavailability_vehicle_id_fkey`)

#### Inbound Referencing Foreign Keys (2)
- [`incident_vehicle_actions`](#table-incident_vehicle_actions).`unavailability_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`preparation_unavailability_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_unavail_dates`: `CHECK (ends_at > starts_at)`
- **EXCLUDE** `ex_unavail_no_overlap`: `EXCLUDE USING gist (vehicle_id WITH =, period WITH &&)`

#### Indexes (3)
- `ex_unavail_no_overlap`: `CREATE INDEX ex_unavail_no_overlap ON public.vehicle_unavailability USING gist (vehicle_id, period)`
- `idx_fk_vehicle_unavailability_created_by`: `CREATE INDEX idx_fk_vehicle_unavailability_created_by ON public.vehicle_unavailability USING btree (created_by)`
- `vehicle_unavailability_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_unavailability_pkey ON public.vehicle_unavailability USING btree (id)`

#### Triggers (1)
- `trg_unavailability_vs_reservations`: `CREATE TRIGGER trg_unavailability_vs_reservations BEFORE INSERT OR UPDATE OF vehicle_id, starts_at, ends_at ON vehicle_unavailability FOR EACH ROW EXECUTE FUNCTION trg_unavailability_vs_reservation()`

<a id="table-vehicle_unavailability_audit"></a>
### `vehicle_unavailability_audit`

- **Purpose:** Change audit trail capturing creation, edits, and deletions on vehicle_unavailability intervals.
- **Application Functionality:** Availability & Predictive Fleet Maintenance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`10` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** None (standalone table)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `unavailability_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `starts_at` | `timestamp with time zone` | NO | — |
| `ends_at` | `timestamp with time zone` | NO | — |
| `reason` | `unavailability_reason` | NO | — |
| `notes` | `text` | YES | — |
| `created_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | YES | — |
| `released_at` | `timestamp with time zone` | NO | `now()` |
| `released_by` | `uuid` | YES | — |
| `release_reason` | `text` | YES | — |

#### Indexes (4)
- `idx_unavail_audit_released_at`: `CREATE INDEX idx_unavail_audit_released_at ON public.vehicle_unavailability_audit USING btree (released_at DESC)`
- `idx_unavail_audit_vehicle`: `CREATE INDEX idx_unavail_audit_vehicle ON public.vehicle_unavailability_audit USING btree (vehicle_id, starts_at)`
- `uq_unavail_audit_unavailability` [UNIQUE]: `CREATE UNIQUE INDEX uq_unavail_audit_unavailability ON public.vehicle_unavailability_audit USING btree (unavailability_id)`
- `vehicle_unavailability_audit_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_unavailability_audit_pkey ON public.vehicle_unavailability_audit USING btree (id)`

<a id="table-vehicle_maintenance_logs"></a>
### `vehicle_maintenance_logs`

- **Purpose:** Curative and preventive maintenance records tracking downtime, costs, service provider, and completion outcomes.
- **Application Functionality:** Availability & Predictive Fleet Maintenance
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`5` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `reason` | `character varying(200)` | NO | — |
| `started_at` | `timestamp with time zone` | NO | `now()` |
| `started_by` | `uuid` | YES | — |
| `ended_at` | `timestamp with time zone` | YES | — |
| `ended_by` | `uuid` | YES | — |
| `repairs_confirmed` | `boolean` | NO | `false` |
| `safety_checks_confirmed` | `boolean` | NO | `false` |
| `notes` | `text` | YES | — |
| `completion_notes` | `text` | YES | — |

#### Outbound Foreign Keys (3)
- `started_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `vehicle_maintenance_logs_started_by_fkey`)
- `ended_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `vehicle_maintenance_logs_ended_by_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_maintenance_logs_vehicle_id_fkey`)

#### Indexes (5)
- `idx_fk_vehicle_maintenance_logs_ended_by`: `CREATE INDEX idx_fk_vehicle_maintenance_logs_ended_by ON public.vehicle_maintenance_logs USING btree (ended_by)`
- `idx_fk_vehicle_maintenance_logs_started_by`: `CREATE INDEX idx_fk_vehicle_maintenance_logs_started_by ON public.vehicle_maintenance_logs USING btree (started_by)`
- `idx_vehicle_maintenance_vehicle_history`: `CREATE INDEX idx_vehicle_maintenance_vehicle_history ON public.vehicle_maintenance_logs USING btree (vehicle_id, started_at DESC)`
- `uq_vehicle_maintenance_active` [UNIQUE]: `CREATE UNIQUE INDEX uq_vehicle_maintenance_active ON public.vehicle_maintenance_logs USING btree (vehicle_id) WHERE (ended_at IS NULL)`
- `vehicle_maintenance_logs_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_maintenance_logs_pkey ON public.vehicle_maintenance_logs USING btree (id)`

---

## Domain: Reservations, Check-In Credentials, Quotes & Extras

> **Application Functionality:** Reservations, Quotes & Premium Experience · [Domain ERD](ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.md)

<a id="table-reservations"></a>
### `reservations`

- **Purpose:** Central booking dossier linking customer, vehicle, dates, pricing snapshot, Stripe checkout metadata, payment deadlines, and 13-status lifecycle.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** [`Reservation`](../../backend/src/reservations/entities/reservation.entity.ts)
- **Live Snapshot:** ~`111` rows · `336 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`customer_handovers`](#table-customer_handovers), [`customer_profiles`](#table-customer_profiles), [`delay_reschedules`](#table-delay_reschedules), [`delivery_quotes`](#table-delivery_quotes), [`incidents`](#table-incidents), [`operational_delays`](#table-operational_delays), [`payments`](#table-payments), [`rentals`](#table-rentals), [`reservation_checkin_credentials`](#table-reservation_checkin_credentials), [`reservation_extras`](#table-reservation_extras), [`reservation_preferences`](#table-reservation_preferences), [`reservation_service_points`](#table-reservation_service_points), [`security_deposits`](#table-security_deposits), [`stripe_processed_events`](#table-stripe_processed_events), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_returns`](#table-vehicle_returns), [`vehicle_reviews`](#table-vehicle_reviews), [`vehicles`](#table-vehicles)

#### Columns (55)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reservation_number` | `character varying(20)` | NO | `((('RES-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('reservation_number_seq'::regclass))::text, 6, '0'::text))` |
| `customer_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `pickup_at` | `timestamp with time zone` | NO | — |
| `return_at` | `timestamp with time zone` | NO | — |
| `period` | `tstzrange` | YES | `tstzrange(pickup_at, return_at, '[)'::text)` |
| `rental_days` | `integer` | NO | — |
| `daily_price` | `numeric(10,2)` | NO | — |
| `deposit_amount` | `numeric(10,2)` | NO | — |
| `total_amount` | `numeric(12,2)` | NO | — |
| `status` | `reservation_status` | NO | `'pending'::reservation_status` |
| `customer_notes` | `text` | YES | — |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `decision_reason` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `extras_amount` | `numeric(12,2)` | NO | `0` |
| `discount_amount` | `numeric(12,2)` | NO | `0` |
| `delivery_amount` | `numeric(12,2)` | NO | `0` |
| `promotion_code` | `character varying(30)` | YES | — |
| `archived_at` | `timestamp with time zone` | YES | — |
| `archived_by` | `uuid` | YES | — |
| `no_show_at` | `timestamp with time zone` | YES | — |
| `no_show_reason` | `text` | YES | — |
| `payment_deadline_at` | `timestamp with time zone` | YES | — |
| `stripe_session_id` | `character varying(255)` | YES | — |
| `stripe_payment_intent_id` | `character varying(255)` | YES | — |
| `stripe_refund_id` | `character varying(255)` | YES | — |
| `payment_url` | `text` | YES | — |
| `paid_at` | `timestamp with time zone` | YES | — |
| `handover_at` | `timestamp with time zone` | YES | — |
| `handover_by` | `uuid` | YES | — |
| `handover_inspection` | `jsonb` | YES | — |
| `return_confirmed_at` | `timestamp with time zone` | YES | — |
| `return_confirmed_by` | `uuid` | YES | — |
| `return_inspection` | `jsonb` | YES | — |
| `deposit_refund_status` | `character varying(50)` | NO | `'none'::character varying` |
| `deposit_refunded_amount` | `numeric(10,2)` | NO | `0` |
| `deposit_retained_amount` | `numeric(10,2)` | NO | `0` |
| `deposit_retention_reason` | `text` | YES | — |
| `agency_payment_status` | `character varying(50)` | YES | `'none'::character varying` |
| `agency_payment_requested_at` | `timestamp with time zone` | YES | — |
| `agency_payment_agency_name` | `character varying(150)` | YES | — |
| `agency_payment_decided_at` | `timestamp with time zone` | YES | — |
| `agency_payment_decided_by` | `uuid` | YES | — |
| `agency_payment_decision_notes` | `text` | YES | — |
| `is_demo_payment` | `boolean` | YES | `false` |
| `manual_payment_method` | `character varying(50)` | YES | — |
| `replacement_proposal` | `jsonb` | YES | — |
| `replacement_status` | `character varying` | NO | `'none'::character varying` |
| `original_vehicle_id` | `uuid` | YES | — |
| `replacement_decided_at` | `timestamp with time zone` | YES | — |
| `replacement_decided_by` | `uuid` | YES | — |

#### Outbound Foreign Keys (6)
- `archived_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservations_archived_by_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reservations_vehicle_id_fkey`)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservations_decided_by_fkey`)
- `handover_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservations_handover_by_fkey`)
- `return_confirmed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservations_return_confirmed_by_fkey`)
- `customer_id` → [`customer_profiles`](#table-customer_profiles).`user_id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reservations_customer_id_fkey`)

#### Inbound Referencing Foreign Keys (19)
- [`collection_requests`](#table-collection_requests).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`customer_handovers`](#table-customer_handovers).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`delay_reschedules`](#table-delay_reschedules).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`delivery_quotes`](#table-delivery_quotes).`accepted_reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`operational_delays`](#table-operational_delays).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`payments`](#table-payments).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`rentals`](#table-rentals).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`reservation_checkin_credentials`](#table-reservation_checkin_credentials).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`reservation_extras`](#table-reservation_extras).`reservation_id` → `id` (`ON DELETE CASCADE`)
- [`reservation_preferences`](#table-reservation_preferences).`reservation_id` → `id` (`ON DELETE CASCADE`)
- [`reservation_service_points`](#table-reservation_service_points).`reservation_id` → `id` (`ON DELETE CASCADE`)
- [`security_deposits`](#table-security_deposits).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`stripe_processed_events`](#table-stripe_processed_events).`reservation_id` → `id` (`ON DELETE SET NULL`)
- [`transport_missions`](#table-transport_missions).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_location_events`](#table-vehicle_location_events).`reservation_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_returns`](#table-vehicle_returns).`reservation_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_reviews`](#table-vehicle_reviews).`reservation_id` → `id` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (11)
- **CHECK** `chk_res_dates`: `CHECK (return_at > pickup_at)`
- **CHECK** `chk_res_total`: `CHECK (total_amount = (rental_days::numeric * daily_price + extras_amount + delivery_amount - discount_amount) AND discount_amount <= (rental_days::numeric * daily_price + extras_amount + delivery_amount))`
- **CHECK** `reservations_daily_price_check`: `CHECK (daily_price > 0::numeric)`
- **CHECK** `reservations_delivery_amount_check`: `CHECK (delivery_amount >= 0::numeric)`
- **CHECK** `reservations_deposit_amount_check`: `CHECK (deposit_amount >= 0::numeric)`
- **CHECK** `reservations_discount_amount_check`: `CHECK (discount_amount >= 0::numeric)`
- **CHECK** `reservations_extras_amount_check`: `CHECK (extras_amount >= 0::numeric)`
- **CHECK** `reservations_rental_days_check`: `CHECK (rental_days > 0)`
- **CHECK** `reservations_total_amount_check`: `CHECK (total_amount >= 0::numeric)`
- **UNIQUE** `reservations_reservation_number_key`: `UNIQUE (reservation_number)`
- **EXCLUDE** `ex_res_no_double_booking`: `EXCLUDE USING gist (vehicle_id WITH =, period WITH &&) WHERE (status = ANY (ARRAY['pending'::reservation_status, 'awaiting_payment'::reservation_status, 'confirmed'::reservation_status, 'active_rental'::reservation_status, 'converted'::reservation_status]))`

#### Indexes (14)
- `ex_res_no_double_booking`: `CREATE INDEX ex_res_no_double_booking ON public.reservations USING gist (vehicle_id, period) WHERE (status = ANY (ARRAY['pending'::reservation_status, 'awaiting_payment'::reservation_status, 'confirmed'::reservation_status, 'active_rental'::reservation_status, 'converted'::reservation_status]))`
- `idx_fk_reservations_archived_by`: `CREATE INDEX idx_fk_reservations_archived_by ON public.reservations USING btree (archived_by)`
- `idx_fk_reservations_decided_by`: `CREATE INDEX idx_fk_reservations_decided_by ON public.reservations USING btree (decided_by)`
- `idx_fk_reservations_handover_by`: `CREATE INDEX idx_fk_reservations_handover_by ON public.reservations USING btree (handover_by)`
- `idx_fk_reservations_return_confirmed_by`: `CREATE INDEX idx_fk_reservations_return_confirmed_by ON public.reservations USING btree (return_confirmed_by)`
- `idx_reservations_activation`: `CREATE INDEX idx_reservations_activation ON public.reservations USING btree (pickup_at) WHERE (status = 'confirmed'::reservation_status)`
- `idx_reservations_agency_payment_status`: `CREATE INDEX idx_reservations_agency_payment_status ON public.reservations USING btree (agency_payment_status)`
- `idx_reservations_archived_at`: `CREATE INDEX idx_reservations_archived_at ON public.reservations USING btree (archived_at)`
- `idx_reservations_customer`: `CREATE INDEX idx_reservations_customer ON public.reservations USING btree (customer_id)`
- `idx_reservations_payment_deadline`: `CREATE INDEX idx_reservations_payment_deadline ON public.reservations USING btree (payment_deadline_at) WHERE (status = 'awaiting_payment'::reservation_status)`
- `idx_reservations_return_due`: `CREATE INDEX idx_reservations_return_due ON public.reservations USING btree (return_at) WHERE (status = ANY (ARRAY['active_rental'::reservation_status, 'overdue'::reservation_status]))`
- `idx_reservations_status`: `CREATE INDEX idx_reservations_status ON public.reservations USING btree (status, pickup_at)`
- `reservations_pkey` [PK]: `CREATE UNIQUE INDEX reservations_pkey ON public.reservations USING btree (id)`
- `reservations_reservation_number_key` [UNIQUE]: `CREATE UNIQUE INDEX reservations_reservation_number_key ON public.reservations USING btree (reservation_number)`

#### Triggers (2)
- `trg_reservations_updated_at`: `CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION set_updated_at()`
- `trg_reservations_vs_unavailability`: `CREATE TRIGGER trg_reservations_vs_unavailability BEFORE INSERT OR UPDATE OF vehicle_id, pickup_at, return_at, status ON reservations FOR EACH ROW EXECUTE FUNCTION trg_reservation_vs_unavailability()`

<a id="table-reservation_preferences"></a>
### `reservation_preferences`

- **Purpose:** Optional customer booking preferences (preferred pickup location, delivery notes, concierge instructions).
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`107` rows · `112 KB` total relation size
- **Primary Key:** `PRIMARY KEY (reservation_id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`reservations`](#table-reservations)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `reservation_id` | `uuid` | NO | — |
| `pickup_method` | `character varying(15)` | NO | `'branch'::character varying` |
| `delivery_address` | `character varying(250)` | YES | — |
| `delivery_status` | `character varying(15)` | NO | `'requested'::character varying` |
| `checkin_at` | `timestamp with time zone` | YES | — |
| `checkin_notes` | `character varying(500)` | YES | — |
| `pickup_location_id` | `uuid` | YES | — |
| `dropoff_location_id` | `uuid` | YES | — |
| `pickup_location_snapshot` | `character varying(250)` | YES | — |
| `dropoff_location_snapshot` | `character varying(250)` | YES | — |
| `pickup_address` | `character varying(250)` | YES | — |
| `dropoff_address` | `character varying(250)` | YES | — |

#### Outbound Foreign Keys (3)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `reservation_preferences_reservation_id_fkey`)
- `dropoff_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservation_preferences_dropoff_location_id_fkey`)
- `pickup_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `reservation_preferences_pickup_location_id_fkey`)

#### Unique, Check & Exclusion Constraints (3)
- **CHECK** `chk_delivery_address`: `CHECK (pickup_method::text <> 'hotel'::text OR NULLIF(TRIM(BOTH FROM delivery_address), ''::text) IS NOT NULL)`
- **CHECK** `reservation_preferences_delivery_status_check`: `CHECK (delivery_status::text = ANY (ARRAY['requested'::character varying, 'accepted'::character varying, 'rejected'::character varying]::text[]))`
- **CHECK** `reservation_preferences_pickup_method_check`: `CHECK (pickup_method::text = ANY (ARRAY['branch'::character varying, 'airport'::character varying, 'hotel'::character varying]::text[]))`

#### Indexes (3)
- `idx_fk_reservation_preferences_dropoff_location_id`: `CREATE INDEX idx_fk_reservation_preferences_dropoff_location_id ON public.reservation_preferences USING btree (dropoff_location_id)`
- `idx_fk_reservation_preferences_pickup_location_id`: `CREATE INDEX idx_fk_reservation_preferences_pickup_location_id ON public.reservation_preferences USING btree (pickup_location_id)`
- `reservation_preferences_pkey` [PK]: `CREATE UNIQUE INDEX reservation_preferences_pkey ON public.reservation_preferences USING btree (reservation_id)`

<a id="table-reservation_service_points"></a>
### `reservation_service_points`

- **Purpose:** Normalized pickup and drop-off physical service location bindings associated with a reservation.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`178` rows · `104 KB` total relation size
- **Primary Key:** `PRIMARY KEY (reservation_id, direction)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`reservation_service_point_revisions`](#table-reservation_service_point_revisions), [`reservations`](#table-reservations)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `reservation_id` | `uuid` | NO | — |
| `direction` | `character varying(16)` | NO | — |
| `method` | `character varying(20)` | NO | — |
| `location_id` | `uuid` | YES | — |
| `address` | `jsonb` | YES | — |
| `scheduled_at` | `timestamp with time zone` | NO | — |
| `local_date` | `date` | NO | — |
| `local_time` | `time without time zone` | NO | — |
| `timezone` | `character varying(50)` | NO | — |
| `meeting_instructions` | `character varying(500)` | YES | — |
| `entry_notes` | `text` | YES | — |
| `canonical` | `character varying(500)` | NO | — |
| `frozen` | `boolean` | NO | `false` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `reservation_service_points_reservation_id_fkey`)
- `location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reservation_service_points_location_id_fkey`)

#### Inbound Referencing Foreign Keys (4)
- [`reservation_service_point_revisions`](#table-reservation_service_point_revisions).`reservation_id` → `reservation_id` (`ON DELETE CASCADE`)
- [`reservation_service_point_revisions`](#table-reservation_service_point_revisions).`reservation_id` → `direction` (`ON DELETE CASCADE`)
- [`reservation_service_point_revisions`](#table-reservation_service_point_revisions).`direction` → `reservation_id` (`ON DELETE CASCADE`)
- [`reservation_service_point_revisions`](#table-reservation_service_point_revisions).`direction` → `direction` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (3)
- **CHECK** `chk_service_point_shape`: `CHECK (method::text = 'APPROVED_POINT'::text AND location_id IS NOT NULL AND address IS NULL OR method::text = 'DOOR_TO_DOOR'::text AND location_id IS NULL AND address IS NOT NULL)`
- **CHECK** `reservation_service_points_direction_check`: `CHECK (direction::text = ANY (ARRAY['pickup'::character varying, 'dropoff'::character varying]::text[]))`
- **CHECK** `reservation_service_points_method_check`: `CHECK (method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))`

#### Indexes (2)
- `idx_service_points_location`: `CREATE INDEX idx_service_points_location ON public.reservation_service_points USING btree (location_id)`
- `reservation_service_points_pkey` [PK]: `CREATE UNIQUE INDEX reservation_service_points_pkey ON public.reservation_service_points USING btree (reservation_id, direction)`

#### Triggers (1)
- `trg_reservation_service_points_updated_at`: `CREATE TRIGGER trg_reservation_service_points_updated_at BEFORE UPDATE ON reservation_service_points FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-reservation_service_point_revisions"></a>
### `reservation_service_point_revisions`

- **Purpose:** Revision history capturing administrative edits to reservation pickup or drop-off service points.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`2` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`reservation_service_points`](#table-reservation_service_points), [`users`](#table-users)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reservation_id` | `uuid` | NO | — |
| `direction` | `character varying(16)` | NO | — |
| `revision` | `integer` | NO | — |
| `snapshot` | `jsonb` | NO | — |
| `changed_by` | `uuid` | YES | — |
| `reason` | `character varying(250)` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (5)
- `reservation_id` → [`reservation_service_points`](#table-reservation_service_points).`reservation_id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `fk_service_point_revision`)
- `reservation_id` → [`reservation_service_points`](#table-reservation_service_points).`direction` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `fk_service_point_revision`)
- `changed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reservation_service_point_revisions_changed_by_fkey`)
- `direction` → [`reservation_service_points`](#table-reservation_service_points).`reservation_id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `fk_service_point_revision`)
- `direction` → [`reservation_service_points`](#table-reservation_service_points).`direction` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `fk_service_point_revision`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_service_point_revision`: `UNIQUE (reservation_id, direction, revision)`

#### Indexes (3)
- `idx_fk_reservation_service_point_revisions_changed_by`: `CREATE INDEX idx_fk_reservation_service_point_revisions_changed_by ON public.reservation_service_point_revisions USING btree (changed_by)`
- `reservation_service_point_revisions_pkey` [PK]: `CREATE UNIQUE INDEX reservation_service_point_revisions_pkey ON public.reservation_service_point_revisions USING btree (id)`
- `uq_service_point_revision` [UNIQUE]: `CREATE UNIQUE INDEX uq_service_point_revision ON public.reservation_service_point_revisions USING btree (reservation_id, direction, revision)`

<a id="table-reservation_checkin_credentials"></a>
### `reservation_checkin_credentials`

- **Purpose:** Hashed one-time collection PIN/code provisioned for secure vehicle check-in handover verification at an agency.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`79` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (reservation_id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`reservations`](#table-reservations), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `reservation_id` | `uuid` | NO | — |
| `customer_id` | `uuid` | NO | — |
| `agency_id` | `uuid` | NO | — |
| `code_hash` | `character(64)` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `failed_attempts` | `smallint` | NO | `0` |
| `first_viewed_at` | `timestamp with time zone` | YES | — |
| `last_rotated_at` | `timestamp with time zone` | YES | — |
| `consumed_at` | `timestamp with time zone` | YES | — |
| `revoked_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `agency_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `reservation_checkin_credentials_agency_id_fkey`)
- `customer_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `reservation_checkin_credentials_customer_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `reservation_checkin_credentials_reservation_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `reservation_checkin_credentials_failed_attempts_check`: `CHECK (failed_attempts >= 0 AND failed_attempts <= 5)`

#### Indexes (3)
- `idx_checkin_credentials_customer`: `CREATE INDEX idx_checkin_credentials_customer ON public.reservation_checkin_credentials USING btree (customer_id, expires_at)`
- `idx_fk_reservation_checkin_credentials_agency_id`: `CREATE INDEX idx_fk_reservation_checkin_credentials_agency_id ON public.reservation_checkin_credentials USING btree (agency_id)`
- `reservation_checkin_credentials_pkey` [PK]: `CREATE UNIQUE INDEX reservation_checkin_credentials_pkey ON public.reservation_checkin_credentials USING btree (reservation_id)`

<a id="table-premium_extras"></a>
### `premium_extras`

- **Purpose:** Optional purchasable concierge add-ons (chauffeur, insurance upgrade, luggage delivery, GPS) priced server-side.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`4` rows · `48 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`reservation_extras`](#table-reservation_extras)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `code` | `character varying(40)` | NO | — |
| `name` | `character varying(100)` | NO | — |
| `description` | `character varying(500)` | YES | — |
| `category` | `character varying(20)` | NO | — |
| `pricing` | `character varying(10)` | NO | — |
| `amount` | `numeric(10,2)` | NO | — |
| `enabled` | `boolean` | NO | `true` |

#### Inbound Referencing Foreign Keys (1)
- [`reservation_extras`](#table-reservation_extras).`extra_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `premium_extras_amount_check`: `CHECK (amount >= 0::numeric)`
- **CHECK** `premium_extras_category_check`: `CHECK (category::text = ANY (ARRAY['equipment'::character varying, 'driver'::character varying, 'protection'::character varying]::text[]))`
- **CHECK** `premium_extras_pricing_check`: `CHECK (pricing::text = ANY (ARRAY['daily'::character varying, 'once'::character varying]::text[]))`
- **UNIQUE** `premium_extras_code_key`: `UNIQUE (code)`

#### Indexes (2)
- `premium_extras_code_key` [UNIQUE]: `CREATE UNIQUE INDEX premium_extras_code_key ON public.premium_extras USING btree (code)`
- `premium_extras_pkey` [PK]: `CREATE UNIQUE INDEX premium_extras_pkey ON public.premium_extras USING btree (id)`

<a id="table-premium_promotions"></a>
### `premium_promotions`

- **Purpose:** Promotional discount codes with percentage/fixed rebates, validity windows, and redemption caps.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`2` rows · `24 KB` total relation size
- **Primary Key:** `PRIMARY KEY (code)`
- **Related Tables:** None (standalone table)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `code` | `character varying(30)` | NO | — |
| `percentage` | `smallint` | NO | — |
| `starts_at` | `timestamp with time zone` | NO | — |
| `expires_at` | `timestamp with time zone` | NO | — |
| `max_uses` | `integer` | YES | — |
| `uses` | `integer` | NO | `0` |
| `enabled` | `boolean` | NO | `true` |

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `chk_promotion_dates`: `CHECK (expires_at > starts_at)`
- **CHECK** `premium_promotions_max_uses_check`: `CHECK (max_uses > 0)`
- **CHECK** `premium_promotions_percentage_check`: `CHECK (percentage >= 1 AND percentage <= 50)`
- **CHECK** `premium_promotions_uses_check`: `CHECK (uses >= 0)`

#### Indexes (1)
- `premium_promotions_pkey` [PK]: `CREATE UNIQUE INDEX premium_promotions_pkey ON public.premium_promotions USING btree (code)`

<a id="table-reservation_extras"></a>
### `reservation_extras`

- **Purpose:** Join table recording extra add-ons and quantities snapshotted onto a reservation.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`47` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (reservation_id, extra_id)`
- **Related Tables:** [`premium_extras`](#table-premium_extras), [`reservations`](#table-reservations)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `reservation_id` | `uuid` | NO | — |
| `extra_id` | `uuid` | NO | — |
| `name_snapshot` | `character varying(100)` | NO | — |
| `amount_snapshot` | `numeric(10,2)` | NO | — |
| `pricing_snapshot` | `character varying(10)` | NO | `'once'::character varying` |
| `unit_price_snapshot` | `numeric(10,2)` | NO | `0` |

#### Outbound Foreign Keys (2)
- `extra_id` → [`premium_extras`](#table-premium_extras).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reservation_extras_extra_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `reservation_extras_reservation_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `reservation_extras_pricing_snapshot_check`: `CHECK (pricing_snapshot::text = ANY (ARRAY['once'::character varying, 'daily'::character varying]::text[]))`
- **CHECK** `reservation_extras_unit_price_snapshot_check`: `CHECK (unit_price_snapshot >= 0::numeric)`

#### Indexes (2)
- `idx_fk_reservation_extras_extra_id`: `CREATE INDEX idx_fk_reservation_extras_extra_id ON public.reservation_extras USING btree (extra_id)`
- `reservation_extras_pkey` [PK]: `CREATE UNIQUE INDEX reservation_extras_pkey ON public.reservation_extras USING btree (reservation_id, extra_id)`

<a id="table-delivery_quotes"></a>
### `delivery_quotes`

- **Purpose:** Server-computed short-lived pricing quotes persisted prior to booking submission to prevent browser price tampering.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`35` rows · `304 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`reservations`](#table-reservations), [`service_zones`](#table-service_zones), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (17)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `created_for` | `uuid` | YES | — |
| `vehicle_id` | `uuid` | NO | — |
| `pickup_at` | `timestamp with time zone` | NO | — |
| `return_at` | `timestamp with time zone` | NO | — |
| `zone_id` | `uuid` | YES | — |
| `pickup_method` | `character varying(20)` | NO | — |
| `dropoff_method` | `character varying(20)` | NO | — |
| `pickup_point` | `jsonb` | NO | — |
| `dropoff_point` | `jsonb` | NO | — |
| `breakdown` | `jsonb` | NO | — |
| `policy_version` | `integer` | NO | `1` |
| `status` | `character varying(12)` | NO | `'issued'::character varying` |
| `calculated_at` | `timestamp with time zone` | NO | `now()` |
| `expires_at` | `timestamp with time zone` | NO | — |
| `accepted_reservation_id` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (4)
- `zone_id` → [`service_zones`](#table-service_zones).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delivery_quotes_zone_id_fkey`)
- `created_for` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delivery_quotes_created_for_fkey`)
- `accepted_reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delivery_quotes_accepted_reservation_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delivery_quotes_vehicle_id_fkey`)

#### Unique, Check & Exclusion Constraints (6)
- **CHECK** `chk_delivery_quote_expiry`: `CHECK (expires_at > calculated_at)`
- **CHECK** `chk_delivery_quote_window`: `CHECK (return_at > pickup_at)`
- **CHECK** `delivery_quotes_dropoff_method_check`: `CHECK (dropoff_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))`
- **CHECK** `delivery_quotes_pickup_method_check`: `CHECK (pickup_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[]))`
- **CHECK** `delivery_quotes_policy_version_check`: `CHECK (policy_version >= 1)`
- **CHECK** `delivery_quotes_status_check`: `CHECK (status::text = ANY (ARRAY['issued'::character varying, 'accepted'::character varying, 'expired'::character varying, 'superseded'::character varying]::text[]))`

#### Indexes (6)
- `delivery_quotes_pkey` [PK]: `CREATE UNIQUE INDEX delivery_quotes_pkey ON public.delivery_quotes USING btree (id)`
- `idx_delivery_quotes_creator`: `CREATE INDEX idx_delivery_quotes_creator ON public.delivery_quotes USING btree (created_for, created_at DESC)`
- `idx_delivery_quotes_status`: `CREATE INDEX idx_delivery_quotes_status ON public.delivery_quotes USING btree (status, expires_at)`
- `idx_fk_delivery_quotes_accepted_reservation_id`: `CREATE INDEX idx_fk_delivery_quotes_accepted_reservation_id ON public.delivery_quotes USING btree (accepted_reservation_id)`
- `idx_fk_delivery_quotes_vehicle_id`: `CREATE INDEX idx_fk_delivery_quotes_vehicle_id ON public.delivery_quotes USING btree (vehicle_id)`
- `idx_fk_delivery_quotes_zone_id`: `CREATE INDEX idx_fk_delivery_quotes_zone_id ON public.delivery_quotes USING btree (zone_id)`

<a id="table-delivery_pricing_rules"></a>
### `delivery_pricing_rules`

- **Purpose:** Configurable geographic/distance calculation rules governing vehicle delivery and collection surcharges.
- **Application Functionality:** Reservations, Quotes & Premium Experience
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`2` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`service_zones`](#table-service_zones), [`users`](#table-users)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `zone_id` | `uuid` | NO | — |
| `service_type` | `character varying(24)` | NO | — |
| `fee_mode` | `character varying(16)` | NO | `'fixed'::character varying` |
| `fixed_fee` | `numeric(10,2)` | YES | — |
| `currency` | `character(3)` | NO | `'EUR'::bpchar` |
| `minimum_fee` | `numeric(10,2)` | YES | — |
| `modifiers` | `jsonb` | NO | `'{}'::jsonb` |
| `status` | `character varying(12)` | NO | `'draft'::character varying` |
| `effective_from` | `timestamp with time zone` | YES | — |
| `effective_to` | `timestamp with time zone` | YES | — |
| `notes` | `character varying(500)` | YES | — |
| `created_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `zone_id` → [`service_zones`](#table-service_zones).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `delivery_pricing_rules_zone_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delivery_pricing_rules_created_by_fkey`)

#### Unique, Check & Exclusion Constraints (6)
- **CHECK** `chk_delivery_pricing_window`: `CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to > effective_from)`
- **CHECK** `delivery_pricing_rules_fee_mode_check`: `CHECK (fee_mode::text = ANY (ARRAY['fixed'::character varying, 'formula'::character varying]::text[]))`
- **CHECK** `delivery_pricing_rules_fixed_fee_check`: `CHECK (fixed_fee >= 0::numeric)`
- **CHECK** `delivery_pricing_rules_minimum_fee_check`: `CHECK (minimum_fee >= 0::numeric)`
- **CHECK** `delivery_pricing_rules_service_type_check`: `CHECK (service_type::text = ANY (ARRAY['door_pickup'::character varying, 'door_dropoff'::character varying, 'reposition'::character varying]::text[]))`
- **CHECK** `delivery_pricing_rules_status_check`: `CHECK (status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'retired'::character varying]::text[]))`

#### Indexes (3)
- `delivery_pricing_rules_pkey` [PK]: `CREATE UNIQUE INDEX delivery_pricing_rules_pkey ON public.delivery_pricing_rules USING btree (id)`
- `idx_fk_delivery_pricing_rules_created_by`: `CREATE INDEX idx_fk_delivery_pricing_rules_created_by ON public.delivery_pricing_rules USING btree (created_by)`
- `uq_delivery_pricing_active` [UNIQUE]: `CREATE UNIQUE INDEX uq_delivery_pricing_active ON public.delivery_pricing_rules USING btree (zone_id, service_type) WHERE ((status)::text = 'active'::text)`

#### Triggers (1)
- `trg_delivery_pricing_rules_updated_at`: `CREATE TRIGGER trg_delivery_pricing_rules_updated_at BEFORE UPDATE ON delivery_pricing_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

---

## Domain: Payments, Security Deposits, Invoices & Documents

> **Application Functionality:** Finance, Stripe Checkout & PDF Documents · [Domain ERD](ERD_BY_MODULE/06_FINANCE_AND_DOCUMENTS.md)

<a id="table-payments"></a>
### `payments`

- **Purpose:** Immutable append-only financial ledger protected by reject_payment_mutation() logging rental payments, deposits, extra charges, and refunds.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`128` rows · `224 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`users`](#table-users)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | YES | — |
| `type` | `payment_type` | NO | — |
| `method` | `payment_method` | NO | — |
| `amount` | `numeric(12,2)` | NO | — |
| `currency` | `character(3)` | NO | `'EUR'::bpchar` |
| `paid_at` | `timestamp with time zone` | NO | `now()` |
| `reference` | `character varying(100)` | YES | — |
| `recorded_by` | `uuid` | YES | — |
| `notes` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `reservation_id` | `uuid` | NO | — |
| `provider` | `character varying(20)` | YES | — |
| `is_simulated` | `boolean` | YES | `false` |
| `is_demo` | `boolean` | YES | `false` |

#### Outbound Foreign Keys (3)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `payments_reservation_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `payments_rental_id_fkey`)
- `recorded_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `payments_recorded_by_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `payments_amount_check`: `CHECK (amount > 0::numeric)`

#### Indexes (8)
- `idx_fk_payments_recorded_by`: `CREATE INDEX idx_fk_payments_recorded_by ON public.payments USING btree (recorded_by)`
- `idx_payments_paid_at`: `CREATE INDEX idx_payments_paid_at ON public.payments USING btree (paid_at)`
- `idx_payments_rental`: `CREATE INDEX idx_payments_rental ON public.payments USING btree (rental_id)`
- `idx_payments_reservation`: `CREATE INDEX idx_payments_reservation ON public.payments USING btree (reservation_id, paid_at DESC)`
- `payments_pkey` [PK]: `CREATE UNIQUE INDEX payments_pkey ON public.payments USING btree (id)`
- `uq_payment_manual_reference` [UNIQUE]: `CREATE UNIQUE INDEX uq_payment_manual_reference ON public.payments USING btree (rental_id, type, reference) WHERE (reference IS NOT NULL)`
- `uq_payment_manual_reference_by_reservation` [UNIQUE]: `CREATE UNIQUE INDEX uq_payment_manual_reference_by_reservation ON public.payments USING btree (reservation_id, type, reference) WHERE (reference IS NOT NULL)`
- `uq_payments_stripe_reference` [UNIQUE]: `CREATE UNIQUE INDEX uq_payments_stripe_reference ON public.payments USING btree (reference) WHERE (((provider)::text = 'stripe'::text) AND (reference IS NOT NULL))`

#### Triggers (1)
- `trg_payments_append_only`: `CREATE TRIGGER trg_payments_append_only BEFORE DELETE OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION reject_payment_mutation()`

<a id="table-security_deposits"></a>
### `security_deposits`

- **Purpose:** Pre-authorized, held, partially retained, released, or forfeited deposit lifecycle tied to each rental/reservation.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`53` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rentals`](#table-rentals), [`reservations`](#table-reservations)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | YES | — |
| `amount` | `numeric(10,2)` | NO | — |
| `status` | `deposit_status` | NO | `'pending'::deposit_status` |
| `retained_amount` | `numeric(10,2)` | NO | `0` |
| `retention_reason` | `text` | YES | — |
| `held_at` | `timestamp with time zone` | YES | — |
| `released_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `reservation_id` | `uuid` | NO | — |

#### Outbound Foreign Keys (2)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `security_deposits_rental_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `security_deposits_reservation_id_fkey`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_retained_le_amount`: `CHECK (retained_amount <= amount)`
- **CHECK** `chk_retention_reason`: `CHECK (retained_amount = 0::numeric OR retention_reason IS NOT NULL)`
- **CHECK** `security_deposits_amount_check`: `CHECK (amount >= 0::numeric)`
- **CHECK** `security_deposits_retained_amount_check`: `CHECK (retained_amount >= 0::numeric)`
- **UNIQUE** `security_deposits_rental_id_key`: `UNIQUE (rental_id)`

#### Indexes (3)
- `security_deposits_pkey` [PK]: `CREATE UNIQUE INDEX security_deposits_pkey ON public.security_deposits USING btree (id)`
- `security_deposits_rental_id_key` [UNIQUE]: `CREATE UNIQUE INDEX security_deposits_rental_id_key ON public.security_deposits USING btree (rental_id)`
- `uq_security_deposit_reservation` [UNIQUE]: `CREATE UNIQUE INDEX uq_security_deposit_reservation ON public.security_deposits USING btree (reservation_id)`

#### Triggers (1)
- `trg_security_deposits_updated_at`: `CREATE TRIGGER trg_security_deposits_updated_at BEFORE UPDATE ON security_deposits FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-additional_charges"></a>
### `additional_charges`

- **Purpose:** Post-rental itemized surcharges (late_return, fuel, mileage, damage, cleaning, other) applied before deposit settlement.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`inspection_damages`](#table-inspection_damages), [`invoice_items`](#table-invoice_items), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `type` | `charge_type` | NO | — |
| `description` | `character varying(255)` | NO | — |
| `amount` | `numeric(10,2)` | NO | — |
| `inspection_damage_id` | `uuid` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `inspection_damage_id` → [`inspection_damages`](#table-inspection_damages).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `additional_charges_inspection_damage_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `additional_charges_rental_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `additional_charges_created_by_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`invoice_items`](#table-invoice_items).`additional_charge_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `additional_charges_amount_check`: `CHECK (amount > 0::numeric)`

#### Indexes (4)
- `additional_charges_pkey` [PK]: `CREATE UNIQUE INDEX additional_charges_pkey ON public.additional_charges USING btree (id)`
- `idx_charges_rental`: `CREATE INDEX idx_charges_rental ON public.additional_charges USING btree (rental_id)`
- `idx_fk_additional_charges_created_by`: `CREATE INDEX idx_fk_additional_charges_created_by ON public.additional_charges USING btree (created_by)`
- `idx_fk_additional_charges_inspection_damage_id`: `CREATE INDEX idx_fk_additional_charges_inspection_damage_id ON public.additional_charges USING btree (inspection_damage_id)`

<a id="table-invoices"></a>
### `invoices`

- **Purpose:** Commercial invoice header records with sequential invoice numbers, totals, VAT snapshots, and draft/issued/paid/void states.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `88 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`credit_notes`](#table-credit_notes), [`documents`](#table-documents), [`invoice_items`](#table-invoice_items), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (13)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `invoice_number` | `character varying(20)` | YES | — |
| `rental_id` | `uuid` | NO | — |
| `status` | `invoice_status` | NO | `'draft'::invoice_status` |
| `currency` | `character(3)` | NO | `'EUR'::bpchar` |
| `subtotal` | `numeric(12,2)` | NO | — |
| `tax_rate` | `numeric(5,2)` | NO | `0` |
| `tax_amount` | `numeric(12,2)` | NO | — |
| `total_amount` | `numeric(12,2)` | NO | — |
| `issued_at` | `timestamp with time zone` | YES | — |
| `issued_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `issued_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `invoices_issued_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `invoices_rental_id_fkey`)

#### Inbound Referencing Foreign Keys (3)
- [`credit_notes`](#table-credit_notes).`invoice_id` → `id` (`ON DELETE RESTRICT`)
- [`documents`](#table-documents).`invoice_id` → `id` (`ON DELETE SET NULL`)
- [`invoice_items`](#table-invoice_items).`invoice_id` → `id` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (6)
- **CHECK** `chk_invoice_issued`: `CHECK (status = 'draft'::invoice_status OR invoice_number IS NOT NULL AND issued_at IS NOT NULL)`
- **CHECK** `chk_invoice_total`: `CHECK (total_amount = (subtotal + tax_amount))`
- **CHECK** `invoices_subtotal_check`: `CHECK (subtotal >= 0::numeric)`
- **CHECK** `invoices_tax_amount_check`: `CHECK (tax_amount >= 0::numeric)`
- **CHECK** `invoices_tax_rate_check`: `CHECK (tax_rate >= 0::numeric AND tax_rate <= 100::numeric)`
- **UNIQUE** `invoices_invoice_number_key`: `UNIQUE (invoice_number)`

#### Indexes (5)
- `idx_fk_invoices_issued_by`: `CREATE INDEX idx_fk_invoices_issued_by ON public.invoices USING btree (issued_by)`
- `idx_invoices_rental`: `CREATE INDEX idx_invoices_rental ON public.invoices USING btree (rental_id)`
- `invoices_invoice_number_key` [UNIQUE]: `CREATE UNIQUE INDEX invoices_invoice_number_key ON public.invoices USING btree (invoice_number)`
- `invoices_pkey` [PK]: `CREATE UNIQUE INDEX invoices_pkey ON public.invoices USING btree (id)`
- `uq_issued_invoice_per_rental` [UNIQUE]: `CREATE UNIQUE INDEX uq_issued_invoice_per_rental ON public.invoices USING btree (rental_id) WHERE (status = 'issued'::invoice_status)`

#### Triggers (1)
- `trg_invoices_updated_at`: `CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-invoice_items"></a>
### `invoice_items`

- **Purpose:** Line-item breakdown attached to each commercial invoice.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`additional_charges`](#table-additional_charges), [`invoices`](#table-invoices)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `invoice_id` | `uuid` | NO | — |
| `description` | `character varying(255)` | NO | — |
| `quantity` | `numeric(10,2)` | NO | — |
| `unit_price` | `numeric(10,2)` | NO | — |
| `line_total` | `numeric(12,2)` | YES | `round((quantity * unit_price), 2)` |
| `additional_charge_id` | `uuid` | YES | — |

#### Outbound Foreign Keys (2)
- `additional_charge_id` → [`additional_charges`](#table-additional_charges).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `invoice_items_additional_charge_id_fkey`)
- `invoice_id` → [`invoices`](#table-invoices).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `invoice_items_invoice_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `invoice_items_quantity_check`: `CHECK (quantity > 0::numeric)`
- **CHECK** `invoice_items_unit_price_check`: `CHECK (unit_price >= 0::numeric)`

#### Indexes (3)
- `idx_fk_invoice_items_additional_charge_id`: `CREATE INDEX idx_fk_invoice_items_additional_charge_id ON public.invoice_items USING btree (additional_charge_id)`
- `idx_invoice_items_invoice`: `CREATE INDEX idx_invoice_items_invoice ON public.invoice_items USING btree (invoice_id)`
- `invoice_items_pkey` [PK]: `CREATE UNIQUE INDEX invoice_items_pkey ON public.invoice_items USING btree (id)`

<a id="table-credit_notes"></a>
### `credit_notes`

- **Purpose:** Reversal/credit adjustment documents tied to issued invoices and sequential credit_note_number_seq.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`documents`](#table-documents), [`invoices`](#table-invoices), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('CN-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('credit_note_number_seq'::regclass))::text, 6, '0'::text))` |
| `invoice_id` | `uuid` | NO | — |
| `rental_id` | `uuid` | NO | — |
| `amount` | `numeric(12,2)` | NO | — |
| `currency` | `character(3)` | NO | `'EUR'::bpchar` |
| `reason` | `text` | NO | — |
| `document_id` | `uuid` | YES | — |
| `issued_by` | `uuid` | NO | — |
| `issued_at` | `timestamp with time zone` | NO | `now()` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (4)
- `issued_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `credit_notes_issued_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `credit_notes_rental_id_fkey`)
- `document_id` → [`documents`](#table-documents).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `credit_notes_document_id_fkey`)
- `invoice_id` → [`invoices`](#table-invoices).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `credit_notes_invoice_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `credit_notes_amount_check`: `CHECK (amount > 0::numeric)`
- **UNIQUE** `credit_notes_reference_key`: `UNIQUE (reference)`

#### Indexes (6)
- `credit_notes_pkey` [PK]: `CREATE UNIQUE INDEX credit_notes_pkey ON public.credit_notes USING btree (id)`
- `credit_notes_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX credit_notes_reference_key ON public.credit_notes USING btree (reference)`
- `idx_credit_notes_invoice`: `CREATE INDEX idx_credit_notes_invoice ON public.credit_notes USING btree (invoice_id, issued_at DESC)`
- `idx_credit_notes_rental`: `CREATE INDEX idx_credit_notes_rental ON public.credit_notes USING btree (rental_id, issued_at DESC)`
- `idx_fk_credit_notes_document_id`: `CREATE INDEX idx_fk_credit_notes_document_id ON public.credit_notes USING btree (document_id)`
- `idx_fk_credit_notes_issued_by`: `CREATE INDEX idx_fk_credit_notes_issued_by ON public.credit_notes USING btree (issued_by)`

<a id="table-stripe_processed_events"></a>
### `stripe_processed_events`

- **Purpose:** Webhook idempotency ledger storing processed Stripe event IDs to guarantee exact-once payment confirmation.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`6` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`reservations`](#table-reservations)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `event_id` | `character varying(255)` | NO | — |
| `event_type` | `character varying(100)` | NO | — |
| `reservation_id` | `uuid` | YES | — |
| `payload` | `jsonb` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `stripe_processed_events_reservation_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `stripe_processed_events_event_id_key`: `UNIQUE (event_id)`

#### Indexes (3)
- `idx_fk_stripe_processed_events_reservation_id`: `CREATE INDEX idx_fk_stripe_processed_events_reservation_id ON public.stripe_processed_events USING btree (reservation_id)`
- `stripe_processed_events_event_id_key` [UNIQUE]: `CREATE UNIQUE INDEX stripe_processed_events_event_id_key ON public.stripe_processed_events USING btree (event_id)`
- `stripe_processed_events_pkey` [PK]: `CREATE UNIQUE INDEX stripe_processed_events_pkey ON public.stripe_processed_events USING btree (id)`

<a id="table-documents"></a>
### `documents`

- **Purpose:** Metadata index tracking generated commercial invoices, rental contracts, receipts, handover/return reports, and amendments.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `128 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`credit_notes`](#table-credit_notes), [`document_events`](#table-document_events), [`invoices`](#table-invoices), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (22)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `invoice_id` | `uuid` | YES | — |
| `type` | `document_type` | NO | — |
| `file_name` | `character varying(255)` | NO | — |
| `storage_path` | `text` | NO | — |
| `mime_type` | `character varying(100)` | NO | `'application/pdf'::character varying` |
| `size_bytes` | `integer` | NO | — |
| `sha256` | `character(64)` | NO | — |
| `generated_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `reference` | `character varying(32)` | YES | — |
| `status` | `document_status` | NO | `'issued'::document_status` |
| `revision` | `integer` | NO | `1` |
| `supersedes_id` | `uuid` | YES | — |
| `snapshot` | `jsonb` | NO | `'{}'::jsonb` |
| `signature_kind` | `character varying(24)` | YES | — |
| `signed_by` | `uuid` | YES | — |
| `signed_at` | `timestamp with time zone` | YES | — |
| `revoked_at` | `timestamp with time zone` | YES | — |
| `revoked_by` | `uuid` | YES | — |
| `revoke_reason` | `text` | YES | — |

#### Outbound Foreign Keys (6)
- `revoked_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `documents_revoked_by_fkey`)
- `generated_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `documents_generated_by_fkey`)
- `invoice_id` → [`invoices`](#table-invoices).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `documents_invoice_id_fkey`)
- `signed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `documents_signed_by_fkey`)
- `supersedes_id` → [`documents`](#table-documents).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `documents_supersedes_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `documents_rental_id_fkey`)

#### Inbound Referencing Foreign Keys (3)
- [`credit_notes`](#table-credit_notes).`document_id` → `id` (`ON DELETE SET NULL`)
- [`document_events`](#table-document_events).`document_id` → `id` (`ON DELETE RESTRICT`)
- [`documents`](#table-documents).`supersedes_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `documents_revision_check`: `CHECK (revision > 0)`
- **CHECK** `documents_signature_kind_check`: `CHECK (signature_kind IS NULL OR (signature_kind::text = ANY (ARRAY['handover_acknowledgement'::character varying, 'contract_acceptance'::character varying]::text[])))`
- **CHECK** `documents_size_bytes_check`: `CHECK (size_bytes > 0)`
- **UNIQUE** `documents_storage_path_key`: `UNIQUE (storage_path)`

#### Indexes (10)
- `documents_pkey` [PK]: `CREATE UNIQUE INDEX documents_pkey ON public.documents USING btree (id)`
- `documents_storage_path_key` [UNIQUE]: `CREATE UNIQUE INDEX documents_storage_path_key ON public.documents USING btree (storage_path)`
- `idx_documents_rental`: `CREATE INDEX idx_documents_rental ON public.documents USING btree (rental_id)`
- `idx_documents_supersedes`: `CREATE INDEX idx_documents_supersedes ON public.documents USING btree (supersedes_id) WHERE (supersedes_id IS NOT NULL)`
- `idx_documents_type`: `CREATE INDEX idx_documents_type ON public.documents USING btree (type, created_at DESC)`
- `idx_fk_documents_generated_by`: `CREATE INDEX idx_fk_documents_generated_by ON public.documents USING btree (generated_by)`
- `idx_fk_documents_invoice_id`: `CREATE INDEX idx_fk_documents_invoice_id ON public.documents USING btree (invoice_id)`
- `idx_fk_documents_revoked_by`: `CREATE INDEX idx_fk_documents_revoked_by ON public.documents USING btree (revoked_by)`
- `idx_fk_documents_signed_by`: `CREATE INDEX idx_fk_documents_signed_by ON public.documents USING btree (signed_by)`
- `uq_documents_reference` [UNIQUE]: `CREATE UNIQUE INDEX uq_documents_reference ON public.documents USING btree (reference) WHERE (reference IS NOT NULL)`

<a id="table-document_events"></a>
### `document_events`

- **Purpose:** Audit event stream tracking generation, signing, viewing, and archival transitions for documents.
- **Application Functionality:** Finance, Stripe Checkout & PDF Documents
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`documents`](#table-documents), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `document_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_status` | `character varying(24)` | YES | — |
| `to_status` | `character varying(24)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `document_events_actor_id_fkey`)
- `document_id` → [`documents`](#table-documents).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `document_events_document_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_document_event_seq`: `UNIQUE (document_id, seq)`

#### Indexes (3)
- `document_events_pkey` [PK]: `CREATE UNIQUE INDEX document_events_pkey ON public.document_events USING btree (id)`
- `idx_fk_document_events_actor_id`: `CREATE INDEX idx_fk_document_events_actor_id ON public.document_events USING btree (actor_id)`
- `uq_document_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_document_event_seq ON public.document_events USING btree (document_id, seq)`

---

## Domain: Rentals, Handover Inspections & Extensions

> **Application Functionality:** Active Rentals & Duration Extensions · [Domain ERD](ERD_BY_MODULE/07_RENTALS_AND_EXTENSIONS.md)

<a id="table-rentals"></a>
### `rentals`

- **Purpose:** Active or historical rental contract dossier created at check-in, storing odometer readings, actual return timestamps, and rental_status.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`33` rows · `152 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`additional_charges`](#table-additional_charges), [`collection_requests`](#table-collection_requests), [`credit_notes`](#table-credit_notes), [`customer_handovers`](#table-customer_handovers), [`documents`](#table-documents), [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`invoices`](#table-invoices), [`operational_delays`](#table-operational_delays), [`payments`](#table-payments), [`rental_extension_request_events`](#table-rental_extension_request_events), [`rental_extension_requests`](#table-rental_extension_requests), [`rental_extensions`](#table-rental_extensions), [`reservations`](#table-reservations), [`return_inspections`](#table-return_inspections), [`security_deposits`](#table-security_deposits), [`users`](#table-users), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_returns`](#table-vehicle_returns), [`vehicle_reviews`](#table-vehicle_reviews)

#### Columns (14)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `contract_number` | `character varying(20)` | NO | `((('CTR-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('contract_number_seq'::regclass))::text, 6, '0'::text))` |
| `reservation_id` | `uuid` | NO | — |
| `status` | `rental_status` | NO | `'active'::rental_status` |
| `started_at` | `timestamp with time zone` | NO | `now()` |
| `expected_return_at` | `timestamp with time zone` | NO | — |
| `returned_at` | `timestamp with time zone` | YES | — |
| `closed_at` | `timestamp with time zone` | YES | — |
| `opened_by` | `uuid` | NO | — |
| `closed_by` | `uuid` | YES | — |
| `notes` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `return_fee_policy_snapshot` | `jsonb` | YES | — |

#### Outbound Foreign Keys (3)
- `closed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rentals_closed_by_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rentals_reservation_id_fkey`)
- `opened_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rentals_opened_by_fkey`)

#### Inbound Referencing Foreign Keys (19)
- [`additional_charges`](#table-additional_charges).`rental_id` → `id` (`ON DELETE CASCADE`)
- [`collection_requests`](#table-collection_requests).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`credit_notes`](#table-credit_notes).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`customer_handovers`](#table-customer_handovers).`rental_id` → `id` (`ON DELETE NO ACTION`)
- [`documents`](#table-documents).`rental_id` → `id` (`ON DELETE CASCADE`)
- [`incidents`](#table-incidents).`rental_id` → `id` (`ON DELETE NO ACTION`)
- [`inspections`](#table-inspections).`rental_id` → `id` (`ON DELETE CASCADE`)
- [`invoices`](#table-invoices).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`operational_delays`](#table-operational_delays).`rental_id` → `id` (`ON DELETE NO ACTION`)
- [`payments`](#table-payments).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`rental_extension_request_events`](#table-rental_extension_request_events).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`rental_extension_requests`](#table-rental_extension_requests).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`rental_extensions`](#table-rental_extensions).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`return_inspections`](#table-return_inspections).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`security_deposits`](#table-security_deposits).`rental_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_location_events`](#table-vehicle_location_events).`rental_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_returns`](#table-vehicle_returns).`rental_id` → `id` (`ON DELETE RESTRICT`)
- [`vehicle_reviews`](#table-vehicle_reviews).`rental_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `chk_rental_dates`: `CHECK (expected_return_at > started_at)`
- **CHECK** `chk_rental_lifecycle`: `CHECK (status = 'active'::rental_status AND returned_at IS NULL AND closed_at IS NULL OR status = 'returned'::rental_status AND returned_at IS NOT NULL AND closed_at IS NULL OR status = 'closed'::rental_status AND closed_at IS NOT NULL)`
- **UNIQUE** `rentals_contract_number_key`: `UNIQUE (contract_number)`
- **UNIQUE** `rentals_reservation_id_key`: `UNIQUE (reservation_id)`

#### Indexes (6)
- `idx_fk_rentals_closed_by`: `CREATE INDEX idx_fk_rentals_closed_by ON public.rentals USING btree (closed_by)`
- `idx_fk_rentals_opened_by`: `CREATE INDEX idx_fk_rentals_opened_by ON public.rentals USING btree (opened_by)`
- `idx_rentals_status`: `CREATE INDEX idx_rentals_status ON public.rentals USING btree (status, expected_return_at)`
- `rentals_contract_number_key` [UNIQUE]: `CREATE UNIQUE INDEX rentals_contract_number_key ON public.rentals USING btree (contract_number)`
- `rentals_pkey` [PK]: `CREATE UNIQUE INDEX rentals_pkey ON public.rentals USING btree (id)`
- `rentals_reservation_id_key` [UNIQUE]: `CREATE UNIQUE INDEX rentals_reservation_id_key ON public.rentals USING btree (reservation_id)`

#### Triggers (1)
- `trg_rentals_updated_at`: `CREATE TRIGGER trg_rentals_updated_at BEFORE UPDATE ON rentals FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-rental_extensions"></a>
### `rental_extensions`

- **Purpose:** Approved rental duration extension records adjusting return dates and incremental rental charges.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rental_extension_requests`](#table-rental_extension_requests), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (10)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `old_return_at` | `timestamp with time zone` | NO | — |
| `new_return_at` | `timestamp with time zone` | NO | — |
| `old_total_amount` | `numeric(12,2)` | NO | — |
| `new_total_amount` | `numeric(12,2)` | NO | — |
| `additional_amount` | `numeric(12,2)` | NO | — |
| `extended_by` | `uuid` | NO | — |
| `reason` | `character varying(500)` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `rental_extensions_rental_id_fkey`)
- `extended_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rental_extensions_extended_by_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`rental_extension_requests`](#table-rental_extension_requests).`extension_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_extension_amount`: `CHECK (additional_amount = (new_total_amount - old_total_amount))`
- **CHECK** `chk_extension_later`: `CHECK (new_return_at > old_return_at)`
- **CHECK** `rental_extensions_additional_amount_check`: `CHECK (additional_amount >= 0::numeric)`
- **CHECK** `rental_extensions_check`: `CHECK (new_total_amount >= old_total_amount)`
- **CHECK** `rental_extensions_old_total_amount_check`: `CHECK (old_total_amount >= 0::numeric)`

#### Indexes (3)
- `idx_fk_rental_extensions_extended_by`: `CREATE INDEX idx_fk_rental_extensions_extended_by ON public.rental_extensions USING btree (extended_by)`
- `idx_rental_extensions_rental`: `CREATE INDEX idx_rental_extensions_rental ON public.rental_extensions USING btree (rental_id, created_at DESC)`
- `rental_extensions_pkey` [PK]: `CREATE UNIQUE INDEX rental_extensions_pkey ON public.rental_extensions USING btree (id)`

<a id="table-rental_extension_requests"></a>
### `rental_extension_requests`

- **Purpose:** Customer or admin-initiated requests to prolong an ongoing rental subject to availability checks.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rental_extension_request_events`](#table-rental_extension_request_events), [`rental_extensions`](#table-rental_extensions), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (14)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `requested_by` | `uuid` | NO | — |
| `requested_date` | `character varying(10)` | NO | — |
| `requested_time` | `character varying(5)` | YES | — |
| `requested_return_at` | `timestamp with time zone` | NO | — |
| `reason` | `character varying(500)` | YES | — |
| `status` | `character varying(16)` | NO | `'pending'::character varying` |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `decision_reason` | `character varying(500)` | YES | — |
| `extension_id` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (4)
- `extension_id` → [`rental_extensions`](#table-rental_extensions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rental_extension_requests_extension_id_fkey`)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rental_extension_requests_decided_by_fkey`)
- `requested_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rental_extension_requests_requested_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `rental_extension_requests_rental_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`rental_extension_request_events`](#table-rental_extension_request_events).`request_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_extension_request_status`: `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))`
- **CHECK** `rental_extension_requests_status_check`: `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))`

#### Indexes (7)
- `idx_fk_rental_extension_requests_decided_by`: `CREATE INDEX idx_fk_rental_extension_requests_decided_by ON public.rental_extension_requests USING btree (decided_by)`
- `idx_fk_rental_extension_requests_extension_id`: `CREATE INDEX idx_fk_rental_extension_requests_extension_id ON public.rental_extension_requests USING btree (extension_id)`
- `idx_fk_rental_extension_requests_requested_by`: `CREATE INDEX idx_fk_rental_extension_requests_requested_by ON public.rental_extension_requests USING btree (requested_by)`
- `idx_rental_extension_requests_rental`: `CREATE INDEX idx_rental_extension_requests_rental ON public.rental_extension_requests USING btree (rental_id, created_at DESC)`
- `idx_rental_extension_requests_status`: `CREATE INDEX idx_rental_extension_requests_status ON public.rental_extension_requests USING btree (status, created_at DESC)`
- `rental_extension_requests_pkey` [PK]: `CREATE UNIQUE INDEX rental_extension_requests_pkey ON public.rental_extension_requests USING btree (id)`
- `uq_rental_extension_request_pending` [UNIQUE]: `CREATE UNIQUE INDEX uq_rental_extension_request_pending ON public.rental_extension_requests USING btree (rental_id) WHERE ((status)::text = 'pending'::text)`

<a id="table-rental_extension_request_events"></a>
### `rental_extension_request_events`

- **Purpose:** Workflow state transition history for rental extension requests.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `40 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rental_extension_requests`](#table-rental_extension_requests), [`rentals`](#table-rentals), [`users`](#table-users)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `request_id` | `uuid` | NO | — |
| `rental_id` | `uuid` | NO | — |
| `from_status` | `character varying(16)` | YES | — |
| `to_status` | `character varying(16)` | NO | — |
| `actor_id` | `uuid` | YES | — |
| `message` | `character varying(500)` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `request_id` → [`rental_extension_requests`](#table-rental_extension_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `rental_extension_request_events_request_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `rental_extension_request_events_rental_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `rental_extension_request_events_actor_id_fkey`)

#### Indexes (4)
- `idx_fk_rental_extension_request_events_actor_id`: `CREATE INDEX idx_fk_rental_extension_request_events_actor_id ON public.rental_extension_request_events USING btree (actor_id)`
- `idx_fk_rental_extension_request_events_rental_id`: `CREATE INDEX idx_fk_rental_extension_request_events_rental_id ON public.rental_extension_request_events USING btree (rental_id)`
- `idx_rental_extension_request_events_request`: `CREATE INDEX idx_rental_extension_request_events_request ON public.rental_extension_request_events USING btree (request_id, created_at)`
- `rental_extension_request_events_pkey` [PK]: `CREATE UNIQUE INDEX rental_extension_request_events_pkey ON public.rental_extension_request_events USING btree (id)`

<a id="table-rental_fee_policy"></a>
### `rental_fee_policy`

- **Purpose:** Agency fee schedule configuration (late return hourly/daily rates, fuel per-liter penalty, excess km fee).
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`1` rows · `24 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** None (standalone table)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `smallint` | NO | — |
| `late_fee_per_day` | `numeric(10,2)` | NO | `0` |
| `fuel_fee_per_percent` | `numeric(10,2)` | NO | `0` |
| `mileage_allowance_per_day` | `integer` | NO | `200` |
| `excess_mileage_fee` | `numeric(10,2)` | NO | `0` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `rental_fee_policy_excess_mileage_fee_check`: `CHECK (excess_mileage_fee >= 0::numeric)`
- **CHECK** `rental_fee_policy_fuel_fee_per_percent_check`: `CHECK (fuel_fee_per_percent >= 0::numeric)`
- **CHECK** `rental_fee_policy_id_check`: `CHECK (id = 1)`
- **CHECK** `rental_fee_policy_late_fee_per_day_check`: `CHECK (late_fee_per_day >= 0::numeric)`
- **CHECK** `rental_fee_policy_mileage_allowance_per_day_check`: `CHECK (mileage_allowance_per_day >= 0)`

#### Indexes (1)
- `rental_fee_policy_pkey` [PK]: `CREATE UNIQUE INDEX rental_fee_policy_pkey ON public.rental_fee_policy USING btree (id)`

<a id="table-inspections"></a>
### `inspections`

- **Purpose:** Handover and return physical condition checklists enforced by trg_inspection_mileage() preventing decreasing odometer readings.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`31` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incident_damages`](#table-incident_damages), [`inspection_damages`](#table-inspection_damages), [`inspection_photos`](#table-inspection_photos), [`rentals`](#table-rentals), [`return_damages`](#table-return_damages), [`return_evidence`](#table-return_evidence), [`return_inspections`](#table-return_inspections), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns)

#### Columns (10)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `type` | `inspection_type` | NO | — |
| `performed_at` | `timestamp with time zone` | NO | `now()` |
| `performed_by` | `uuid` | NO | — |
| `mileage_km` | `integer` | YES | — |
| `fuel_level_pct` | `smallint` | YES | — |
| `overall_condition` | `condition_rating` | YES | — |
| `notes` | `text` | YES | — |
| `transport_mission_id` | `uuid` | YES | — |

#### Outbound Foreign Keys (3)
- `transport_mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `inspections_transport_mission_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `inspections_rental_id_fkey`)
- `performed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `inspections_performed_by_fkey`)

#### Inbound Referencing Foreign Keys (7)
- [`incident_damages`](#table-incident_damages).`reference_inspection_id` → `id` (`ON DELETE NO ACTION`)
- [`inspection_damages`](#table-inspection_damages).`inspection_id` → `id` (`ON DELETE CASCADE`)
- [`inspection_photos`](#table-inspection_photos).`inspection_id` → `id` (`ON DELETE RESTRICT`)
- [`return_damages`](#table-return_damages).`reference_inspection_id` → `id` (`ON DELETE NO ACTION`)
- [`return_evidence`](#table-return_evidence).`inspection_id` → `id` (`ON DELETE CASCADE`)
- [`return_inspections`](#table-return_inspections).`inspection_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`inspection_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (3)
- **CHECK** `inspections_fuel_level_pct_check`: `CHECK (fuel_level_pct >= 0 AND fuel_level_pct <= 100)`
- **CHECK** `inspections_mileage_km_check`: `CHECK (mileage_km >= 0)`
- **UNIQUE** `uq_inspection_per_type`: `UNIQUE (rental_id, type)`

#### Indexes (4)
- `idx_fk_inspections_performed_by`: `CREATE INDEX idx_fk_inspections_performed_by ON public.inspections USING btree (performed_by)`
- `idx_fk_inspections_transport_mission_id`: `CREATE INDEX idx_fk_inspections_transport_mission_id ON public.inspections USING btree (transport_mission_id)`
- `inspections_pkey` [PK]: `CREATE UNIQUE INDEX inspections_pkey ON public.inspections USING btree (id)`
- `uq_inspection_per_type` [UNIQUE]: `CREATE UNIQUE INDEX uq_inspection_per_type ON public.inspections USING btree (rental_id, type)`

#### Triggers (1)
- `trg_inspections_mileage`: `CREATE TRIGGER trg_inspections_mileage BEFORE INSERT ON inspections FOR EACH ROW EXECUTE FUNCTION trg_inspection_mileage()`

<a id="table-inspection_photos"></a>
### `inspection_photos`

- **Purpose:** Photographic evidence records attached to handover/return inspections.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`inspections`](#table-inspections)

#### Columns (4)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `inspection_id` | `uuid` | NO | — |
| `photo_path` | `text` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `inspection_photos_inspection_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `inspection_photos_photo_path_key`: `UNIQUE (photo_path)`

#### Indexes (3)
- `idx_inspection_photos_inspection`: `CREATE INDEX idx_inspection_photos_inspection ON public.inspection_photos USING btree (inspection_id, created_at)`
- `inspection_photos_photo_path_key` [UNIQUE]: `CREATE UNIQUE INDEX inspection_photos_photo_path_key ON public.inspection_photos USING btree (photo_path)`
- `inspection_photos_pkey` [PK]: `CREATE UNIQUE INDEX inspection_photos_pkey ON public.inspection_photos USING btree (id)`

<a id="table-inspection_damages"></a>
### `inspection_damages`

- **Purpose:** Granular damage findings logged during standard vehicle inspections.
- **Application Functionality:** Active Rentals & Duration Extensions
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `48 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`additional_charges`](#table-additional_charges), [`inspections`](#table-inspections)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `inspection_id` | `uuid` | NO | — |
| `vehicle_zone` | `character varying(60)` | NO | — |
| `description` | `text` | NO | — |
| `severity` | `damage_severity` | NO | — |
| `estimated_repair_cost` | `numeric(10,2)` | YES | — |
| `photo_path` | `text` | YES | — |

#### Outbound Foreign Keys (1)
- `inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `inspection_damages_inspection_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`additional_charges`](#table-additional_charges).`inspection_damage_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `inspection_damages_estimated_repair_cost_check`: `CHECK (estimated_repair_cost >= 0::numeric)`

#### Indexes (2)
- `idx_damages_inspection`: `CREATE INDEX idx_damages_inspection ON public.inspection_damages USING btree (inspection_id)`
- `inspection_damages_pkey` [PK]: `CREATE UNIQUE INDEX inspection_damages_pkey ON public.inspection_damages USING btree (id)`

---

## Domain: Vehicle Returns, Damage Inspection & Preparation

> **Application Functionality:** Returns Processing & Vehicle Preparation · [Domain ERD](ERD_BY_MODULE/08_RETURNS_AND_PREPARATION.md)

<a id="table-vehicle_returns"></a>
### `vehicle_returns`

- **Purpose:** Comprehensive physical return settlement record reconciling return inspection, damages, additional fees, and deposit outcome.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `296 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`rental_locations`](#table-rental_locations), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`return_damages`](#table-return_damages), [`return_events`](#table-return_events), [`return_evidence`](#table-return_evidence), [`return_inspections`](#table-return_inspections), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicles`](#table-vehicles)

#### Columns (46)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('RET-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('vehicle_return_reference_seq'::regclass))::text, 6, '0'::text))` |
| `rental_id` | `uuid` | NO | — |
| `reservation_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `customer_id` | `uuid` | NO | — |
| `scenario` | `character varying(16)` | NO | — |
| `collection_id` | `uuid` | YES | — |
| `collection_mission_id` | `uuid` | YES | — |
| `scheduled_return_at` | `timestamp with time zone` | NO | — |
| `actual_return_at` | `timestamp with time zone` | YES | — |
| `return_location_id` | `uuid` | YES | — |
| `return_address` | `jsonb` | YES | — |
| `responsible_employee_id` | `uuid` | YES | — |
| `status` | `character varying(28)` | NO | `'pending'::character varying` |
| `inspection_id` | `uuid` | YES | — |
| `condition_comparison` | `jsonb` | NO | `'{}'::jsonb` |
| `new_damage_found` | `boolean` | NO | `false` |
| `missing_accessories` | `boolean` | NO | `false` |
| `missing_keys` | `boolean` | NO | `false` |
| `fuel_discrepancy` | `boolean` | NO | `false` |
| `mileage_discrepancy` | `boolean` | NO | `false` |
| `is_late` | `boolean` | NO | `false` |
| `overdue_minutes` | `integer` | YES | — |
| `financial_review_flag` | `boolean` | NO | `false` |
| `delay_reference` | `character varying(32)` | YES | — |
| `management_review` | `boolean` | NO | `false` |
| `dispute` | `boolean` | NO | `false` |
| `dispute_reason` | `text` | YES | — |
| `incident_id` | `uuid` | YES | — |
| `customer_tenant_present` | `boolean` | NO | `false` |
| `customer_acknowledged` | `boolean` | NO | `false` |
| `customer_ack_at` | `timestamp with time zone` | YES | — |
| `decision_notes` | `text` | YES | — |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `validated_by` | `uuid` | YES | — |
| `validated_at` | `timestamp with time zone` | YES | — |
| `closed_by` | `uuid` | YES | — |
| `closed_at` | `timestamp with time zone` | YES | — |
| `request_fingerprint` | `character varying(160)` | YES | — |
| `awaiting_preparation` | `boolean` | NO | `true` |
| `preparation_released_at` | `timestamp with time zone` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (14)
- `validated_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_validated_by_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_returns_vehicle_id_fkey`)
- `customer_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_returns_customer_id_fkey`)
- `collection_id` → [`collection_requests`](#table-collection_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_collection_id_fkey`)
- `collection_mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_collection_mission_id_fkey`)
- `return_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_return_location_id_fkey`)
- `responsible_employee_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_responsible_employee_id_fkey`)
- `inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_inspection_id_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_incident_id_fkey`)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_decided_by_fkey`)
- `closed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_closed_by_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_returns_created_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_returns_rental_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_returns_reservation_id_fkey`)

#### Inbound Referencing Foreign Keys (5)
- [`return_damages`](#table-return_damages).`return_id` → `id` (`ON DELETE CASCADE`)
- [`return_events`](#table-return_events).`return_id` → `id` (`ON DELETE RESTRICT`)
- [`return_evidence`](#table-return_evidence).`return_id` → `id` (`ON DELETE CASCADE`)
- [`return_inspections`](#table-return_inspections).`return_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_preparations`](#table-vehicle_preparations).`return_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (7)
- **CHECK** `chk_agency_return_location`: `CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL)`
- **CHECK** `chk_return_location_shape`: `CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL)`
- **CHECK** `chk_return_scenario_collection`: `CHECK (scenario::text = 'AGENCY'::text AND collection_id IS NULL OR scenario::text = 'COLLECTION'::text AND collection_id IS NOT NULL)`
- **CHECK** `vehicle_returns_overdue_minutes_check`: `CHECK (overdue_minutes IS NULL OR overdue_minutes >= 0)`
- **CHECK** `vehicle_returns_scenario_check`: `CHECK (scenario::text = ANY (ARRAY['AGENCY'::character varying, 'COLLECTION'::character varying]::text[]))`
- **CHECK** `vehicle_returns_status_check`: `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'vehicle_received'::character varying, 'inspection_in_progress'::character varying, 'inspection_completed'::character varying, 'additional_info_required'::character varying, 'management_review'::character varying, 'disputed'::character varying, 'rejected_correction'::character varying, 'validated'::character varying, 'pending_settlement'::character varying, 'closed'::character varying]::text[]))`
- **UNIQUE** `vehicle_returns_reference_key`: `UNIQUE (reference)`

#### Indexes (19)
- `idx_fk_vehicle_returns_closed_by`: `CREATE INDEX idx_fk_vehicle_returns_closed_by ON public.vehicle_returns USING btree (closed_by)`
- `idx_fk_vehicle_returns_collection_mission_id`: `CREATE INDEX idx_fk_vehicle_returns_collection_mission_id ON public.vehicle_returns USING btree (collection_mission_id)`
- `idx_fk_vehicle_returns_decided_by`: `CREATE INDEX idx_fk_vehicle_returns_decided_by ON public.vehicle_returns USING btree (decided_by)`
- `idx_fk_vehicle_returns_inspection_id`: `CREATE INDEX idx_fk_vehicle_returns_inspection_id ON public.vehicle_returns USING btree (inspection_id)`
- `idx_fk_vehicle_returns_reservation_id`: `CREATE INDEX idx_fk_vehicle_returns_reservation_id ON public.vehicle_returns USING btree (reservation_id)`
- `idx_fk_vehicle_returns_responsible_employee_id`: `CREATE INDEX idx_fk_vehicle_returns_responsible_employee_id ON public.vehicle_returns USING btree (responsible_employee_id)`
- `idx_fk_vehicle_returns_return_location_id`: `CREATE INDEX idx_fk_vehicle_returns_return_location_id ON public.vehicle_returns USING btree (return_location_id)`
- `idx_fk_vehicle_returns_validated_by`: `CREATE INDEX idx_fk_vehicle_returns_validated_by ON public.vehicle_returns USING btree (validated_by)`
- `idx_returns_collection`: `CREATE INDEX idx_returns_collection ON public.vehicle_returns USING btree (collection_id) WHERE (collection_id IS NOT NULL)`
- `idx_returns_customer`: `CREATE INDEX idx_returns_customer ON public.vehicle_returns USING btree (customer_id, created_at DESC)`
- `idx_returns_incident`: `CREATE INDEX idx_returns_incident ON public.vehicle_returns USING btree (incident_id) WHERE (incident_id IS NOT NULL)`
- `idx_returns_rental`: `CREATE INDEX idx_returns_rental ON public.vehicle_returns USING btree (rental_id, created_at DESC)`
- `idx_returns_status`: `CREATE INDEX idx_returns_status ON public.vehicle_returns USING btree (status, created_at DESC)`
- `idx_returns_vehicle`: `CREATE INDEX idx_returns_vehicle ON public.vehicle_returns USING btree (vehicle_id, created_at DESC)`
- `uq_return_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_return_fingerprint ON public.vehicle_returns USING btree (created_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL)`
- `uq_return_once_per_rental` [UNIQUE]: `CREATE UNIQUE INDEX uq_return_once_per_rental ON public.vehicle_returns USING btree (rental_id)`
- `uq_return_open_per_rental` [UNIQUE]: `CREATE UNIQUE INDEX uq_return_open_per_rental ON public.vehicle_returns USING btree (rental_id) WHERE ((status)::text <> 'closed'::text)`
- `vehicle_returns_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_returns_pkey ON public.vehicle_returns USING btree (id)`
- `vehicle_returns_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX vehicle_returns_reference_key ON public.vehicle_returns USING btree (reference)`

<a id="table-return_inspections"></a>
### `return_inspections`

- **Purpose:** Structured return-intake condition ratings (exterior, interior, wheels, mechanical checks) per returned rental.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `144 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`inspections`](#table-inspections), [`rentals`](#table-rentals), [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_returns`](#table-vehicle_returns)

#### Columns (29)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `return_id` | `uuid` | NO | — |
| `rental_id` | `uuid` | NO | — |
| `inspection_id` | `uuid` | YES | — |
| `mileage_km` | `integer` | YES | — |
| `fuel_level_pct` | `smallint` | YES | — |
| `exterior_condition` | `condition_rating` | YES | — |
| `interior_condition` | `condition_rating` | YES | — |
| `tires_condition` | `condition_rating` | YES | — |
| `glass_condition` | `condition_rating` | YES | — |
| `mechanical_warnings` | `boolean` | NO | `false` |
| `mechanical_notes` | `text` | YES | — |
| `cleanliness` | `condition_rating` | YES | — |
| `accessories_ok` | `boolean` | NO | `true` |
| `accessories_notes` | `text` | YES | — |
| `keys_returned` | `boolean` | NO | `false` |
| `keys_count` | `smallint` | YES | — |
| `photos` | `jsonb` | NO | `'[]'::jsonb` |
| `inspector_notes` | `text` | YES | — |
| `submitted_at` | `timestamp with time zone` | YES | — |
| `submitted_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `ai_damage_analysis` | `jsonb` | YES | — |
| `damage_review_status` | `character varying` | NO | `'pending'::character varying` |
| `damage_reviewed_by` | `uuid` | YES | — |
| `damage_reviewed_at` | `timestamp with time zone` | YES | — |
| `damage_review_notes` | `text` | YES | — |
| `linked_incident_id` | `uuid` | YES | — |

#### Outbound Foreign Keys (4)
- `inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_inspections_inspection_id_fkey`)
- `return_id` → [`vehicle_returns`](#table-vehicle_returns).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `return_inspections_return_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `return_inspections_rental_id_fkey`)
- `submitted_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_inspections_submitted_by_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`vehicle_preparations`](#table-vehicle_preparations).`return_inspection_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `return_inspections_fuel_level_pct_check`: `CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100)`
- **CHECK** `return_inspections_keys_count_check`: `CHECK (keys_count IS NULL OR keys_count >= 0)`
- **CHECK** `return_inspections_mileage_km_check`: `CHECK (mileage_km IS NULL OR mileage_km >= 0)`
- **UNIQUE** `return_inspections_return_id_key`: `UNIQUE (return_id)`

#### Indexes (5)
- `idx_fk_return_inspections_inspection_id`: `CREATE INDEX idx_fk_return_inspections_inspection_id ON public.return_inspections USING btree (inspection_id)`
- `idx_fk_return_inspections_submitted_by`: `CREATE INDEX idx_fk_return_inspections_submitted_by ON public.return_inspections USING btree (submitted_by)`
- `idx_return_inspections_rental`: `CREATE INDEX idx_return_inspections_rental ON public.return_inspections USING btree (rental_id)`
- `return_inspections_pkey` [PK]: `CREATE UNIQUE INDEX return_inspections_pkey ON public.return_inspections USING btree (id)`
- `return_inspections_return_id_key` [UNIQUE]: `CREATE UNIQUE INDEX return_inspections_return_id_key ON public.return_inspections USING btree (return_id)`

<a id="table-return_damages"></a>
### `return_damages`

- **Purpose:** Damage items identified specifically at rental return with severity (minor/moderate/major), repair estimate, and photo evidence.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`4` rows · `112 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incident_damages`](#table-incident_damages), [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns)

#### Columns (14)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `return_id` | `uuid` | NO | — |
| `vehicle_zone` | `character varying(60)` | NO | — |
| `description` | `text` | NO | — |
| `severity` | `character varying(16)` | NO | — |
| `pre_existing` | `boolean` | NO | `false` |
| `reference_inspection_id` | `uuid` | YES | — |
| `incident_id` | `uuid` | YES | — |
| `incident_damage_id` | `uuid` | YES | — |
| `photo_path` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'[]'::jsonb` |
| `reviewed_by` | `uuid` | YES | — |
| `reviewed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (5)
- `return_id` → [`vehicle_returns`](#table-vehicle_returns).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `return_damages_return_id_fkey`)
- `incident_damage_id` → [`incident_damages`](#table-incident_damages).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_damages_incident_damage_id_fkey`)
- `reviewed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_damages_reviewed_by_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_damages_incident_id_fkey`)
- `reference_inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_damages_reference_inspection_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `return_damages_severity_check`: `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[]))`

#### Indexes (6)
- `idx_fk_return_damages_incident_damage_id`: `CREATE INDEX idx_fk_return_damages_incident_damage_id ON public.return_damages USING btree (incident_damage_id)`
- `idx_fk_return_damages_incident_id`: `CREATE INDEX idx_fk_return_damages_incident_id ON public.return_damages USING btree (incident_id)`
- `idx_fk_return_damages_reference_inspection_id`: `CREATE INDEX idx_fk_return_damages_reference_inspection_id ON public.return_damages USING btree (reference_inspection_id)`
- `idx_fk_return_damages_reviewed_by`: `CREATE INDEX idx_fk_return_damages_reviewed_by ON public.return_damages USING btree (reviewed_by)`
- `idx_return_damages_return`: `CREATE INDEX idx_return_damages_return ON public.return_damages USING btree (return_id, created_at)`
- `return_damages_pkey` [PK]: `CREATE UNIQUE INDEX return_damages_pkey ON public.return_damages USING btree (id)`

<a id="table-return_events"></a>
### `return_events`

- **Purpose:** Audit trail of steps taken during the return and deposit settlement workflow.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `return_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_status` | `character varying(28)` | YES | — |
| `to_status` | `character varying(28)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_events_actor_id_fkey`)
- `return_id` → [`vehicle_returns`](#table-vehicle_returns).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `return_events_return_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_return_event_seq`: `UNIQUE (return_id, seq)`

#### Indexes (3)
- `idx_fk_return_events_actor_id`: `CREATE INDEX idx_fk_return_events_actor_id ON public.return_events USING btree (actor_id)`
- `return_events_pkey` [PK]: `CREATE UNIQUE INDEX return_events_pkey ON public.return_events USING btree (id)`
- `uq_return_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_return_event_seq ON public.return_events USING btree (return_id, seq)`

<a id="table-return_evidence"></a>
### `return_evidence`

- **Purpose:** Binary/media metadata linking return damage photos and supporting files to vehicle_returns.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `40 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`inspections`](#table-inspections), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `return_id` | `uuid` | NO | — |
| `inspection_id` | `uuid` | YES | — |
| `kind` | `character varying(16)` | NO | `'photo'::character varying` |
| `storage_path` | `text` | NO | — |
| `caption` | `text` | YES | — |
| `uploaded_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `uploaded_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `return_evidence_uploaded_by_fkey`)
- `inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `return_evidence_inspection_id_fkey`)
- `return_id` → [`vehicle_returns`](#table-vehicle_returns).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `return_evidence_return_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `return_evidence_kind_check`: `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))`

#### Indexes (4)
- `idx_fk_return_evidence_inspection_id`: `CREATE INDEX idx_fk_return_evidence_inspection_id ON public.return_evidence USING btree (inspection_id)`
- `idx_fk_return_evidence_uploaded_by`: `CREATE INDEX idx_fk_return_evidence_uploaded_by ON public.return_evidence USING btree (uploaded_by)`
- `idx_return_evidence_return`: `CREATE INDEX idx_return_evidence_return ON public.return_evidence USING btree (return_id, created_at)`
- `return_evidence_pkey` [PK]: `CREATE UNIQUE INDEX return_evidence_pkey ON public.return_evidence USING btree (id)`

<a id="table-vehicle_preparations"></a>
### `vehicle_preparations`

- **Purpose:** Post-return turnaround and detailing checklist blocking vehicle re-release until completed.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `256 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`preparation_cleaning_tasks`](#table-preparation_cleaning_tasks), [`preparation_events`](#table-preparation_events), [`preparation_evidence`](#table-preparation_evidence), [`rental_locations`](#table-rental_locations), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`return_inspections`](#table-return_inspections), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns), [`vehicle_unavailability`](#table-vehicle_unavailability), [`vehicles`](#table-vehicles)

#### Columns (32)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('PRP-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('vehicle_preparation_reference_seq'::regclass))::text, 6, '0'::text))` |
| `vehicle_id` | `uuid` | NO | — |
| `return_id` | `uuid` | YES | — |
| `rental_id` | `uuid` | YES | — |
| `reservation_id` | `uuid` | YES | — |
| `return_inspection_id` | `uuid` | YES | — |
| `preparation_unavailability_id` | `uuid` | YES | — |
| `status` | `character varying(28)` | NO | `'awaiting_preparation'::character varying` |
| `cleaning_assigned_to` | `uuid` | YES | — |
| `cleaning_started_at` | `timestamp with time zone` | YES | — |
| `cleaning_completed_at` | `timestamp with time zone` | YES | — |
| `cleaning_completed` | `boolean` | NO | `false` |
| `maintenance_required` | `boolean` | NO | `false` |
| `maintenance_completed` | `boolean` | NO | `false` |
| `quality_checked_by` | `uuid` | YES | — |
| `quality_checked_at` | `timestamp with time zone` | YES | — |
| `quality_approved` | `boolean` | NO | `false` |
| `quality_notes` | `text` | YES | — |
| `operational_ready` | `boolean` | NO | `false` |
| `ready_at` | `timestamp with time zone` | YES | — |
| `reintegrated_at` | `timestamp with time zone` | YES | — |
| `reintegrated_by` | `uuid` | YES | — |
| `location_id` | `uuid` | YES | — |
| `final_mileage_km` | `integer` | YES | — |
| `final_fuel_level_pct` | `smallint` | YES | — |
| `block_reason` | `text` | YES | — |
| `request_fingerprint` | `character varying(160)` | YES | — |
| `superseded_by_id` | `uuid` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (12)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_preparations_created_by_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_preparations_vehicle_id_fkey`)
- `return_id` → [`vehicle_returns`](#table-vehicle_returns).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_preparations_return_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_preparations_rental_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `vehicle_preparations_reservation_id_fkey`)
- `return_inspection_id` → [`return_inspections`](#table-return_inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `vehicle_preparations_return_inspection_id_fkey`)
- `preparation_unavailability_id` → [`vehicle_unavailability`](#table-vehicle_unavailability).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `vehicle_preparations_preparation_unavailability_id_fkey`)
- `cleaning_assigned_to` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_preparations_cleaning_assigned_to_fkey`)
- `quality_checked_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_preparations_quality_checked_by_fkey`)
- `reintegrated_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_preparations_reintegrated_by_fkey`)
- `location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `vehicle_preparations_location_id_fkey`)
- `superseded_by_id` → [`vehicle_preparations`](#table-vehicle_preparations).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `vehicle_preparations_superseded_by_id_fkey`)

#### Inbound Referencing Foreign Keys (4)
- [`preparation_cleaning_tasks`](#table-preparation_cleaning_tasks).`preparation_id` → `id` (`ON DELETE CASCADE`)
- [`preparation_events`](#table-preparation_events).`preparation_id` → `id` (`ON DELETE RESTRICT`)
- [`preparation_evidence`](#table-preparation_evidence).`preparation_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_preparations`](#table-vehicle_preparations).`superseded_by_id` → `id` (`ON DELETE SET NULL`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `vehicle_preparations_final_fuel_level_pct_check`: `CHECK (final_fuel_level_pct IS NULL OR final_fuel_level_pct >= 0 AND final_fuel_level_pct <= 100)`
- **CHECK** `vehicle_preparations_final_mileage_km_check`: `CHECK (final_mileage_km IS NULL OR final_mileage_km >= 0)`
- **CHECK** `vehicle_preparations_status_check`: `CHECK (status::text = ANY (ARRAY['awaiting_preparation'::character varying, 'inspection'::character varying, 'cleaning'::character varying, 'maintenance_if_required'::character varying, 'final_quality_check'::character varying, 'ready_for_service'::character varying, 'blocked'::character varying, 'requires_additional_repair'::character varying, 'failed_quality_check'::character varying, 'cancelled'::character varying]::text[]))`
- **UNIQUE** `vehicle_preparations_reference_key`: `UNIQUE (reference)`

#### Indexes (16)
- `idx_fk_vehicle_preparations_location_id`: `CREATE INDEX idx_fk_vehicle_preparations_location_id ON public.vehicle_preparations USING btree (location_id)`
- `idx_fk_vehicle_preparations_preparation_unavailability_id`: `CREATE INDEX idx_fk_vehicle_preparations_preparation_unavailability_id ON public.vehicle_preparations USING btree (preparation_unavailability_id)`
- `idx_fk_vehicle_preparations_quality_checked_by`: `CREATE INDEX idx_fk_vehicle_preparations_quality_checked_by ON public.vehicle_preparations USING btree (quality_checked_by)`
- `idx_fk_vehicle_preparations_reintegrated_by`: `CREATE INDEX idx_fk_vehicle_preparations_reintegrated_by ON public.vehicle_preparations USING btree (reintegrated_by)`
- `idx_fk_vehicle_preparations_reservation_id`: `CREATE INDEX idx_fk_vehicle_preparations_reservation_id ON public.vehicle_preparations USING btree (reservation_id)`
- `idx_fk_vehicle_preparations_return_inspection_id`: `CREATE INDEX idx_fk_vehicle_preparations_return_inspection_id ON public.vehicle_preparations USING btree (return_inspection_id)`
- `idx_fk_vehicle_preparations_superseded_by_id`: `CREATE INDEX idx_fk_vehicle_preparations_superseded_by_id ON public.vehicle_preparations USING btree (superseded_by_id)`
- `idx_prep_cleaning_assignee`: `CREATE INDEX idx_prep_cleaning_assignee ON public.vehicle_preparations USING btree (cleaning_assigned_to) WHERE (cleaning_assigned_to IS NOT NULL)`
- `idx_prep_rental`: `CREATE INDEX idx_prep_rental ON public.vehicle_preparations USING btree (rental_id) WHERE (rental_id IS NOT NULL)`
- `idx_prep_return`: `CREATE INDEX idx_prep_return ON public.vehicle_preparations USING btree (return_id) WHERE (return_id IS NOT NULL)`
- `idx_prep_status`: `CREATE INDEX idx_prep_status ON public.vehicle_preparations USING btree (status, created_at DESC)`
- `idx_prep_vehicle`: `CREATE INDEX idx_prep_vehicle ON public.vehicle_preparations USING btree (vehicle_id, created_at DESC)`
- `uq_prep_active_per_vehicle` [UNIQUE]: `CREATE UNIQUE INDEX uq_prep_active_per_vehicle ON public.vehicle_preparations USING btree (vehicle_id) WHERE ((status)::text <> ALL ((ARRAY['ready_for_service'::character varying, 'cancelled'::character varying])::text[]))`
- `uq_prep_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_prep_fingerprint ON public.vehicle_preparations USING btree (created_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL)`
- `vehicle_preparations_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_preparations_pkey ON public.vehicle_preparations USING btree (id)`
- `vehicle_preparations_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX vehicle_preparations_reference_key ON public.vehicle_preparations USING btree (reference)`

<a id="table-preparation_cleaning_tasks"></a>
### `preparation_cleaning_tasks`

- **Purpose:** Granular exterior/interior detailing tasks tracked within a vehicle_preparation workflow.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `preparation_id` | `uuid` | NO | — |
| `task_key` | `character varying(40)` | NO | — |
| `completed` | `boolean` | NO | `false` |
| `required` | `boolean` | NO | `true` |
| `notes` | `text` | YES | — |
| `photos` | `jsonb` | NO | `'[]'::jsonb` |
| `completed_by` | `uuid` | YES | — |
| `completed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `completed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `preparation_cleaning_tasks_completed_by_fkey`)
- `preparation_id` → [`vehicle_preparations`](#table-vehicle_preparations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `preparation_cleaning_tasks_preparation_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `preparation_cleaning_tasks_task_key_check`: `CHECK (task_key::text = ANY (ARRAY['return_cleaning'::character varying, 'exterior_wash'::character varying, 'interior_cleaning'::character varying, 'seat_upholstery'::character varying, 'dashboard_surfaces'::character varying, 'windows_mirrors'::character varying, 'wheel_cleaning'::character varying, 'odor_verification'::character varying, 'personal_belongings_check'::character varying, 'luxury_presentation'::character varying]::text[]))`
- **UNIQUE** `uq_cleaning_task`: `UNIQUE (preparation_id, task_key)`

#### Indexes (4)
- `idx_cleaning_tasks_prep`: `CREATE INDEX idx_cleaning_tasks_prep ON public.preparation_cleaning_tasks USING btree (preparation_id)`
- `idx_fk_preparation_cleaning_tasks_completed_by`: `CREATE INDEX idx_fk_preparation_cleaning_tasks_completed_by ON public.preparation_cleaning_tasks USING btree (completed_by)`
- `preparation_cleaning_tasks_pkey` [PK]: `CREATE UNIQUE INDEX preparation_cleaning_tasks_pkey ON public.preparation_cleaning_tasks USING btree (id)`
- `uq_cleaning_task` [UNIQUE]: `CREATE UNIQUE INDEX uq_cleaning_task ON public.preparation_cleaning_tasks USING btree (preparation_id, task_key)`

<a id="table-preparation_events"></a>
### `preparation_events`

- **Purpose:** Lifecycle transitions on vehicle preparation jobs prior to vehicle release.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`12` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `preparation_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_status` | `character varying(28)` | YES | — |
| `to_status` | `character varying(28)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `preparation_id` → [`vehicle_preparations`](#table-vehicle_preparations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `preparation_events_preparation_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `preparation_events_actor_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_prep_event_seq`: `UNIQUE (preparation_id, seq)`

#### Indexes (3)
- `idx_fk_preparation_events_actor_id`: `CREATE INDEX idx_fk_preparation_events_actor_id ON public.preparation_events USING btree (actor_id)`
- `preparation_events_pkey` [PK]: `CREATE UNIQUE INDEX preparation_events_pkey ON public.preparation_events USING btree (id)`
- `uq_prep_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_prep_event_seq ON public.preparation_events USING btree (preparation_id, seq)`

<a id="table-preparation_evidence"></a>
### `preparation_evidence`

- **Purpose:** Photographic confirmation attached to completed preparation tasks.
- **Application Functionality:** Returns Processing & Vehicle Preparation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`users`](#table-users), [`vehicle_preparations`](#table-vehicle_preparations)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `preparation_id` | `uuid` | NO | — |
| `stage` | `character varying(24)` | NO | `'cleaning'::character varying` |
| `kind` | `character varying(16)` | NO | `'photo'::character varying` |
| `storage_path` | `text` | NO | — |
| `caption` | `text` | YES | — |
| `uploaded_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `uploaded_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `preparation_evidence_uploaded_by_fkey`)
- `preparation_id` → [`vehicle_preparations`](#table-vehicle_preparations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `preparation_evidence_preparation_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `preparation_evidence_kind_check`: `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))`
- **CHECK** `preparation_evidence_stage_check`: `CHECK (stage::text = ANY (ARRAY['inspection'::character varying, 'cleaning'::character varying, 'maintenance'::character varying, 'quality'::character varying]::text[]))`

#### Indexes (3)
- `idx_fk_preparation_evidence_uploaded_by`: `CREATE INDEX idx_fk_preparation_evidence_uploaded_by ON public.preparation_evidence USING btree (uploaded_by)`
- `idx_prep_evidence_prep`: `CREATE INDEX idx_prep_evidence_prep ON public.preparation_evidence USING btree (preparation_id, created_at)`
- `preparation_evidence_pkey` [PK]: `CREATE UNIQUE INDEX preparation_evidence_pkey ON public.preparation_evidence USING btree (id)`

---

## Domain: Operational Incidents & Vehicle Actions

> **Application Functionality:** Incident Tracking & Risk Mitigation · [Domain ERD](ERD_BY_MODULE/09_INCIDENTS.md)

<a id="table-incidents"></a>
### `incidents`

- **Purpose:** Operational fleet incident dossiers (accidents, roadside breakdowns, administrative holds) with unique incident reference.
- **Application Functionality:** Incident Tracking & Risk Mitigation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`8` rows · `192 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incident_damages`](#table-incident_damages), [`incident_events`](#table-incident_events), [`incident_evidence`](#table-incident_evidence), [`incident_vehicle_actions`](#table-incident_vehicle_actions), [`mission_reassignments`](#table-mission_reassignments), [`rental_locations`](#table-rental_locations), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`return_damages`](#table-return_damages), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns), [`vehicles`](#table-vehicles)

#### Columns (30)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('INC-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('incident_reference_seq'::regclass))::text, 6, '0'::text))` |
| `vehicle_id` | `uuid` | NO | — |
| `incident_type` | `character varying(32)` | NO | — |
| `severity` | `character varying(16)` | NO | `'moderate'::character varying` |
| `status` | `character varying(20)` | NO | `'reported'::character varying` |
| `rental_id` | `uuid` | YES | — |
| `reservation_id` | `uuid` | YES | — |
| `mission_id` | `uuid` | YES | — |
| `location_kind` | `character varying(16)` | NO | `'LOCATION'::character varying` |
| `location_id` | `uuid` | YES | — |
| `incident_address` | `jsonb` | YES | — |
| `description` | `text` | NO | — |
| `occurred_at` | `timestamp with time zone` | NO | — |
| `reported_by` | `uuid` | NO | — |
| `reporter_role` | `character varying(16)` | NO | — |
| `request_fingerprint` | `character varying(120)` | YES | — |
| `decision_notes` | `text` | YES | — |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `reject_reason` | `text` | YES | — |
| `resolution_notes` | `text` | YES | — |
| `resolved_by` | `uuid` | YES | — |
| `resolved_at` | `timestamp with time zone` | YES | — |
| `closed_by` | `uuid` | YES | — |
| `closed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `ai_analysis` | `jsonb` | YES | — |
| `insurance_claim` | `jsonb` | YES | — |

#### Outbound Foreign Keys (9)
- `closed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_closed_by_fkey`)
- `reported_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_reported_by_fkey`)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_decided_by_fkey`)
- `location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_location_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_rental_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `incidents_vehicle_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_reservation_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_mission_id_fkey`)
- `resolved_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incidents_resolved_by_fkey`)

#### Inbound Referencing Foreign Keys (7)
- [`incident_damages`](#table-incident_damages).`incident_id` → `id` (`ON DELETE CASCADE`)
- [`incident_events`](#table-incident_events).`incident_id` → `id` (`ON DELETE RESTRICT`)
- [`incident_evidence`](#table-incident_evidence).`incident_id` → `id` (`ON DELETE CASCADE`)
- [`incident_vehicle_actions`](#table-incident_vehicle_actions).`incident_id` → `id` (`ON DELETE RESTRICT`)
- [`mission_reassignments`](#table-mission_reassignments).`incident_id` → `id` (`ON DELETE NO ACTION`)
- [`return_damages`](#table-return_damages).`incident_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`incident_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (7)
- **CHECK** `chk_incident_ref_shape`: `CHECK (location_kind::text = 'LOCATION'::text AND location_id IS NOT NULL AND incident_address IS NULL OR location_kind::text = 'ADDRESS'::text AND location_id IS NULL AND incident_address IS NOT NULL OR location_kind::text = 'UNKNOWN'::text AND location_id IS NULL AND incident_address IS NULL)`
- **CHECK** `incidents_incident_type_check`: `CHECK (incident_type::text = ANY (ARRAY['vehicle_damage'::character varying, 'traffic_accident'::character varying, 'mechanical_breakdown'::character varying, 'theft_or_loss'::character varying, 'missing_equipment'::character varying, 'customer_reported_problem'::character varying, 'driver_reported_problem'::character varying, 'other'::character varying]::text[]))`
- **CHECK** `incidents_location_kind_check`: `CHECK (location_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying, 'UNKNOWN'::character varying]::text[]))`
- **CHECK** `incidents_reporter_role_check`: `CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[]))`
- **CHECK** `incidents_severity_check`: `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[]))`
- **CHECK** `incidents_status_check`: `CHECK (status::text = ANY (ARRAY['reported'::character varying, 'under_review'::character varying, 'action_required'::character varying, 'resolved'::character varying, 'closed'::character varying, 'rejected'::character varying]::text[]))`
- **UNIQUE** `incidents_reference_key`: `UNIQUE (reference)`

#### Indexes (12)
- `idx_fk_incidents_closed_by`: `CREATE INDEX idx_fk_incidents_closed_by ON public.incidents USING btree (closed_by)`
- `idx_fk_incidents_decided_by`: `CREATE INDEX idx_fk_incidents_decided_by ON public.incidents USING btree (decided_by)`
- `idx_fk_incidents_location_id`: `CREATE INDEX idx_fk_incidents_location_id ON public.incidents USING btree (location_id)`
- `idx_fk_incidents_reservation_id`: `CREATE INDEX idx_fk_incidents_reservation_id ON public.incidents USING btree (reservation_id)`
- `idx_fk_incidents_resolved_by`: `CREATE INDEX idx_fk_incidents_resolved_by ON public.incidents USING btree (resolved_by)`
- `idx_incidents_mission`: `CREATE INDEX idx_incidents_mission ON public.incidents USING btree (mission_id) WHERE (mission_id IS NOT NULL)`
- `idx_incidents_rental`: `CREATE INDEX idx_incidents_rental ON public.incidents USING btree (rental_id) WHERE (rental_id IS NOT NULL)`
- `idx_incidents_status`: `CREATE INDEX idx_incidents_status ON public.incidents USING btree (status, severity, created_at DESC)`
- `idx_incidents_vehicle`: `CREATE INDEX idx_incidents_vehicle ON public.incidents USING btree (vehicle_id, created_at DESC)`
- `incidents_pkey` [PK]: `CREATE UNIQUE INDEX incidents_pkey ON public.incidents USING btree (id)`
- `incidents_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX incidents_reference_key ON public.incidents USING btree (reference)`
- `uq_incident_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_incident_fingerprint ON public.incidents USING btree (reported_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL)`

<a id="table-incident_damages"></a>
### `incident_damages`

- **Purpose:** Damage assessments associated with logged fleet incidents.
- **Application Functionality:** Incident Tracking & Risk Mitigation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`10` rows · `80 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`return_damages`](#table-return_damages), [`users`](#table-users)

#### Columns (12)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `incident_id` | `uuid` | NO | — |
| `vehicle_zone` | `character varying(60)` | NO | — |
| `description` | `text` | NO | — |
| `severity` | `character varying(16)` | NO | — |
| `pre_existing` | `boolean` | NO | `false` |
| `reference_inspection_id` | `uuid` | YES | — |
| `repair_recommendation` | `text` | YES | — |
| `resolution_notes` | `text` | YES | — |
| `reviewed_by` | `uuid` | YES | — |
| `reviewed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `reviewed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_damages_reviewed_by_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `incident_damages_incident_id_fkey`)
- `reference_inspection_id` → [`inspections`](#table-inspections).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_damages_reference_inspection_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`return_damages`](#table-return_damages).`incident_damage_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `incident_damages_severity_check`: `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[]))`

#### Indexes (4)
- `idx_fk_incident_damages_reference_inspection_id`: `CREATE INDEX idx_fk_incident_damages_reference_inspection_id ON public.incident_damages USING btree (reference_inspection_id)`
- `idx_fk_incident_damages_reviewed_by`: `CREATE INDEX idx_fk_incident_damages_reviewed_by ON public.incident_damages USING btree (reviewed_by)`
- `idx_incident_damages_incident`: `CREATE INDEX idx_incident_damages_incident ON public.incident_damages USING btree (incident_id, created_at)`
- `incident_damages_pkey` [PK]: `CREATE UNIQUE INDEX incident_damages_pkey ON public.incident_damages USING btree (id)`

<a id="table-incident_events"></a>
### `incident_events`

- **Purpose:** Chronological timeline of actions and status changes within an incident dossier.
- **Application Functionality:** Incident Tracking & Risk Mitigation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incidents`](#table-incidents), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `incident_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(40)` | NO | — |
| `from_status` | `character varying(20)` | YES | — |
| `to_status` | `character varying(20)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_events_actor_id_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `incident_events_incident_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_incident_event_seq`: `UNIQUE (incident_id, seq)`

#### Indexes (3)
- `idx_fk_incident_events_actor_id`: `CREATE INDEX idx_fk_incident_events_actor_id ON public.incident_events USING btree (actor_id)`
- `incident_events_pkey` [PK]: `CREATE UNIQUE INDEX incident_events_pkey ON public.incident_events USING btree (id)`
- `uq_incident_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_incident_event_seq ON public.incident_events USING btree (incident_id, seq)`

<a id="table-incident_evidence"></a>
### `incident_evidence`

- **Purpose:** Supporting media and police/insurance artifacts linked to an incident.
- **Application Functionality:** Incident Tracking & Risk Mitigation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incidents`](#table-incidents), [`users`](#table-users)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `incident_id` | `uuid` | NO | — |
| `kind` | `character varying(16)` | NO | `'photo'::character varying` |
| `storage_path` | `text` | NO | — |
| `caption` | `text` | YES | — |
| `uploaded_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `incident_evidence_incident_id_fkey`)
- `uploaded_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_evidence_uploaded_by_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `incident_evidence_kind_check`: `CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[]))`

#### Indexes (3)
- `idx_fk_incident_evidence_uploaded_by`: `CREATE INDEX idx_fk_incident_evidence_uploaded_by ON public.incident_evidence USING btree (uploaded_by)`
- `idx_incident_evidence_incident`: `CREATE INDEX idx_incident_evidence_incident ON public.incident_evidence USING btree (incident_id, created_at)`
- `incident_evidence_pkey` [PK]: `CREATE UNIQUE INDEX incident_evidence_pkey ON public.incident_evidence USING btree (id)`

<a id="table-incident_vehicle_actions"></a>
### `incident_vehicle_actions`

- **Purpose:** Remediation actions executed on affected vehicles (immobilization, workshop transfer, maintenance start).
- **Application Functionality:** Incident Tracking & Risk Mitigation
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`4` rows · `96 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incidents`](#table-incidents), [`users`](#table-users), [`vehicle_unavailability`](#table-vehicle_unavailability), [`vehicles`](#table-vehicles)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `incident_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `action` | `character varying(32)` | NO | — |
| `unavailability_id` | `uuid` | YES | — |
| `reason` | `text` | NO | — |
| `actor_id` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (4)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_vehicle_actions_actor_id_fkey`)
- `unavailability_id` → [`vehicle_unavailability`](#table-vehicle_unavailability).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `incident_vehicle_actions_unavailability_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `incident_vehicle_actions_vehicle_id_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `incident_vehicle_actions_incident_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `incident_vehicle_actions_action_check`: `CHECK (action::text = ANY (ARRAY['flag_inspection'::character varying, 'maintenance_required'::character varying, 'block_handover'::character varying, 'return_to_service'::character varying]::text[]))`

#### Indexes (5)
- `idx_fk_incident_vehicle_actions_actor_id`: `CREATE INDEX idx_fk_incident_vehicle_actions_actor_id ON public.incident_vehicle_actions USING btree (actor_id)`
- `idx_fk_incident_vehicle_actions_unavailability_id`: `CREATE INDEX idx_fk_incident_vehicle_actions_unavailability_id ON public.incident_vehicle_actions USING btree (unavailability_id)`
- `idx_fk_incident_vehicle_actions_vehicle_id`: `CREATE INDEX idx_fk_incident_vehicle_actions_vehicle_id ON public.incident_vehicle_actions USING btree (vehicle_id)`
- `idx_incident_vehicle_actions_incident`: `CREATE INDEX idx_incident_vehicle_actions_incident ON public.incident_vehicle_actions USING btree (incident_id, created_at)`
- `incident_vehicle_actions_pkey` [PK]: `CREATE UNIQUE INDEX incident_vehicle_actions_pkey ON public.incident_vehicle_actions USING btree (id)`

---

## Domain: Rental Locations, Service Zones, Dispatch & Delays

> **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays · [Domain ERD](ERD_BY_MODULE/10_LOCATIONS_AND_LOGISTICS.md)

<a id="table-rental_locations"></a>
### `rental_locations`

- **Purpose:** Physical showrooms, hubs, airports, and concierge service points with addresses, opening hours, and enabled flags.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`10` rows · `104 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`agency_staff_assignments`](#table-agency_staff_assignments), [`collection_requests`](#table-collection_requests), [`incidents`](#table-incidents), [`location_hours`](#table-location_hours), [`mission_reassignments`](#table-mission_reassignments), [`relocation_requests`](#table-relocation_requests), [`reservation_checkin_credentials`](#table-reservation_checkin_credentials), [`reservation_preferences`](#table-reservation_preferences), [`reservation_service_points`](#table-reservation_service_points), [`transport_missions`](#table-transport_missions), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_preparations`](#table-vehicle_preparations), [`vehicle_rental_locations`](#table-vehicle_rental_locations), [`vehicle_returns`](#table-vehicle_returns), [`vehicles`](#table-vehicles)

#### Columns (23)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `code` | `character varying(50)` | NO | — |
| `name` | `character varying(120)` | NO | — |
| `category` | `character varying(18)` | NO | — |
| `city` | `character varying(100)` | NO | — |
| `country` | `character varying(100)` | NO | — |
| `address` | `character varying(250)` | NO | — |
| `pickup_fee` | `numeric(10,2)` | NO | `0` |
| `dropoff_fee` | `numeric(10,2)` | NO | `0` |
| `one_way_fee` | `numeric(10,2)` | NO | `0` |
| `can_pickup` | `boolean` | NO | `true` |
| `can_dropoff` | `boolean` | NO | `true` |
| `enabled` | `boolean` | NO | `true` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `timezone` | `character varying(64)` | NO | `'Europe/Paris'::character varying` |
| `opens_at` | `time without time zone` | NO | `'09:00:00'::time without time zone` |
| `closes_at` | `time without time zone` | NO | `'18:00:00'::time without time zone` |
| `turnaround_minutes` | `integer` | NO | `0` |
| `country_code` | `character(2)` | YES | — |
| `kind` | `character varying(24)` | YES | `'APPROVED_POINT'::character varying` |
| `latitude` | `numeric(9,6)` | YES | — |
| `longitude` | `numeric(9,6)` | YES | — |
| `instructions` | `text` | YES | — |

#### Inbound Referencing Foreign Keys (21)
- [`agency_staff_assignments`](#table-agency_staff_assignments).`agency_id` → `id` (`ON DELETE RESTRICT`)
- [`collection_requests`](#table-collection_requests).`pickup_location_id` → `id` (`ON DELETE NO ACTION`)
- [`collection_requests`](#table-collection_requests).`destination_location_id` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`location_id` → `id` (`ON DELETE NO ACTION`)
- [`location_hours`](#table-location_hours).`location_id` → `id` (`ON DELETE CASCADE`)
- [`mission_reassignments`](#table-mission_reassignments).`last_known_location_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`destination_location_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`origin_location_id` → `id` (`ON DELETE NO ACTION`)
- [`reservation_checkin_credentials`](#table-reservation_checkin_credentials).`agency_id` → `id` (`ON DELETE RESTRICT`)
- [`reservation_preferences`](#table-reservation_preferences).`dropoff_location_id` → `id` (`ON DELETE SET NULL`)
- [`reservation_preferences`](#table-reservation_preferences).`pickup_location_id` → `id` (`ON DELETE SET NULL`)
- [`reservation_service_points`](#table-reservation_service_points).`location_id` → `id` (`ON DELETE NO ACTION`)
- [`transport_missions`](#table-transport_missions).`origin_location_id` → `id` (`ON DELETE NO ACTION`)
- [`transport_missions`](#table-transport_missions).`destination_location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_location_events`](#table-vehicle_location_events).`to_location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_location_events`](#table-vehicle_location_events).`from_location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_preparations`](#table-vehicle_preparations).`location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_rental_locations`](#table-vehicle_rental_locations).`location_id` → `id` (`ON DELETE CASCADE`)
- [`vehicle_returns`](#table-vehicle_returns).`return_location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicles`](#table-vehicles).`home_location_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicles`](#table-vehicles).`current_location_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (9)
- **CHECK** `chk_location_hours`: `CHECK (closes_at > opens_at)`
- **CHECK** `chk_location_turnaround`: `CHECK (turnaround_minutes >= 0)`
- **CHECK** `chk_rental_locations_country_code`: `CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text)`
- **CHECK** `chk_rental_locations_kind`: `CHECK (kind::text = ANY (ARRAY['AGENCY'::character varying, 'SHOWROOM'::character varying, 'APPROVED_POINT'::character varying, 'AIRPORT'::character varying, 'HOTEL'::character varying, 'PARKING'::character varying, 'CUSTOMER_ADDRESS'::character varying]::text[]))`
- **CHECK** `rental_locations_category_check`: `CHECK (category::text = ANY (ARRAY['showroom'::character varying, 'airport'::character varying, 'hotel'::character varying, 'city_center'::character varying, 'custom'::character varying]::text[]))`
- **CHECK** `rental_locations_dropoff_fee_check`: `CHECK (dropoff_fee >= 0::numeric)`
- **CHECK** `rental_locations_one_way_fee_check`: `CHECK (one_way_fee >= 0::numeric)`
- **CHECK** `rental_locations_pickup_fee_check`: `CHECK (pickup_fee >= 0::numeric)`
- **UNIQUE** `rental_locations_code_key`: `UNIQUE (code)`

#### Indexes (3)
- `idx_rental_locations_public`: `CREATE INDEX idx_rental_locations_public ON public.rental_locations USING btree (enabled, city, category)`
- `rental_locations_code_key` [UNIQUE]: `CREATE UNIQUE INDEX rental_locations_code_key ON public.rental_locations USING btree (code)`
- `rental_locations_pkey` [PK]: `CREATE UNIQUE INDEX rental_locations_pkey ON public.rental_locations USING btree (id)`

<a id="table-location_hours"></a>
### `location_hours`

- **Purpose:** Day-of-week operating hours per rental location used for pickup/drop-off scheduling and no-show deadline calculations.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `24 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations)

#### Columns (8)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `location_id` | `uuid` | NO | — |
| `date` | `date` | NO | — |
| `is_closed` | `boolean` | NO | `true` |
| `opens_at` | `time without time zone` | YES | — |
| `closes_at` | `time without time zone` | YES | — |
| `note` | `character varying(250)` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `location_hours_location_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `chk_location_hours_open`: `CHECK (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL)`
- **UNIQUE** `uq_location_hours`: `UNIQUE (location_id, date)`

#### Indexes (3)
- `idx_location_hours_date`: `CREATE INDEX idx_location_hours_date ON public.location_hours USING btree (date)`
- `location_hours_pkey` [PK]: `CREATE UNIQUE INDEX location_hours_pkey ON public.location_hours USING btree (id)`
- `uq_location_hours` [UNIQUE]: `CREATE UNIQUE INDEX uq_location_hours ON public.location_hours USING btree (location_id, date)`

<a id="table-vehicle_rental_locations"></a>
### `vehicle_rental_locations`

- **Purpose:** Vehicle-to-agency assignment join table linking fleet units to their permitted service locations.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `16 KB` total relation size
- **Primary Key:** `PRIMARY KEY (vehicle_id, location_id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`vehicles`](#table-vehicles)

#### Columns (3)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `vehicle_id` | `uuid` | NO | — |
| `location_id` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_rental_locations_vehicle_id_fkey`)
- `location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `vehicle_rental_locations_location_id_fkey`)

#### Indexes (2)
- `idx_vehicle_rental_locations_location`: `CREATE INDEX idx_vehicle_rental_locations_location ON public.vehicle_rental_locations USING btree (location_id)`
- `vehicle_rental_locations_pkey` [PK]: `CREATE UNIQUE INDEX vehicle_rental_locations_pkey ON public.vehicle_rental_locations USING btree (vehicle_id, location_id)`

<a id="table-agency_staff_assignments"></a>
### `agency_staff_assignments`

- **Purpose:** Maps internal staff users to specific rental agencies they oversee.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `24 KB` total relation size
- **Primary Key:** `PRIMARY KEY (user_id, agency_id)`
- **Related Tables:** [`rental_locations`](#table-rental_locations), [`users`](#table-users)

#### Columns (4)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `user_id` | `uuid` | NO | — |
| `agency_id` | `uuid` | NO | — |
| `assigned_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (3)
- `assigned_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `agency_staff_assignments_assigned_by_fkey`)
- `agency_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `agency_staff_assignments_agency_id_fkey`)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `agency_staff_assignments_user_id_fkey`)

#### Indexes (3)
- `agency_staff_assignments_pkey` [PK]: `CREATE UNIQUE INDEX agency_staff_assignments_pkey ON public.agency_staff_assignments USING btree (user_id, agency_id)`
- `idx_fk_agency_staff_assignments_agency_id`: `CREATE INDEX idx_fk_agency_staff_assignments_agency_id ON public.agency_staff_assignments USING btree (agency_id)`
- `idx_fk_agency_staff_assignments_assigned_by`: `CREATE INDEX idx_fk_agency_staff_assignments_assigned_by ON public.agency_staff_assignments USING btree (assigned_by)`

<a id="table-driver_shifts"></a>
### `driver_shifts`

- **Purpose:** Scheduled availability shifts for agency delivery drivers.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `56 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`driver_profiles`](#table-driver_profiles), [`users`](#table-users)

#### Columns (10)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `driver_id` | `uuid` | NO | — |
| `kind` | `character varying(12)` | NO | `'shift'::character varying` |
| `starts_at` | `timestamp with time zone` | NO | — |
| `ends_at` | `timestamp with time zone` | NO | — |
| `country_code` | `character(2)` | YES | — |
| `capacity` | `integer` | NO | `1` |
| `notes` | `character varying(250)` | YES | — |
| `created_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `driver_id` → [`driver_profiles`](#table-driver_profiles).`user_id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `driver_shifts_driver_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `driver_shifts_created_by_fkey`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_driver_shifts_window`: `CHECK (ends_at > starts_at)`
- **CHECK** `driver_shifts_capacity_check`: `CHECK (capacity >= 0)`
- **CHECK** `driver_shifts_country_code_check`: `CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text)`
- **CHECK** `driver_shifts_kind_check`: `CHECK (kind::text = ANY (ARRAY['shift'::character varying, 'absence'::character varying]::text[]))`
- **EXCLUDE** `ex_driver_shifts_no_overlap`: `EXCLUDE USING gist (driver_id WITH =, tstzrange(starts_at, ends_at) WITH &&)`

#### Indexes (4)
- `driver_shifts_pkey` [PK]: `CREATE UNIQUE INDEX driver_shifts_pkey ON public.driver_shifts USING btree (id)`
- `ex_driver_shifts_no_overlap`: `CREATE INDEX ex_driver_shifts_no_overlap ON public.driver_shifts USING gist (driver_id, tstzrange(starts_at, ends_at))`
- `idx_driver_shifts_driver_window`: `CREATE INDEX idx_driver_shifts_driver_window ON public.driver_shifts USING btree (driver_id, starts_at, ends_at)`
- `idx_fk_driver_shifts_created_by`: `CREATE INDEX idx_fk_driver_shifts_created_by ON public.driver_shifts USING btree (created_by)`

<a id="table-service_zones"></a>
### `service_zones`

- **Purpose:** Supported geographic delivery/service coverage boundaries queried during delivery quote and movement checks.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`1` rows · `48 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`delivery_pricing_rules`](#table-delivery_pricing_rules), [`delivery_quotes`](#table-delivery_quotes)

#### Columns (18)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `code` | `character varying(50)` | NO | — |
| `name` | `character varying(120)` | NO | — |
| `country_code` | `character(2)` | NO | — |
| `active` | `boolean` | NO | `false` |
| `address_service_enabled` | `boolean` | NO | `false` |
| `cities` | `jsonb` | NO | `'[]'::jsonb` |
| `timezone` | `character varying(50)` | NO | `'Europe/Budapest'::character varying` |
| `opens_at` | `time without time zone` | NO | `'09:00:00'::time without time zone` |
| `closes_at` | `time without time zone` | NO | `'18:00:00'::time without time zone` |
| `lead_time_minutes` | `integer` | NO | `0` |
| `cutoff_time` | `time without time zone` | YES | — |
| `after_hours_allowed` | `boolean` | NO | `false` |
| `holiday_exceptions` | `jsonb` | NO | `'[]'::jsonb` |
| `fleet_restrictions` | `jsonb` | NO | `'{}'::jsonb` |
| `notes` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Inbound Referencing Foreign Keys (2)
- [`delivery_pricing_rules`](#table-delivery_pricing_rules).`zone_id` → `id` (`ON DELETE CASCADE`)
- [`delivery_quotes`](#table-delivery_quotes).`zone_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `chk_service_zones_hours`: `CHECK (closes_at > opens_at)`
- **CHECK** `service_zones_country_code_check`: `CHECK (country_code ~ '^[A-Z]{2}$'::text)`
- **CHECK** `service_zones_lead_time_minutes_check`: `CHECK (lead_time_minutes >= 0)`
- **UNIQUE** `service_zones_code_key`: `UNIQUE (code)`

#### Indexes (2)
- `service_zones_code_key` [UNIQUE]: `CREATE UNIQUE INDEX service_zones_code_key ON public.service_zones USING btree (code)`
- `service_zones_pkey` [PK]: `CREATE UNIQUE INDEX service_zones_pkey ON public.service_zones USING btree (id)`

#### Triggers (1)
- `trg_service_zones_updated_at`: `CREATE TRIGGER trg_service_zones_updated_at BEFORE UPDATE ON service_zones FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-transport_missions"></a>
### `transport_missions`

- **Purpose:** Dispatched vehicle delivery or collection missions tracked with transport_mission_number_seq.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `168 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`customer_handovers`](#table-customer_handovers), [`delay_reschedules`](#table-delay_reschedules), [`incidents`](#table-incidents), [`inspections`](#table-inspections), [`mission_events`](#table-mission_events), [`mission_reassignments`](#table-mission_reassignments), [`operational_delays`](#table-operational_delays), [`relocation_requests`](#table-relocation_requests), [`rental_locations`](#table-rental_locations), [`reservations`](#table-reservations), [`users`](#table-users), [`vehicle_location_events`](#table-vehicle_location_events), [`vehicle_returns`](#table-vehicle_returns), [`vehicles`](#table-vehicles)

#### Columns (22)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `mission_number` | `character varying(20)` | NO | `('TM-'::text \|\| lpad((nextval('transport_mission_number_seq'::regclass))::text, 6, '0'::text))` |
| `type` | `character varying(16)` | NO | — |
| `reservation_id` | `uuid` | YES | — |
| `vehicle_id` | `uuid` | NO | — |
| `origin_kind` | `character varying(16)` | NO | — |
| `origin_location_id` | `uuid` | YES | — |
| `origin_address` | `jsonb` | YES | — |
| `destination_kind` | `character varying(16)` | NO | — |
| `destination_location_id` | `uuid` | YES | — |
| `destination_address` | `jsonb` | YES | — |
| `planned_start` | `timestamp with time zone` | NO | — |
| `planned_end` | `timestamp with time zone` | NO | — |
| `assigned_driver_id` | `uuid` | YES | — |
| `state` | `character varying(20)` | NO | `'created'::character varying` |
| `issue_flags` | `jsonb` | NO | `'[]'::jsonb` |
| `distance_km` | `numeric(8,2)` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `revision` | `integer` | NO | `1` |
| `created_by` | `uuid` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (6)
- `assigned_driver_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_assigned_driver_id_fkey`)
- `origin_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_origin_location_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_vehicle_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_reservation_id_fkey`)
- `destination_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_destination_location_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `transport_missions_created_by_fkey`)

#### Inbound Referencing Foreign Keys (13)
- [`collection_requests`](#table-collection_requests).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`customer_handovers`](#table-customer_handovers).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`delay_reschedules`](#table-delay_reschedules).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`incidents`](#table-incidents).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`inspections`](#table-inspections).`transport_mission_id` → `id` (`ON DELETE NO ACTION`)
- [`mission_events`](#table-mission_events).`mission_id` → `id` (`ON DELETE CASCADE`)
- [`mission_reassignments`](#table-mission_reassignments).`linked_previous_mission_id` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`mission_reassignments`](#table-mission_reassignments).`replacement_mission_id` → `id` (`ON DELETE NO ACTION`)
- [`operational_delays`](#table-operational_delays).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_requests`](#table-relocation_requests).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_location_events`](#table-vehicle_location_events).`mission_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`collection_mission_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (13)
- **CHECK** `chk_missions_dest_shape`: `CHECK (destination_kind::text = 'LOCATION'::text AND destination_location_id IS NOT NULL AND destination_address IS NULL OR destination_kind::text = 'ADDRESS'::text AND destination_location_id IS NULL AND destination_address IS NOT NULL)`
- **CHECK** `chk_missions_points_shape`: `CHECK (origin_kind::text = 'LOCATION'::text AND origin_location_id IS NOT NULL AND origin_address IS NULL OR origin_kind::text = 'ADDRESS'::text AND origin_location_id IS NULL AND origin_address IS NOT NULL)`
- **CHECK** `chk_missions_reservation_required`: `CHECK (reservation_id IS NOT NULL OR type::text = 'REPOSITIONING'::text)`
- **CHECK** `chk_missions_window`: `CHECK (planned_end > planned_start)`
- **CHECK** `transport_missions_destination_kind_check`: `CHECK (destination_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))`
- **CHECK** `transport_missions_distance_km_check`: `CHECK (distance_km IS NULL OR distance_km >= 0::numeric)`
- **CHECK** `transport_missions_origin_kind_check`: `CHECK (origin_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))`
- **CHECK** `transport_missions_revision_check`: `CHECK (revision >= 1)`
- **CHECK** `transport_missions_state_check`: `CHECK (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))`
- **CHECK** `transport_missions_type_check`: `CHECK (type::text = ANY (ARRAY['DELIVERY'::character varying, 'COLLECTION'::character varying, 'REPOSITIONING'::character varying]::text[]))`
- **UNIQUE** `transport_missions_mission_number_key`: `UNIQUE (mission_number)`
- **EXCLUDE** `ex_missions_driver_no_overlap`: `EXCLUDE USING gist (assigned_driver_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (assigned_driver_id IS NOT NULL AND (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[])))`
- **EXCLUDE** `ex_missions_vehicle_no_overlap`: `EXCLUDE USING gist (vehicle_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[]))`

#### Indexes (12)
- `ex_missions_driver_no_overlap`: `CREATE INDEX ex_missions_driver_no_overlap ON public.transport_missions USING gist (assigned_driver_id, tstzrange(planned_start, planned_end)) WHERE ((assigned_driver_id IS NOT NULL) AND ((state)::text = ANY ((ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying])::text[])))`
- `ex_missions_vehicle_no_overlap`: `CREATE INDEX ex_missions_vehicle_no_overlap ON public.transport_missions USING gist (vehicle_id, tstzrange(planned_start, planned_end)) WHERE ((state)::text = ANY ((ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying])::text[]))`
- `idx_fk_transport_missions_created_by`: `CREATE INDEX idx_fk_transport_missions_created_by ON public.transport_missions USING btree (created_by)`
- `idx_fk_transport_missions_destination_location_id`: `CREATE INDEX idx_fk_transport_missions_destination_location_id ON public.transport_missions USING btree (destination_location_id)`
- `idx_fk_transport_missions_origin_location_id`: `CREATE INDEX idx_fk_transport_missions_origin_location_id ON public.transport_missions USING btree (origin_location_id)`
- `idx_missions_driver`: `CREATE INDEX idx_missions_driver ON public.transport_missions USING btree (assigned_driver_id)`
- `idx_missions_reservation`: `CREATE INDEX idx_missions_reservation ON public.transport_missions USING btree (reservation_id)`
- `idx_missions_state`: `CREATE INDEX idx_missions_state ON public.transport_missions USING btree (state)`
- `idx_missions_vehicle`: `CREATE INDEX idx_missions_vehicle ON public.transport_missions USING btree (vehicle_id)`
- `idx_missions_window`: `CREATE INDEX idx_missions_window ON public.transport_missions USING btree (planned_start, planned_end)`
- `transport_missions_mission_number_key` [UNIQUE]: `CREATE UNIQUE INDEX transport_missions_mission_number_key ON public.transport_missions USING btree (mission_number)`
- `transport_missions_pkey` [PK]: `CREATE UNIQUE INDEX transport_missions_pkey ON public.transport_missions USING btree (id)`

#### Triggers (1)
- `trg_transport_missions_updated_at`: `CREATE TRIGGER trg_transport_missions_updated_at BEFORE UPDATE ON transport_missions FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

<a id="table-mission_events"></a>
### `mission_events`

- **Purpose:** Execution status updates recorded along a transport mission lifecycle.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `40 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`transport_missions`](#table-transport_missions), [`users`](#table-users)

#### Columns (13)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `mission_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `from_state` | `character varying(20)` | YES | — |
| `to_state` | `character varying(20)` | YES | — |
| `event_type` | `character varying(40)` | NO | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `server_ts` | `timestamp with time zone` | NO | `now()` |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `idempotency_key` | `character varying(120)` | YES | — |

#### Outbound Foreign Keys (2)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `mission_events_mission_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_events_actor_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_mission_event_seq`: `UNIQUE (mission_id, seq)`

#### Indexes (4)
- `idx_fk_mission_events_actor_id`: `CREATE INDEX idx_fk_mission_events_actor_id ON public.mission_events USING btree (actor_id)`
- `mission_events_pkey` [PK]: `CREATE UNIQUE INDEX mission_events_pkey ON public.mission_events USING btree (id)`
- `uq_mission_event_idempotency` [UNIQUE]: `CREATE UNIQUE INDEX uq_mission_event_idempotency ON public.mission_events USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL)`
- `uq_mission_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_mission_event_seq ON public.mission_events USING btree (mission_id, seq)`

<a id="table-mission_reassignments"></a>
### `mission_reassignments`

- **Purpose:** Audit records when a transport mission is reassigned across drivers or time slots.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `160 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`incidents`](#table-incidents), [`operational_delays`](#table-operational_delays), [`reassignment_events`](#table-reassignment_events), [`rental_locations`](#table-rental_locations), [`transport_missions`](#table-transport_missions), [`users`](#table-users)

#### Columns (26)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('REA-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('reassignment_reference_seq'::regclass))::text, 6, '0'::text))` |
| `mission_id` | `uuid` | NO | — |
| `original_driver_id` | `uuid` | YES | — |
| `replacement_driver_id` | `uuid` | NO | — |
| `reason_code` | `character varying(32)` | NO | — |
| `reason` | `text` | YES | — |
| `previous_state` | `character varying(20)` | NO | — |
| `status` | `character varying(24)` | NO | `'requested'::character varying` |
| `custody_transferred` | `boolean` | NO | `false` |
| `custody_evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `last_known_location_id` | `uuid` | YES | — |
| `incident_id` | `uuid` | YES | — |
| `delay_id` | `uuid` | YES | — |
| `replacement_mission_id` | `uuid` | YES | — |
| `mission_revision_before` | `integer` | YES | — |
| `mission_revision_after` | `integer` | YES | — |
| `request_fingerprint` | `character varying(160)` | YES | — |
| `requested_by` | `uuid` | NO | — |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `decision_notes` | `text` | YES | — |
| `linked_previous_mission_id` | `uuid` | YES | — |
| `completed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (10)
- `requested_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_requested_by_fkey`)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_decided_by_fkey`)
- `linked_previous_mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_linked_previous_mission_id_fkey`)
- `delay_id` → [`operational_delays`](#table-operational_delays).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_delay_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_mission_id_fkey`)
- `original_driver_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_original_driver_id_fkey`)
- `replacement_driver_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_replacement_driver_id_fkey`)
- `last_known_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_last_known_location_id_fkey`)
- `incident_id` → [`incidents`](#table-incidents).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_incident_id_fkey`)
- `replacement_mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `mission_reassignments_replacement_mission_id_fkey`)

#### Inbound Referencing Foreign Keys (1)
- [`reassignment_events`](#table-reassignment_events).`reassignment_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (4)
- **CHECK** `chk_reassignment_not_self`: `CHECK (original_driver_id IS NULL OR original_driver_id <> replacement_driver_id)`
- **CHECK** `mission_reassignments_reason_code_check`: `CHECK (reason_code::text = ANY (ARRAY['driver_unavailable'::character varying, 'driver_absent_no_show'::character varying, 'driver_delay'::character varying, 'mechanical_breakdown'::character varying, 'driver_emergency'::character varying, 'mission_refusal'::character varying, 'scheduling_conflict'::character varying, 'operational_manager_decision'::character varying]::text[]))`
- **CHECK** `mission_reassignments_status_check`: `CHECK (status::text = ANY (ARRAY['requested'::character varying, 'approved'::character varying, 'rejected'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'recovery_required'::character varying]::text[]))`
- **UNIQUE** `mission_reassignments_reference_key`: `UNIQUE (reference)`

#### Indexes (13)
- `idx_fk_mission_reassignments_decided_by`: `CREATE INDEX idx_fk_mission_reassignments_decided_by ON public.mission_reassignments USING btree (decided_by)`
- `idx_fk_mission_reassignments_last_known_location_id`: `CREATE INDEX idx_fk_mission_reassignments_last_known_location_id ON public.mission_reassignments USING btree (last_known_location_id)`
- `idx_fk_mission_reassignments_linked_previous_mission_id`: `CREATE INDEX idx_fk_mission_reassignments_linked_previous_mission_id ON public.mission_reassignments USING btree (linked_previous_mission_id)`
- `idx_fk_mission_reassignments_replacement_mission_id`: `CREATE INDEX idx_fk_mission_reassignments_replacement_mission_id ON public.mission_reassignments USING btree (replacement_mission_id)`
- `idx_reassignments_delay`: `CREATE INDEX idx_reassignments_delay ON public.mission_reassignments USING btree (delay_id) WHERE (delay_id IS NOT NULL)`
- `idx_reassignments_incident`: `CREATE INDEX idx_reassignments_incident ON public.mission_reassignments USING btree (incident_id) WHERE (incident_id IS NOT NULL)`
- `idx_reassignments_mission`: `CREATE INDEX idx_reassignments_mission ON public.mission_reassignments USING btree (mission_id, created_at DESC)`
- `idx_reassignments_original_driver`: `CREATE INDEX idx_reassignments_original_driver ON public.mission_reassignments USING btree (original_driver_id) WHERE (original_driver_id IS NOT NULL)`
- `idx_reassignments_replacement_driver`: `CREATE INDEX idx_reassignments_replacement_driver ON public.mission_reassignments USING btree (replacement_driver_id)`
- `idx_reassignments_status`: `CREATE INDEX idx_reassignments_status ON public.mission_reassignments USING btree (status, created_at DESC)`
- `mission_reassignments_pkey` [PK]: `CREATE UNIQUE INDEX mission_reassignments_pkey ON public.mission_reassignments USING btree (id)`
- `mission_reassignments_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX mission_reassignments_reference_key ON public.mission_reassignments USING btree (reference)`
- `uq_reassignment_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_reassignment_fingerprint ON public.mission_reassignments USING btree (requested_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL)`

<a id="table-reassignment_events"></a>
### `reassignment_events`

- **Purpose:** Detailed state event stream for mission reassignments.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`mission_reassignments`](#table-mission_reassignments), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reassignment_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_status` | `character varying(24)` | YES | — |
| `to_status` | `character varying(24)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `reassignment_events_actor_id_fkey`)
- `reassignment_id` → [`mission_reassignments`](#table-mission_reassignments).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `reassignment_events_reassignment_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_reassignment_event_seq`: `UNIQUE (reassignment_id, seq)`

#### Indexes (3)
- `idx_fk_reassignment_events_actor_id`: `CREATE INDEX idx_fk_reassignment_events_actor_id ON public.reassignment_events USING btree (actor_id)`
- `reassignment_events_pkey` [PK]: `CREATE UNIQUE INDEX reassignment_events_pkey ON public.reassignment_events USING btree (id)`
- `uq_reassignment_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_reassignment_event_seq ON public.reassignment_events USING btree (reassignment_id, seq)`

<a id="table-relocation_requests"></a>
### `relocation_requests`

- **Purpose:** Inter-agency fleet balancing requests moving vehicles across showrooms.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `128 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`operational_delays`](#table-operational_delays), [`relocation_events`](#table-relocation_events), [`rental_locations`](#table-rental_locations), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (29)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `vehicle_id` | `uuid` | NO | — |
| `mission_id` | `uuid` | YES | — |
| `status` | `character varying(24)` | NO | `'requested'::character varying` |
| `origin_location_id` | `uuid` | NO | — |
| `destination_location_id` | `uuid` | NO | — |
| `requested_at` | `timestamp with time zone` | NO | — |
| `reason` | `character varying(500)` | NO | — |
| `notes` | `text` | YES | — |
| `pickup_at` | `timestamp with time zone` | YES | — |
| `pickup_by` | `uuid` | YES | — |
| `pickup_mileage_km` | `integer` | YES | — |
| `pickup_fuel_pct` | `smallint` | YES | — |
| `pickup_condition` | `condition_rating` | YES | — |
| `pickup_notes` | `text` | YES | — |
| `pickup_photo_urls` | `jsonb` | NO | `'[]'::jsonb` |
| `delivered_at` | `timestamp with time zone` | YES | — |
| `delivered_by` | `uuid` | YES | — |
| `delivery_mileage_km` | `integer` | YES | — |
| `delivery_fuel_pct` | `smallint` | YES | — |
| `delivery_condition` | `condition_rating` | YES | — |
| `delivery_notes` | `text` | YES | — |
| `delivery_photo_urls` | `jsonb` | NO | `'[]'::jsonb` |
| `completed_at` | `timestamp with time zone` | YES | — |
| `cancelled_at` | `timestamp with time zone` | YES | — |
| `failure_reason` | `character varying(60)` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (7)
- `pickup_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_pickup_by_fkey`)
- `destination_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_destination_location_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_mission_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `relocation_requests_vehicle_id_fkey`)
- `origin_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_origin_location_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_created_by_fkey`)
- `delivered_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_requests_delivered_by_fkey`)

#### Inbound Referencing Foreign Keys (2)
- [`operational_delays`](#table-operational_delays).`relocation_id` → `id` (`ON DELETE NO ACTION`)
- [`relocation_events`](#table-relocation_events).`relocation_id` → `id` (`ON DELETE RESTRICT`)

#### Unique, Check & Exclusion Constraints (6)
- **CHECK** `chk_relocation_distinct_points`: `CHECK (origin_location_id <> destination_location_id)`
- **CHECK** `relocation_requests_delivery_fuel_pct_check`: `CHECK (delivery_fuel_pct IS NULL OR delivery_fuel_pct >= 0 AND delivery_fuel_pct <= 100)`
- **CHECK** `relocation_requests_delivery_mileage_km_check`: `CHECK (delivery_mileage_km IS NULL OR delivery_mileage_km >= 0)`
- **CHECK** `relocation_requests_pickup_fuel_pct_check`: `CHECK (pickup_fuel_pct IS NULL OR pickup_fuel_pct >= 0 AND pickup_fuel_pct <= 100)`
- **CHECK** `relocation_requests_pickup_mileage_km_check`: `CHECK (pickup_mileage_km IS NULL OR pickup_mileage_km >= 0)`
- **CHECK** `relocation_requests_status_check`: `CHECK (status::text = ANY (ARRAY['requested'::character varying, 'scheduled'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))`

#### Indexes (10)
- `idx_fk_relocation_requests_created_by`: `CREATE INDEX idx_fk_relocation_requests_created_by ON public.relocation_requests USING btree (created_by)`
- `idx_fk_relocation_requests_delivered_by`: `CREATE INDEX idx_fk_relocation_requests_delivered_by ON public.relocation_requests USING btree (delivered_by)`
- `idx_fk_relocation_requests_destination_location_id`: `CREATE INDEX idx_fk_relocation_requests_destination_location_id ON public.relocation_requests USING btree (destination_location_id)`
- `idx_fk_relocation_requests_mission_id`: `CREATE INDEX idx_fk_relocation_requests_mission_id ON public.relocation_requests USING btree (mission_id)`
- `idx_fk_relocation_requests_origin_location_id`: `CREATE INDEX idx_fk_relocation_requests_origin_location_id ON public.relocation_requests USING btree (origin_location_id)`
- `idx_fk_relocation_requests_pickup_by`: `CREATE INDEX idx_fk_relocation_requests_pickup_by ON public.relocation_requests USING btree (pickup_by)`
- `idx_relocation_requests_status`: `CREATE INDEX idx_relocation_requests_status ON public.relocation_requests USING btree (status, requested_at)`
- `idx_relocation_requests_vehicle`: `CREATE INDEX idx_relocation_requests_vehicle ON public.relocation_requests USING btree (vehicle_id, created_at DESC)`
- `relocation_requests_pkey` [PK]: `CREATE UNIQUE INDEX relocation_requests_pkey ON public.relocation_requests USING btree (id)`
- `uq_relocation_request_active` [UNIQUE]: `CREATE UNIQUE INDEX uq_relocation_request_active ON public.relocation_requests USING btree (vehicle_id) WHERE ((status)::text <> ALL ((ARRAY['completed'::character varying, 'cancelled'::character varying, 'failed'::character varying])::text[]))`

<a id="table-relocation_events"></a>
### `relocation_events`

- **Purpose:** Audit events tracking relocation approval, transit, and completion.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`relocation_requests`](#table-relocation_requests), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `relocation_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(40)` | NO | — |
| `from_status` | `character varying(24)` | YES | — |
| `to_status` | `character varying(24)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `relocation_events_actor_id_fkey`)
- `relocation_id` → [`relocation_requests`](#table-relocation_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `relocation_events_relocation_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_relocation_event_seq`: `UNIQUE (relocation_id, seq)`

#### Indexes (3)
- `idx_fk_relocation_events_actor_id`: `CREATE INDEX idx_fk_relocation_events_actor_id ON public.relocation_events USING btree (actor_id)`
- `relocation_events_pkey` [PK]: `CREATE UNIQUE INDEX relocation_events_pkey ON public.relocation_events USING btree (id)`
- `uq_relocation_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_relocation_event_seq ON public.relocation_events USING btree (relocation_id, seq)`

<a id="table-customer_handovers"></a>
### `customer_handovers`

- **Purpose:** Structured concierge/agency vehicle handover workflow tracking key release and customer sign-off.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `144 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`customer_handover_events`](#table-customer_handover_events), [`operational_delays`](#table-operational_delays), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (36)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reservation_id` | `uuid` | NO | — |
| `rental_id` | `uuid` | YES | — |
| `mission_id` | `uuid` | YES | — |
| `vehicle_id` | `uuid` | NO | — |
| `mode` | `character varying(16)` | NO | — |
| `status` | `character varying(32)` | NO | `'in_progress'::character varying` |
| `scheduled_pickup_at` | `timestamp with time zone` | NO | — |
| `late_minutes` | `integer` | NO | `0` |
| `no_show_flag` | `boolean` | NO | `false` |
| `mileage_km` | `integer` | YES | — |
| `fuel_level_pct` | `smallint` | YES | — |
| `overall_condition` | `condition_rating` | YES | — |
| `inspection_notes` | `text` | YES | — |
| `damage_detected` | `boolean` | NO | `false` |
| `damage_notes` | `text` | YES | — |
| `photos` | `jsonb` | NO | `'[]'::jsonb` |
| `inspected_by` | `uuid` | YES | — |
| `inspected_at` | `timestamp with time zone` | YES | — |
| `approval_status` | `character varying(16)` | NO | `'not_required'::character varying` |
| `approval_reason` | `text` | YES | — |
| `approved_by` | `uuid` | YES | — |
| `approved_at` | `timestamp with time zone` | YES | — |
| `signature_data` | `text` | YES | — |
| `signature_consent` | `boolean` | NO | `false` |
| `signed_by` | `uuid` | YES | — |
| `signed_at` | `timestamp with time zone` | YES | — |
| `started_by` | `uuid` | NO | — |
| `started_at` | `timestamp with time zone` | NO | `now()` |
| `activated_at` | `timestamp with time zone` | YES | — |
| `failure_reason` | `character varying(40)` | YES | — |
| `failure_notes` | `text` | YES | — |
| `failed_by` | `uuid` | YES | — |
| `failed_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (9)
- `approved_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_approved_by_fkey`)
- `started_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_started_by_fkey`)
- `failed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_failed_by_fkey`)
- `inspected_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_inspected_by_fkey`)
- `signed_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_signed_by_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_reservation_id_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_rental_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_mission_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handovers_vehicle_id_fkey`)

#### Inbound Referencing Foreign Keys (2)
- [`customer_handover_events`](#table-customer_handover_events).`handover_id` → `id` (`ON DELETE CASCADE`)
- [`operational_delays`](#table-operational_delays).`handover_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `customer_handovers_approval_status_check`: `CHECK (approval_status::text = ANY (ARRAY['not_required'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))`
- **CHECK** `customer_handovers_fuel_level_pct_check`: `CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100)`
- **CHECK** `customer_handovers_mileage_km_check`: `CHECK (mileage_km IS NULL OR mileage_km >= 0)`
- **CHECK** `customer_handovers_mode_check`: `CHECK (mode::text = ANY (ARRAY['AGENCY'::character varying, 'DELIVERY'::character varying]::text[]))`
- **CHECK** `customer_handovers_status_check`: `CHECK (status::text = ANY (ARRAY['in_progress'::character varying, 'awaiting_damage_approval'::character varying, 'awaiting_signature'::character varying, 'signed'::character varying, 'completed'::character varying, 'failed'::character varying]::text[]))`

#### Indexes (12)
- `customer_handovers_pkey` [PK]: `CREATE UNIQUE INDEX customer_handovers_pkey ON public.customer_handovers USING btree (id)`
- `idx_customer_handovers_reservation`: `CREATE INDEX idx_customer_handovers_reservation ON public.customer_handovers USING btree (reservation_id, started_at DESC)`
- `idx_customer_handovers_status`: `CREATE INDEX idx_customer_handovers_status ON public.customer_handovers USING btree (status)`
- `idx_fk_customer_handovers_approved_by`: `CREATE INDEX idx_fk_customer_handovers_approved_by ON public.customer_handovers USING btree (approved_by)`
- `idx_fk_customer_handovers_failed_by`: `CREATE INDEX idx_fk_customer_handovers_failed_by ON public.customer_handovers USING btree (failed_by)`
- `idx_fk_customer_handovers_inspected_by`: `CREATE INDEX idx_fk_customer_handovers_inspected_by ON public.customer_handovers USING btree (inspected_by)`
- `idx_fk_customer_handovers_mission_id`: `CREATE INDEX idx_fk_customer_handovers_mission_id ON public.customer_handovers USING btree (mission_id)`
- `idx_fk_customer_handovers_rental_id`: `CREATE INDEX idx_fk_customer_handovers_rental_id ON public.customer_handovers USING btree (rental_id)`
- `idx_fk_customer_handovers_signed_by`: `CREATE INDEX idx_fk_customer_handovers_signed_by ON public.customer_handovers USING btree (signed_by)`
- `idx_fk_customer_handovers_started_by`: `CREATE INDEX idx_fk_customer_handovers_started_by ON public.customer_handovers USING btree (started_by)`
- `idx_fk_customer_handovers_vehicle_id`: `CREATE INDEX idx_fk_customer_handovers_vehicle_id ON public.customer_handovers USING btree (vehicle_id)`
- `uq_customer_handover_active` [UNIQUE]: `CREATE UNIQUE INDEX uq_customer_handover_active ON public.customer_handovers USING btree (reservation_id) WHERE ((status)::text = ANY ((ARRAY['in_progress'::character varying, 'awaiting_damage_approval'::character varying, 'awaiting_signature'::character varying, 'signed'::character varying])::text[]))`

<a id="table-customer_handover_events"></a>
### `customer_handover_events`

- **Purpose:** Chronological state events recorded during customer handover execution.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`customer_handovers`](#table-customer_handovers), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `handover_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_state` | `character varying(32)` | YES | — |
| `to_state` | `character varying(32)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `handover_id` → [`customer_handovers`](#table-customer_handovers).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `customer_handover_events_handover_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `customer_handover_events_actor_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_customer_handover_event_seq`: `UNIQUE (handover_id, seq)`

#### Indexes (3)
- `customer_handover_events_pkey` [PK]: `CREATE UNIQUE INDEX customer_handover_events_pkey ON public.customer_handover_events USING btree (id)`
- `idx_fk_customer_handover_events_actor_id`: `CREATE INDEX idx_fk_customer_handover_events_actor_id ON public.customer_handover_events USING btree (actor_id)`
- `uq_customer_handover_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_customer_handover_event_seq ON public.customer_handover_events USING btree (handover_id, seq)`

<a id="table-collection_requests"></a>
### `collection_requests`

- **Purpose:** Scheduled end-of-rental concierge pickup requests for collecting returned vehicles.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `136 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_events`](#table-collection_events), [`operational_delays`](#table-operational_delays), [`rental_locations`](#table-rental_locations), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicle_returns`](#table-vehicle_returns), [`vehicles`](#table-vehicles)

#### Columns (27)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `rental_id` | `uuid` | NO | — |
| `reservation_id` | `uuid` | NO | — |
| `vehicle_id` | `uuid` | NO | — |
| `mission_id` | `uuid` | YES | — |
| `status` | `character varying(24)` | NO | `'scheduled'::character varying` |
| `pickup_kind` | `character varying(16)` | NO | — |
| `pickup_location_id` | `uuid` | YES | — |
| `pickup_address` | `jsonb` | YES | — |
| `destination_location_id` | `uuid` | YES | — |
| `scheduled_return_at` | `timestamp with time zone` | NO | — |
| `collected_at` | `timestamp with time zone` | YES | — |
| `collected_by` | `uuid` | YES | — |
| `collection_mileage_km` | `integer` | YES | — |
| `collection_fuel_pct` | `smallint` | YES | — |
| `collection_condition` | `condition_rating` | YES | — |
| `collection_notes` | `text` | YES | — |
| `collection_photo_urls` | `jsonb` | NO | `'[]'::jsonb` |
| `damage_detected` | `boolean` | NO | `false` |
| `damage_notes` | `text` | YES | — |
| `customer_ack_at` | `timestamp with time zone` | YES | — |
| `delivered_at` | `timestamp with time zone` | YES | — |
| `completed_at` | `timestamp with time zone` | YES | — |
| `failure_reason` | `character varying(40)` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (8)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_requests_created_by_fkey`)
- `collected_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_requests_collected_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `collection_requests_rental_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `collection_requests_reservation_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `collection_requests_vehicle_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_requests_mission_id_fkey`)
- `pickup_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_requests_pickup_location_id_fkey`)
- `destination_location_id` → [`rental_locations`](#table-rental_locations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_requests_destination_location_id_fkey`)

#### Inbound Referencing Foreign Keys (3)
- [`collection_events`](#table-collection_events).`collection_id` → `id` (`ON DELETE RESTRICT`)
- [`operational_delays`](#table-operational_delays).`collection_id` → `id` (`ON DELETE NO ACTION`)
- [`vehicle_returns`](#table-vehicle_returns).`collection_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_collection_pickup_shape`: `CHECK (pickup_kind::text = 'LOCATION'::text AND pickup_location_id IS NOT NULL AND pickup_address IS NULL OR pickup_kind::text = 'ADDRESS'::text AND pickup_location_id IS NULL AND pickup_address IS NOT NULL)`
- **CHECK** `collection_requests_collection_fuel_pct_check`: `CHECK (collection_fuel_pct IS NULL OR collection_fuel_pct >= 0 AND collection_fuel_pct <= 100)`
- **CHECK** `collection_requests_collection_mileage_km_check`: `CHECK (collection_mileage_km IS NULL OR collection_mileage_km >= 0)`
- **CHECK** `collection_requests_pickup_kind_check`: `CHECK (pickup_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[]))`
- **CHECK** `collection_requests_status_check`: `CHECK (status::text = ANY (ARRAY['scheduled'::character varying, 'driver_assigned'::character varying, 'accepted'::character varying, 'en_route'::character varying, 'arrived'::character varying, 'collected'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[]))`

#### Indexes (11)
- `collection_requests_pkey` [PK]: `CREATE UNIQUE INDEX collection_requests_pkey ON public.collection_requests USING btree (id)`
- `idx_collection_requests_rental`: `CREATE INDEX idx_collection_requests_rental ON public.collection_requests USING btree (rental_id, created_at DESC)`
- `idx_collection_requests_status`: `CREATE INDEX idx_collection_requests_status ON public.collection_requests USING btree (status, scheduled_return_at)`
- `idx_fk_collection_requests_collected_by`: `CREATE INDEX idx_fk_collection_requests_collected_by ON public.collection_requests USING btree (collected_by)`
- `idx_fk_collection_requests_created_by`: `CREATE INDEX idx_fk_collection_requests_created_by ON public.collection_requests USING btree (created_by)`
- `idx_fk_collection_requests_destination_location_id`: `CREATE INDEX idx_fk_collection_requests_destination_location_id ON public.collection_requests USING btree (destination_location_id)`
- `idx_fk_collection_requests_mission_id`: `CREATE INDEX idx_fk_collection_requests_mission_id ON public.collection_requests USING btree (mission_id)`
- `idx_fk_collection_requests_pickup_location_id`: `CREATE INDEX idx_fk_collection_requests_pickup_location_id ON public.collection_requests USING btree (pickup_location_id)`
- `idx_fk_collection_requests_reservation_id`: `CREATE INDEX idx_fk_collection_requests_reservation_id ON public.collection_requests USING btree (reservation_id)`
- `idx_fk_collection_requests_vehicle_id`: `CREATE INDEX idx_fk_collection_requests_vehicle_id ON public.collection_requests USING btree (vehicle_id)`
- `uq_collection_request_active` [UNIQUE]: `CREATE UNIQUE INDEX uq_collection_request_active ON public.collection_requests USING btree (rental_id) WHERE ((status)::text <> ALL ((ARRAY['completed'::character varying, 'cancelled'::character varying, 'failed'::character varying])::text[]))`

<a id="table-collection_events"></a>
### `collection_events`

- **Purpose:** Execution and completion event history for collection requests.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `collection_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(40)` | NO | — |
| `from_status` | `character varying(24)` | YES | — |
| `to_status` | `character varying(24)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `collection_id` → [`collection_requests`](#table-collection_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `collection_events_collection_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `collection_events_actor_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_collection_event_seq`: `UNIQUE (collection_id, seq)`

#### Indexes (3)
- `collection_events_pkey` [PK]: `CREATE UNIQUE INDEX collection_events_pkey ON public.collection_events USING btree (id)`
- `idx_fk_collection_events_actor_id`: `CREATE INDEX idx_fk_collection_events_actor_id ON public.collection_events USING btree (actor_id)`
- `uq_collection_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_collection_event_seq ON public.collection_events USING btree (collection_id, seq)`

<a id="table-operational_delays"></a>
### `operational_delays`

- **Purpose:** Recorded logistical/handover delays affecting reservations or missions, keyed via delay_reference_seq.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `168 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`collection_requests`](#table-collection_requests), [`customer_handovers`](#table-customer_handovers), [`delay_contact_attempts`](#table-delay_contact_attempts), [`delay_events`](#table-delay_events), [`delay_reschedules`](#table-delay_reschedules), [`mission_reassignments`](#table-mission_reassignments), [`relocation_requests`](#table-relocation_requests), [`rentals`](#table-rentals), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`users`](#table-users), [`vehicles`](#table-vehicles)

#### Columns (31)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `reference` | `character varying(24)` | NO | `((('DLY-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('delay_reference_seq'::regclass))::text, 6, '0'::text))` |
| `delay_kind` | `character varying(32)` | NO | — |
| `status` | `character varying(20)` | NO | `'reported'::character varying` |
| `severity` | `character varying(16)` | NO | `'moderate'::character varying` |
| `reason_code` | `character varying(32)` | YES | — |
| `reason` | `text` | YES | — |
| `rental_id` | `uuid` | YES | — |
| `reservation_id` | `uuid` | YES | — |
| `handover_id` | `uuid` | YES | — |
| `collection_id` | `uuid` | YES | — |
| `relocation_id` | `uuid` | YES | — |
| `mission_id` | `uuid` | YES | — |
| `vehicle_id` | `uuid` | YES | — |
| `scheduled_at` | `timestamp with time zone` | YES | — |
| `actual_arrival_at` | `timestamp with time zone` | YES | — |
| `estimated_arrival_at` | `timestamp with time zone` | YES | — |
| `delay_minutes` | `integer` | YES | — |
| `attendance_status` | `character varying(24)` | YES | — |
| `responsible_user_id` | `uuid` | YES | — |
| `contact_attempts` | `integer` | NO | `0` |
| `reported_by` | `uuid` | NO | — |
| `reporter_role` | `character varying(16)` | NO | — |
| `request_fingerprint` | `character varying(140)` | YES | — |
| `resolution_notes` | `text` | YES | — |
| `decided_by` | `uuid` | YES | — |
| `decided_at` | `timestamp with time zone` | YES | — |
| `resolved_by` | `uuid` | YES | — |
| `resolved_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (11)
- `decided_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_decided_by_fkey`)
- `rental_id` → [`rentals`](#table-rentals).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_rental_id_fkey`)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_reservation_id_fkey`)
- `handover_id` → [`customer_handovers`](#table-customer_handovers).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_handover_id_fkey`)
- `collection_id` → [`collection_requests`](#table-collection_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_collection_id_fkey`)
- `relocation_id` → [`relocation_requests`](#table-relocation_requests).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_relocation_id_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_mission_id_fkey`)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_vehicle_id_fkey`)
- `responsible_user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_responsible_user_id_fkey`)
- `reported_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_reported_by_fkey`)
- `resolved_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `operational_delays_resolved_by_fkey`)

#### Inbound Referencing Foreign Keys (4)
- [`delay_contact_attempts`](#table-delay_contact_attempts).`delay_id` → `id` (`ON DELETE CASCADE`)
- [`delay_events`](#table-delay_events).`delay_id` → `id` (`ON DELETE RESTRICT`)
- [`delay_reschedules`](#table-delay_reschedules).`delay_id` → `id` (`ON DELETE RESTRICT`)
- [`mission_reassignments`](#table-mission_reassignments).`delay_id` → `id` (`ON DELETE NO ACTION`)

#### Unique, Check & Exclusion Constraints (9)
- **CHECK** `operational_delays_attendance_status_check`: `CHECK (attendance_status::text = ANY (ARRAY['early'::character varying, 'on_time'::character varying, 'late'::character varying, 'no_show'::character varying, 'unknown'::character varying]::text[]))`
- **CHECK** `operational_delays_contact_attempts_check`: `CHECK (contact_attempts >= 0)`
- **CHECK** `operational_delays_delay_kind_check`: `CHECK (delay_kind::text = ANY (ARRAY['customer_handover'::character varying, 'driver_delivery'::character varying, 'driver_collection'::character varying, 'driver_relocation'::character varying, 'customer_no_show_collection'::character varying, 'operational_interruption'::character varying]::text[]))`
- **CHECK** `operational_delays_delay_minutes_check`: `CHECK (delay_minutes IS NULL OR delay_minutes >= 0)`
- **CHECK** `operational_delays_reason_code_check`: `CHECK (reason_code::text = ANY (ARRAY['traffic_delay'::character varying, 'mechanical_problem'::character varying, 'operational_interruption'::character varying, 'location_access_difficulty'::character varying, 'customer_unreachable'::character varying, 'late_arrival'::character varying, 'other'::character varying]::text[]))`
- **CHECK** `operational_delays_reporter_role_check`: `CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[]))`
- **CHECK** `operational_delays_severity_check`: `CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[]))`
- **CHECK** `operational_delays_status_check`: `CHECK (status::text = ANY (ARRAY['reported'::character varying, 'acknowledged'::character varying, 'action_pending'::character varying, 'resolved'::character varying, 'cancelled'::character varying, 'dismissed'::character varying]::text[]))`
- **UNIQUE** `operational_delays_reference_key`: `UNIQUE (reference)`

#### Indexes (15)
- `idx_delays_collection`: `CREATE INDEX idx_delays_collection ON public.operational_delays USING btree (collection_id) WHERE (collection_id IS NOT NULL)`
- `idx_delays_handover`: `CREATE INDEX idx_delays_handover ON public.operational_delays USING btree (handover_id) WHERE (handover_id IS NOT NULL)`
- `idx_delays_kind`: `CREATE INDEX idx_delays_kind ON public.operational_delays USING btree (delay_kind, created_at DESC)`
- `idx_delays_mission`: `CREATE INDEX idx_delays_mission ON public.operational_delays USING btree (mission_id) WHERE (mission_id IS NOT NULL)`
- `idx_delays_rental`: `CREATE INDEX idx_delays_rental ON public.operational_delays USING btree (rental_id) WHERE (rental_id IS NOT NULL)`
- `idx_delays_status`: `CREATE INDEX idx_delays_status ON public.operational_delays USING btree (status, severity, created_at DESC)`
- `idx_fk_operational_delays_decided_by`: `CREATE INDEX idx_fk_operational_delays_decided_by ON public.operational_delays USING btree (decided_by)`
- `idx_fk_operational_delays_relocation_id`: `CREATE INDEX idx_fk_operational_delays_relocation_id ON public.operational_delays USING btree (relocation_id)`
- `idx_fk_operational_delays_reservation_id`: `CREATE INDEX idx_fk_operational_delays_reservation_id ON public.operational_delays USING btree (reservation_id)`
- `idx_fk_operational_delays_resolved_by`: `CREATE INDEX idx_fk_operational_delays_resolved_by ON public.operational_delays USING btree (resolved_by)`
- `idx_fk_operational_delays_responsible_user_id`: `CREATE INDEX idx_fk_operational_delays_responsible_user_id ON public.operational_delays USING btree (responsible_user_id)`
- `idx_fk_operational_delays_vehicle_id`: `CREATE INDEX idx_fk_operational_delays_vehicle_id ON public.operational_delays USING btree (vehicle_id)`
- `operational_delays_pkey` [PK]: `CREATE UNIQUE INDEX operational_delays_pkey ON public.operational_delays USING btree (id)`
- `operational_delays_reference_key` [UNIQUE]: `CREATE UNIQUE INDEX operational_delays_reference_key ON public.operational_delays USING btree (reference)`
- `uq_delay_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_delay_fingerprint ON public.operational_delays USING btree (reported_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL)`

<a id="table-delay_events"></a>
### `delay_events`

- **Purpose:** Lifecycle state changes and escalations on operational delays.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`operational_delays`](#table-operational_delays), [`users`](#table-users)

#### Columns (11)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `delay_id` | `uuid` | NO | — |
| `seq` | `integer` | NO | — |
| `event_type` | `character varying(48)` | NO | — |
| `from_status` | `character varying(20)` | YES | — |
| `to_status` | `character varying(20)` | YES | — |
| `actor_id` | `uuid` | YES | — |
| `actor_role` | `character varying(16)` | YES | — |
| `reason` | `text` | YES | — |
| `evidence` | `jsonb` | NO | `'{}'::jsonb` |
| `server_ts` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `delay_id` → [`operational_delays`](#table-operational_delays).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `delay_events_delay_id_fkey`)
- `actor_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_events_actor_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **UNIQUE** `uq_delay_event_seq`: `UNIQUE (delay_id, seq)`

#### Indexes (3)
- `delay_events_pkey` [PK]: `CREATE UNIQUE INDEX delay_events_pkey ON public.delay_events USING btree (id)`
- `idx_fk_delay_events_actor_id`: `CREATE INDEX idx_fk_delay_events_actor_id ON public.delay_events USING btree (actor_id)`
- `uq_delay_event_seq` [UNIQUE]: `CREATE UNIQUE INDEX uq_delay_event_seq ON public.delay_events USING btree (delay_id, seq)`

<a id="table-delay_contact_attempts"></a>
### `delay_contact_attempts`

- **Purpose:** Log of customer outreach calls/emails made regarding operational delays.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`operational_delays`](#table-operational_delays), [`users`](#table-users)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `delay_id` | `uuid` | NO | — |
| `channel` | `character varying(24)` | NO | — |
| `outcome` | `character varying(24)` | NO | — |
| `notes` | `text` | YES | — |
| `attempted_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (2)
- `attempted_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_contact_attempts_attempted_by_fkey`)
- `delay_id` → [`operational_delays`](#table-operational_delays).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `delay_contact_attempts_delay_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `delay_contact_attempts_channel_check`: `CHECK (channel::text = ANY (ARRAY['phone'::character varying, 'sms'::character varying, 'email'::character varying, 'app'::character varying, 'in_person'::character varying, 'other'::character varying]::text[]))`
- **CHECK** `delay_contact_attempts_outcome_check`: `CHECK (outcome::text = ANY (ARRAY['answered'::character varying, 'no_answer'::character varying, 'voicemail'::character varying, 'message_left'::character varying, 'failed'::character varying, 'other'::character varying]::text[]))`

#### Indexes (3)
- `delay_contact_attempts_pkey` [PK]: `CREATE UNIQUE INDEX delay_contact_attempts_pkey ON public.delay_contact_attempts USING btree (id)`
- `idx_delay_contact_attempts_delay`: `CREATE INDEX idx_delay_contact_attempts_delay ON public.delay_contact_attempts USING btree (delay_id, created_at)`
- `idx_fk_delay_contact_attempts_attempted_by`: `CREATE INDEX idx_fk_delay_contact_attempts_attempted_by ON public.delay_contact_attempts USING btree (attempted_by)`

<a id="table-delay_reschedules"></a>
### `delay_reschedules`

- **Purpose:** Revised pickup/drop-off schedules agreed after an operational delay.
- **Application Functionality:** Locations, Handovers, Fleet Movements & Operational Delays
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`0` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`operational_delays`](#table-operational_delays), [`reservations`](#table-reservations), [`transport_missions`](#table-transport_missions), [`users`](#table-users)

#### Columns (15)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `delay_id` | `uuid` | NO | — |
| `mission_id` | `uuid` | YES | — |
| `reservation_id` | `uuid` | YES | — |
| `original_start_at` | `timestamp with time zone` | YES | — |
| `original_end_at` | `timestamp with time zone` | YES | — |
| `proposed_start_at` | `timestamp with time zone` | NO | — |
| `proposed_end_at` | `timestamp with time zone` | NO | — |
| `driver_user_id` | `uuid` | YES | — |
| `reason` | `text` | NO | — |
| `request_fingerprint` | `character varying(160)` | NO | — |
| `applied` | `boolean` | NO | `false` |
| `mission_revision` | `integer` | YES | — |
| `created_by` | `uuid` | NO | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (5)
- `reservation_id` → [`reservations`](#table-reservations).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_reschedules_reservation_id_fkey`)
- `created_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_reschedules_created_by_fkey`)
- `mission_id` → [`transport_missions`](#table-transport_missions).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_reschedules_mission_id_fkey`)
- `driver_user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE NO ACTION`, `delay_reschedules_driver_user_id_fkey`)
- `delay_id` → [`operational_delays`](#table-operational_delays).`id` (`ON UPDATE NO ACTION`, `ON DELETE RESTRICT`, `delay_reschedules_delay_id_fkey`)

#### Unique, Check & Exclusion Constraints (1)
- **CHECK** `chk_reschedule_window`: `CHECK (proposed_end_at > proposed_start_at)`

#### Indexes (7)
- `delay_reschedules_pkey` [PK]: `CREATE UNIQUE INDEX delay_reschedules_pkey ON public.delay_reschedules USING btree (id)`
- `idx_delay_reschedules_delay`: `CREATE INDEX idx_delay_reschedules_delay ON public.delay_reschedules USING btree (delay_id, created_at)`
- `idx_fk_delay_reschedules_created_by`: `CREATE INDEX idx_fk_delay_reschedules_created_by ON public.delay_reschedules USING btree (created_by)`
- `idx_fk_delay_reschedules_driver_user_id`: `CREATE INDEX idx_fk_delay_reschedules_driver_user_id ON public.delay_reschedules USING btree (driver_user_id)`
- `idx_fk_delay_reschedules_mission_id`: `CREATE INDEX idx_fk_delay_reschedules_mission_id ON public.delay_reschedules USING btree (mission_id)`
- `idx_fk_delay_reschedules_reservation_id`: `CREATE INDEX idx_fk_delay_reschedules_reservation_id ON public.delay_reschedules USING btree (reservation_id)`
- `uq_delay_reschedule_fingerprint` [UNIQUE]: `CREATE UNIQUE INDEX uq_delay_reschedule_fingerprint ON public.delay_reschedules USING btree (delay_id, request_fingerprint)`

---

## Domain: Notifications, User Inbox & Encrypted Email Outbox

> **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox · [Domain ERD](ERD_BY_MODULE/11_NOTIFICATIONS_AND_OUTBOX.md)

<a id="table-notifications"></a>
### `notifications`

- **Purpose:** Public/fleet announcement notices (new_vehicle, special_edition, limited_edition, general).
- **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **TypeORM Entity Mapping:** [`Notification`](../../backend/src/notifications/entities/notification.entity.ts)
- **Live Snapshot:** ~`19` rows · `64 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`vehicles`](#table-vehicles)

#### Columns (7)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `type` | `notification_type` | NO | `'general'::notification_type` |
| `title` | `character varying(160)` | NO | — |
| `message` | `text` | YES | — |
| `vehicle_id` | `uuid` | YES | — |
| `is_published` | `boolean` | NO | `true` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `vehicle_id` → [`vehicles`](#table-vehicles).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `notifications_vehicle_id_fkey`)

#### Indexes (3)
- `idx_notifications_created`: `CREATE INDEX idx_notifications_created ON public.notifications USING btree (created_at DESC)`
- `idx_notifications_vehicle`: `CREATE INDEX idx_notifications_vehicle ON public.notifications USING btree (vehicle_id)`
- `notifications_pkey` [PK]: `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)`

<a id="table-user_notifications"></a>
### `user_notifications`

- **Purpose:** Per-user persistent inbox items pushed in real time via SSE with deduplication keys, read_at, and archived_at timestamps.
- **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`1705` rows · `1456 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`customer_email_outbox`](#table-customer_email_outbox), [`notification_delivery_logs`](#table-notification_delivery_logs), [`users`](#table-users)

#### Columns (16)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `recipient_id` | `uuid` | NO | — |
| `category` | `character varying(32)` | NO | — |
| `priority` | `character varying(12)` | NO | `'info'::character varying` |
| `title` | `character varying(180)` | NO | — |
| `message` | `text` | NO | `''::text` |
| `entity_type` | `character varying(40)` | YES | — |
| `entity_id` | `uuid` | YES | — |
| `action_url` | `character varying(350)` | YES | — |
| `event_key` | `character varying(180)` | YES | — |
| `read_at` | `timestamp with time zone` | YES | — |
| `archived_at` | `timestamp with time zone` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `notification_type` | `character varying(48)` | YES | `'general'::character varying` |
| `audience` | `character varying(16)` | YES | `'user'::character varying` |
| `delivered_at` | `timestamp with time zone` | YES | — |

#### Outbound Foreign Keys (1)
- `recipient_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `user_notifications_recipient_id_fkey`)

#### Inbound Referencing Foreign Keys (2)
- [`customer_email_outbox`](#table-customer_email_outbox).`notification_id` → `id` (`ON DELETE SET NULL`)
- [`notification_delivery_logs`](#table-notification_delivery_logs).`notification_id` → `id` (`ON DELETE CASCADE`)

#### Unique, Check & Exclusion Constraints (5)
- **CHECK** `chk_notification_audience`: `CHECK (audience::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying, 'user'::character varying]::text[]))`
- **CHECK** `chk_notification_internal_url`: `CHECK (action_url IS NULL OR "left"(action_url::text, 1) = '/'::text AND "left"(action_url::text, 2) <> '//'::text)`
- **CHECK** `user_notifications_category_check`: `CHECK (category::text = ANY (ARRAY['reservations'::character varying, 'rentals'::character varying, 'payments'::character varying, 'security'::character varying, 'fleet'::character varying, 'general'::character varying]::text[]))`
- **CHECK** `user_notifications_priority_check`: `CHECK (priority::text = ANY (ARRAY['info'::character varying, 'success'::character varying, 'warning'::character varying, 'critical'::character varying]::text[]))`
- **UNIQUE** `uq_user_notification_event`: `UNIQUE (recipient_id, event_key)`

#### Indexes (6)
- `idx_user_notifications_audience`: `CREATE INDEX idx_user_notifications_audience ON public.user_notifications USING btree (audience) WHERE (archived_at IS NULL)`
- `idx_user_notifications_inbox`: `CREATE INDEX idx_user_notifications_inbox ON public.user_notifications USING btree (recipient_id, created_at DESC) WHERE (archived_at IS NULL)`
- `idx_user_notifications_type`: `CREATE INDEX idx_user_notifications_type ON public.user_notifications USING btree (recipient_id, notification_type, created_at DESC) WHERE (archived_at IS NULL)`
- `idx_user_notifications_unread`: `CREATE INDEX idx_user_notifications_unread ON public.user_notifications USING btree (recipient_id) WHERE ((read_at IS NULL) AND (archived_at IS NULL))`
- `uq_user_notification_event` [UNIQUE]: `CREATE UNIQUE INDEX uq_user_notification_event ON public.user_notifications USING btree (recipient_id, event_key)`
- `user_notifications_pkey` [PK]: `CREATE UNIQUE INDEX user_notifications_pkey ON public.user_notifications USING btree (id)`

<a id="table-notification_preferences"></a>
### `notification_preferences`

- **Purpose:** Per-user opt-in/opt-out settings across notification categories (reservations, rentals, payments, security, fleet).
- **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`1` rows · `24 KB` total relation size
- **Primary Key:** `PRIMARY KEY (user_id)`
- **Related Tables:** [`users`](#table-users)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `user_id` | `uuid` | NO | — |
| `booking_updates` | `boolean` | NO | `true` |
| `rental_reminders` | `boolean` | NO | `true` |
| `fleet_news` | `boolean` | NO | `true` |
| `email_enabled` | `boolean` | NO | `false` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `user_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `notification_preferences_user_id_fkey`)

#### Indexes (1)
- `notification_preferences_pkey` [PK]: `CREATE UNIQUE INDEX notification_preferences_pkey ON public.notification_preferences USING btree (user_id)`

<a id="table-customer_email_outbox"></a>
### `customer_email_outbox`

- **Purpose:** Reliable transactional email queue encrypting sensitive payloads (enc:v1: AES-256-GCM) and redacting delivered tokens.
- **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`418` rows · `2592 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`user_notifications`](#table-user_notifications), [`users`](#table-users)

#### Columns (18)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `customer_id` | `uuid` | NO | — |
| `subject` | `character varying(200)` | NO | — |
| `message` | `text` | NO | — |
| `status` | `character varying(12)` | NO | `'pending'::character varying` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `sent_at` | `timestamp with time zone` | YES | — |
| `event_key` | `character varying(180)` | YES | — |
| `template_type` | `character varying(40)` | YES | — |
| `recipient_email` | `character varying(255)` | YES | — |
| `notification_id` | `uuid` | YES | — |
| `attempt_count` | `integer` | NO | `0` |
| `max_attempts` | `integer` | NO | `3` |
| `next_attempt_at` | `timestamp with time zone` | NO | `now()` |
| `last_error` | `text` | YES | — |
| `locked_at` | `timestamp with time zone` | YES | — |
| `updated_at` | `timestamp with time zone` | NO | `now()` |
| `html_message` | `text` | YES | — |

#### Outbound Foreign Keys (2)
- `notification_id` → [`user_notifications`](#table-user_notifications).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `customer_email_outbox_notification_id_fkey`)
- `customer_id` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `customer_email_outbox_customer_id_fkey`)

#### Unique, Check & Exclusion Constraints (3)
- **CHECK** `customer_email_outbox_attempt_count_check`: `CHECK (attempt_count >= 0)`
- **CHECK** `customer_email_outbox_max_attempts_check`: `CHECK (max_attempts >= 1)`
- **CHECK** `customer_email_outbox_status_check`: `CHECK (status::text = ANY (ARRAY['pending'::character varying, 'sent'::character varying, 'failed'::character varying]::text[]))`

#### Indexes (4)
- `customer_email_outbox_pkey` [PK]: `CREATE UNIQUE INDEX customer_email_outbox_pkey ON public.customer_email_outbox USING btree (id)`
- `idx_customer_email_outbox_dispatch`: `CREATE INDEX idx_customer_email_outbox_dispatch ON public.customer_email_outbox USING btree (status, next_attempt_at, created_at) WHERE ((status)::text = 'pending'::text)`
- `idx_fk_customer_email_outbox_notification_id`: `CREATE INDEX idx_fk_customer_email_outbox_notification_id ON public.customer_email_outbox USING btree (notification_id)`
- `uq_customer_email_outbox_event_key` [UNIQUE]: `CREATE UNIQUE INDEX uq_customer_email_outbox_event_key ON public.customer_email_outbox USING btree (customer_id, event_key) WHERE (event_key IS NOT NULL)`

<a id="table-notification_delivery_logs"></a>
### `notification_delivery_logs`

- **Purpose:** SMTP/Mailpit delivery attempt ledger capturing transport responses, latency, and sanitized error messages.
- **Application Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`999` rows · `248 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** [`user_notifications`](#table-user_notifications)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `notification_id` | `uuid` | NO | — |
| `channel` | `character varying(16)` | NO | — |
| `status` | `character varying(16)` | NO | — |
| `error_message` | `text` | YES | — |
| `created_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `notification_id` → [`user_notifications`](#table-user_notifications).`id` (`ON UPDATE NO ACTION`, `ON DELETE CASCADE`, `notification_delivery_logs_notification_id_fkey`)

#### Unique, Check & Exclusion Constraints (2)
- **CHECK** `notification_delivery_logs_channel_check`: `CHECK (channel::text = ANY (ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying]::text[]))`
- **CHECK** `notification_delivery_logs_status_check`: `CHECK (status::text = ANY (ARRAY['queued'::character varying, 'sent'::character varying, 'failed'::character varying]::text[]))`

#### Indexes (2)
- `idx_fk_notification_delivery_logs_notification_id`: `CREATE INDEX idx_fk_notification_delivery_logs_notification_id ON public.notification_delivery_logs USING btree (notification_id)`
- `notification_delivery_logs_pkey` [PK]: `CREATE UNIQUE INDEX notification_delivery_logs_pkey ON public.notification_delivery_logs USING btree (id)`

---

## Domain: Platform Settings, Dynamic Pricing Config & Migrations

> **Application Functionality:** Platform Configuration, Dynamic Pricing Rules & Schema Tracking · [Domain ERD](ERD_BY_MODULE/12_PLATFORM_SETTINGS_AND_MIGRATIONS.md)

<a id="table-platform_settings"></a>
### `platform_settings`

- **Purpose:** Key-value runtime configuration store initialized by SettingsService (14 defaults) and DynamicPricingService scoped rules.
- **Application Functionality:** Platform Configuration, Dynamic Pricing Rules & Schema Tracking
- **TypeORM Entity Mapping:** [`PlatformSetting`](../../backend/src/settings/entities/platform-setting.entity.ts)
- **Live Snapshot:** ~`15` rows · `88 KB` total relation size
- **Primary Key:** `PRIMARY KEY (key)`
- **Related Tables:** [`users`](#table-users)

#### Columns (6)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `key` | `character varying(100)` | NO | — |
| `value` | `text` | NO | — |
| `category` | `character varying(50)` | NO | `'general'::character varying` |
| `description` | `text` | YES | — |
| `updated_by` | `uuid` | YES | — |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

#### Outbound Foreign Keys (1)
- `updated_by` → [`users`](#table-users).`id` (`ON UPDATE NO ACTION`, `ON DELETE SET NULL`, `platform_settings_updated_by_fkey`)

#### Indexes (2)
- `idx_fk_platform_settings_updated_by`: `CREATE INDEX idx_fk_platform_settings_updated_by ON public.platform_settings USING btree (updated_by)`
- `platform_settings_pkey` [PK]: `CREATE UNIQUE INDEX platform_settings_pkey ON public.platform_settings USING btree (key)`

<a id="table-typeorm_migrations"></a>
### `typeorm_migrations`

- **Purpose:** TypeORM schema migration ledger recording timestamps and names of all executed migrations.
- **Application Functionality:** Platform Configuration, Dynamic Pricing Rules & Schema Tracking
- **TypeORM Entity Mapping:** Parameterized TypeORM `DataSource` SQL queries (no standalone `.entity.ts` class)
- **Live Snapshot:** ~`27` rows · `32 KB` total relation size
- **Primary Key:** `PRIMARY KEY (id)`
- **Related Tables:** None (standalone table)

#### Columns (3)

| Column Name | Data Type | Nullable | Default Value |
| :--- | :--- | :---: | :--- |
| `id` | `integer` | NO | `nextval('typeorm_migrations_id_seq'::regclass)` |
| `timestamp` | `bigint` | NO | — |
| `name` | `character varying` | NO | — |

#### Indexes (1)
- `PK_bb2f075707dd300ba86d0208923` [PK]: `CREATE UNIQUE INDEX "PK_bb2f075707dd300ba86d0208923" ON public.typeorm_migrations USING btree (id)`
