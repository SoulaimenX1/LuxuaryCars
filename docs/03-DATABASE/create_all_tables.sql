-- =====================================================================
-- LUXUAR — Complete PostgreSQL 15+ Schema DDL
-- Generated directly from live PostgreSQL catalog (luxury_car_rental)
-- Tables: 92 | Columns: 1188 | Enums: 21 | Constraints: 589
-- Indexes: 426 | Sequences: 14 | Functions: 7 | Triggers: 17
-- Views: 0 | Applied Migrations: 27
-- =====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS btree_gist; -- v1.7
CREATE EXTENSION IF NOT EXISTS citext; -- v1.6

-- 2. ENUMERATED TYPES (21)
CREATE TYPE account_status AS ENUM ('invited', 'active', 'suspended');
CREATE TYPE charge_type AS ENUM ('late_return', 'fuel', 'mileage', 'damage', 'cleaning', 'other');
CREATE TYPE condition_rating AS ENUM ('excellent', 'good', 'fair', 'damaged');
CREATE TYPE damage_severity AS ENUM ('minor', 'moderate', 'major');
CREATE TYPE deposit_status AS ENUM ('pending', 'held', 'released', 'partially_retained', 'retained');
CREATE TYPE document_status AS ENUM ('draft', 'issued', 'signed', 'archived', 'void');
CREATE TYPE document_type AS ENUM ('contract', 'invoice', 'inspection_report', 'other', 'receipt', 'credit_note', 'deposit_receipt', 'handover_report', 'return_report', 'amendment');
CREATE TYPE fuel_type AS ENUM ('petrol', 'diesel', 'hybrid', 'plug_in_hybrid', 'electric');
CREATE TYPE inspection_type AS ENUM ('handover', 'return');
CREATE TYPE invoice_status AS ENUM ('draft', 'issued', 'paid', 'void');
CREATE TYPE media_type AS ENUM ('image', 'video');
CREATE TYPE notification_type AS ENUM ('new_vehicle', 'special_edition', 'limited_edition', 'general');
CREATE TYPE payment_method AS ENUM ('cash', 'card', 'bank_transfer', 'manual_agency_demo', 'manual_agency');
CREATE TYPE payment_type AS ENUM ('rental_payment', 'deposit_payment', 'deposit_refund', 'charge_payment', 'refund');
CREATE TYPE rental_status AS ENUM ('active', 'returned', 'closed');
CREATE TYPE reservation_status AS ENUM ('pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'converted', 'no_show', 'awaiting_payment', 'cancelled_unpaid', 'active_rental', 'completed', 'overdue', 'returned');
CREATE TYPE token_type AS ENUM ('password_reset', 'email_verification');
CREATE TYPE transmission_type AS ENUM ('automatic', 'manual', 'semi_automatic');
CREATE TYPE unavailability_reason AS ENUM ('maintenance', 'repair', 'inspection', 'other');
CREATE TYPE user_role AS ENUM ('customer', 'staff', 'admin');
CREATE TYPE vehicle_status AS ENUM ('active', 'maintenance', 'retired', 'inactive');

-- 3. TABLES, CONSTRAINTS & INDEXES (92, dependency-ordered)
-- [Vehicles, Brands, Categories, Models & Media] brands
CREATE TABLE IF NOT EXISTS brands (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name character varying(80) NOT NULL,
  logo_url character varying,
  CONSTRAINT brands_pkey PRIMARY KEY (id),
  CONSTRAINT brands_name_key UNIQUE (name)
);

-- [Vehicles, Brands, Categories, Models & Media] categories
CREATE TABLE IF NOT EXISTS categories (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name character varying(80) NOT NULL,
  description text,
  CONSTRAINT categories_pkey PRIMARY KEY (id),
  CONSTRAINT categories_name_key UNIQUE (name)
);

-- [Reservations, Check-In Credentials, Quotes & Extras] premium_extras
CREATE TABLE IF NOT EXISTS premium_extras (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  code character varying(40) NOT NULL,
  name character varying(100) NOT NULL,
  description character varying(500),
  category character varying(20) NOT NULL,
  pricing character varying(10) NOT NULL,
  amount numeric(10,2) NOT NULL,
  enabled boolean DEFAULT true NOT NULL,
  CONSTRAINT premium_extras_pkey PRIMARY KEY (id),
  CONSTRAINT premium_extras_code_key UNIQUE (code),
  CONSTRAINT premium_extras_amount_check CHECK (amount >= 0::numeric),
  CONSTRAINT premium_extras_category_check CHECK (category::text = ANY (ARRAY['equipment'::character varying, 'driver'::character varying, 'protection'::character varying]::text[])),
  CONSTRAINT premium_extras_pricing_check CHECK (pricing::text = ANY (ARRAY['daily'::character varying, 'once'::character varying]::text[]))
);

-- [Reservations, Check-In Credentials, Quotes & Extras] premium_promotions
CREATE TABLE IF NOT EXISTS premium_promotions (
  code character varying(30) NOT NULL,
  percentage smallint NOT NULL,
  starts_at timestamp with time zone NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  max_uses integer,
  uses integer DEFAULT 0 NOT NULL,
  enabled boolean DEFAULT true NOT NULL,
  CONSTRAINT premium_promotions_pkey PRIMARY KEY (code),
  CONSTRAINT chk_promotion_dates CHECK (expires_at > starts_at),
  CONSTRAINT premium_promotions_max_uses_check CHECK (max_uses > 0),
  CONSTRAINT premium_promotions_percentage_check CHECK (percentage >= 1 AND percentage <= 50),
  CONSTRAINT premium_promotions_uses_check CHECK (uses >= 0)
);

-- [Rentals, Handover Inspections & Extensions] rental_fee_policy
CREATE TABLE IF NOT EXISTS rental_fee_policy (
  id smallint NOT NULL,
  late_fee_per_day numeric(10,2) DEFAULT 0 NOT NULL,
  fuel_fee_per_percent numeric(10,2) DEFAULT 0 NOT NULL,
  mileage_allowance_per_day integer DEFAULT 200 NOT NULL,
  excess_mileage_fee numeric(10,2) DEFAULT 0 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT rental_fee_policy_pkey PRIMARY KEY (id),
  CONSTRAINT rental_fee_policy_excess_mileage_fee_check CHECK (excess_mileage_fee >= 0::numeric),
  CONSTRAINT rental_fee_policy_fuel_fee_per_percent_check CHECK (fuel_fee_per_percent >= 0::numeric),
  CONSTRAINT rental_fee_policy_id_check CHECK (id = 1),
  CONSTRAINT rental_fee_policy_late_fee_per_day_check CHECK (late_fee_per_day >= 0::numeric),
  CONSTRAINT rental_fee_policy_mileage_allowance_per_day_check CHECK (mileage_allowance_per_day >= 0)
);

-- [Rental Locations, Service Zones, Dispatch & Delays] rental_locations
CREATE TABLE IF NOT EXISTS rental_locations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  code character varying(50) NOT NULL,
  name character varying(120) NOT NULL,
  category character varying(18) NOT NULL,
  city character varying(100) NOT NULL,
  country character varying(100) NOT NULL,
  address character varying(250) NOT NULL,
  pickup_fee numeric(10,2) DEFAULT 0 NOT NULL,
  dropoff_fee numeric(10,2) DEFAULT 0 NOT NULL,
  one_way_fee numeric(10,2) DEFAULT 0 NOT NULL,
  can_pickup boolean DEFAULT true NOT NULL,
  can_dropoff boolean DEFAULT true NOT NULL,
  enabled boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  timezone character varying(64) DEFAULT 'Europe/Paris'::character varying NOT NULL,
  opens_at time without time zone DEFAULT '09:00:00'::time without time zone NOT NULL,
  closes_at time without time zone DEFAULT '18:00:00'::time without time zone NOT NULL,
  turnaround_minutes integer DEFAULT 0 NOT NULL,
  country_code character(2),
  kind character varying(24) DEFAULT 'APPROVED_POINT'::character varying,
  latitude numeric(9,6),
  longitude numeric(9,6),
  instructions text,
  CONSTRAINT rental_locations_pkey PRIMARY KEY (id),
  CONSTRAINT rental_locations_code_key UNIQUE (code),
  CONSTRAINT chk_location_hours CHECK (closes_at > opens_at),
  CONSTRAINT chk_location_turnaround CHECK (turnaround_minutes >= 0),
  CONSTRAINT chk_rental_locations_country_code CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text),
  CONSTRAINT chk_rental_locations_kind CHECK (kind::text = ANY (ARRAY['AGENCY'::character varying, 'SHOWROOM'::character varying, 'APPROVED_POINT'::character varying, 'AIRPORT'::character varying, 'HOTEL'::character varying, 'PARKING'::character varying, 'CUSTOMER_ADDRESS'::character varying]::text[])),
  CONSTRAINT rental_locations_category_check CHECK (category::text = ANY (ARRAY['showroom'::character varying, 'airport'::character varying, 'hotel'::character varying, 'city_center'::character varying, 'custom'::character varying]::text[])),
  CONSTRAINT rental_locations_dropoff_fee_check CHECK (dropoff_fee >= 0::numeric),
  CONSTRAINT rental_locations_one_way_fee_check CHECK (one_way_fee >= 0::numeric),
  CONSTRAINT rental_locations_pickup_fee_check CHECK (pickup_fee >= 0::numeric)
);
CREATE INDEX idx_rental_locations_public ON public.rental_locations USING btree (enabled, city, category);

-- [Rental Locations, Service Zones, Dispatch & Delays] service_zones
CREATE TABLE IF NOT EXISTS service_zones (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  code character varying(50) NOT NULL,
  name character varying(120) NOT NULL,
  country_code character(2) NOT NULL,
  active boolean DEFAULT false NOT NULL,
  address_service_enabled boolean DEFAULT false NOT NULL,
  cities jsonb DEFAULT '[]'::jsonb NOT NULL,
  timezone character varying(50) DEFAULT 'Europe/Budapest'::character varying NOT NULL,
  opens_at time without time zone DEFAULT '09:00:00'::time without time zone NOT NULL,
  closes_at time without time zone DEFAULT '18:00:00'::time without time zone NOT NULL,
  lead_time_minutes integer DEFAULT 0 NOT NULL,
  cutoff_time time without time zone,
  after_hours_allowed boolean DEFAULT false NOT NULL,
  holiday_exceptions jsonb DEFAULT '[]'::jsonb NOT NULL,
  fleet_restrictions jsonb DEFAULT '{}'::jsonb NOT NULL,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT service_zones_pkey PRIMARY KEY (id),
  CONSTRAINT service_zones_code_key UNIQUE (code),
  CONSTRAINT chk_service_zones_hours CHECK (closes_at > opens_at),
  CONSTRAINT service_zones_country_code_check CHECK (country_code ~ '^[A-Z]{2}$'::text),
  CONSTRAINT service_zones_lead_time_minutes_check CHECK (lead_time_minutes >= 0)
);

-- [Platform Settings, Dynamic Pricing Config & Migrations] typeorm_migrations
CREATE TABLE IF NOT EXISTS typeorm_migrations (
  id integer DEFAULT nextval('typeorm_migrations_id_seq'::regclass) NOT NULL,
  timestamp bigint NOT NULL,
  name character varying NOT NULL,
  CONSTRAINT "PK_bb2f075707dd300ba86d0208923" PRIMARY KEY (id)
);

-- [Authentication, Users & Customer Profiles] users
CREATE TABLE IF NOT EXISTS users (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  email citext NOT NULL,
  password_hash text,
  role user_role DEFAULT 'customer'::user_role NOT NULL,
  status account_status DEFAULT 'active'::account_status NOT NULL,
  first_name character varying(100) NOT NULL,
  last_name character varying(100) NOT NULL,
  phone character varying(30),
  email_verified_at timestamp with time zone,
  last_login_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  mfa_enrolled boolean DEFAULT false NOT NULL,
  mfa_required boolean DEFAULT false NOT NULL,
  mfa_recovery_regenerated_at timestamp with time zone,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT chk_users_password CHECK (status = 'invited'::account_status OR password_hash IS NOT NULL)
);
CREATE INDEX idx_users_mfa_enrolled ON public.users USING btree (mfa_enrolled) WHERE (role = ANY (ARRAY['admin'::user_role, 'staff'::user_role]));

-- [Vehicle Availability, Unavailability Blocks & Maintenance] vehicle_unavailability_audit
CREATE TABLE IF NOT EXISTS vehicle_unavailability_audit (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  unavailability_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  starts_at timestamp with time zone NOT NULL,
  ends_at timestamp with time zone NOT NULL,
  reason unavailability_reason NOT NULL,
  notes text,
  created_by uuid,
  created_at timestamp with time zone,
  released_at timestamp with time zone DEFAULT now() NOT NULL,
  released_by uuid,
  release_reason text,
  CONSTRAINT vehicle_unavailability_audit_pkey PRIMARY KEY (id)
);
CREATE INDEX idx_unavail_audit_released_at ON public.vehicle_unavailability_audit USING btree (released_at DESC);
CREATE INDEX idx_unavail_audit_vehicle ON public.vehicle_unavailability_audit USING btree (vehicle_id, starts_at);
CREATE UNIQUE INDEX uq_unavail_audit_unavailability ON public.vehicle_unavailability_audit USING btree (unavailability_id);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] admin_mfa_elevations
CREATE TABLE IF NOT EXISTS admin_mfa_elevations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  method character varying(32) NOT NULL,
  credential_id text,
  granted_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  revoked_at timestamp with time zone,
  revoked_reason character varying(64),
  ip_address inet,
  user_agent text,
  last_activity_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_mfa_elevations_pkey PRIMARY KEY (id),
  CONSTRAINT admin_mfa_elevations_method_check CHECK (method::text = ANY (ARRAY['webauthn'::character varying, 'recovery_code'::character varying]::text[])),
  CONSTRAINT chk_admin_mfa_elevations_max_ttl CHECK (expires_at <= (granted_at + '00:30:00'::interval)),
  CONSTRAINT admin_mfa_elevations_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_admin_mfa_elevations_active ON public.admin_mfa_elevations USING btree (user_id, session_id, expires_at DESC) WHERE (revoked_at IS NULL);
CREATE INDEX idx_admin_mfa_elevations_activity ON public.admin_mfa_elevations USING btree (user_id, session_id, last_activity_at DESC) WHERE (revoked_at IS NULL);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] admin_security_enrollments
CREATE TABLE IF NOT EXISTS admin_security_enrollments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  token_hash text NOT NULL,
  issued_by uuid,
  verification_note text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  used_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_security_enrollments_pkey PRIMARY KEY (id),
  CONSTRAINT admin_security_enrollments_token_hash_key UNIQUE (token_hash),
  CONSTRAINT admin_security_enrollments_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT admin_security_enrollments_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_admin_security_enrollments_user_active ON public.admin_security_enrollments USING btree (user_id, expires_at DESC) WHERE (used_at IS NULL);
CREATE INDEX idx_fk_admin_security_enrollments_issued_by ON public.admin_security_enrollments USING btree (issued_by);

-- [Rental Locations, Service Zones, Dispatch & Delays] agency_staff_assignments
CREATE TABLE IF NOT EXISTS agency_staff_assignments (
  user_id uuid NOT NULL,
  agency_id uuid NOT NULL,
  assigned_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT agency_staff_assignments_pkey PRIMARY KEY (user_id, agency_id),
  CONSTRAINT agency_staff_assignments_agency_id_fkey FOREIGN KEY (agency_id) REFERENCES rental_locations(id) ON DELETE RESTRICT,
  CONSTRAINT agency_staff_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT agency_staff_assignments_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_agency_staff_assignments_agency_id ON public.agency_staff_assignments USING btree (agency_id);
CREATE INDEX idx_fk_agency_staff_assignments_assigned_by ON public.agency_staff_assignments USING btree (assigned_by);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  actor_id uuid,
  action character varying(50) NOT NULL,
  entity_type character varying(50) NOT NULL,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address inet,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT audit_logs_pkey PRIMARY KEY (id),
  CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_audit_actor ON public.audit_logs USING btree (actor_id, created_at DESC);
CREATE INDEX idx_audit_entity ON public.audit_logs USING btree (entity_type, entity_id);

-- [Authentication, Users & Customer Profiles] customer_profiles
CREATE TABLE IF NOT EXISTS customer_profiles (
  user_id uuid NOT NULL,
  date_of_birth date NOT NULL,
  address_line character varying(255),
  city character varying(100),
  postal_code character varying(20),
  country character(2),
  license_number character varying(50) NOT NULL,
  license_country character(2) NOT NULL,
  license_issued_on date NOT NULL,
  license_expires_on date NOT NULL,
  license_verified_at timestamp with time zone,
  license_verified_by uuid,
  CONSTRAINT customer_profiles_pkey PRIMARY KEY (user_id),
  CONSTRAINT uq_license UNIQUE (license_country, license_number),
  CONSTRAINT chk_license_dates CHECK (license_expires_on > license_issued_on),
  CONSTRAINT customer_profiles_license_verified_by_fkey FOREIGN KEY (license_verified_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT customer_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_customer_profiles_license_verified_by ON public.customer_profiles USING btree (license_verified_by);

-- [Reservations, Check-In Credentials, Quotes & Extras] delivery_pricing_rules
CREATE TABLE IF NOT EXISTS delivery_pricing_rules (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  zone_id uuid NOT NULL,
  service_type character varying(24) NOT NULL,
  fee_mode character varying(16) DEFAULT 'fixed'::character varying NOT NULL,
  fixed_fee numeric(10,2),
  currency character(3) DEFAULT 'EUR'::bpchar NOT NULL,
  minimum_fee numeric(10,2),
  modifiers jsonb DEFAULT '{}'::jsonb NOT NULL,
  status character varying(12) DEFAULT 'draft'::character varying NOT NULL,
  effective_from timestamp with time zone,
  effective_to timestamp with time zone,
  notes character varying(500),
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT delivery_pricing_rules_pkey PRIMARY KEY (id),
  CONSTRAINT chk_delivery_pricing_window CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to > effective_from),
  CONSTRAINT delivery_pricing_rules_fee_mode_check CHECK (fee_mode::text = ANY (ARRAY['fixed'::character varying, 'formula'::character varying]::text[])),
  CONSTRAINT delivery_pricing_rules_fixed_fee_check CHECK (fixed_fee >= 0::numeric),
  CONSTRAINT delivery_pricing_rules_minimum_fee_check CHECK (minimum_fee >= 0::numeric),
  CONSTRAINT delivery_pricing_rules_service_type_check CHECK (service_type::text = ANY (ARRAY['door_pickup'::character varying, 'door_dropoff'::character varying, 'reposition'::character varying]::text[])),
  CONSTRAINT delivery_pricing_rules_status_check CHECK (status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'retired'::character varying]::text[])),
  CONSTRAINT delivery_pricing_rules_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT delivery_pricing_rules_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES service_zones(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_delivery_pricing_rules_created_by ON public.delivery_pricing_rules USING btree (created_by);
CREATE UNIQUE INDEX uq_delivery_pricing_active ON public.delivery_pricing_rules USING btree (zone_id, service_type) WHERE ((status)::text = 'active'::text);

-- [Authentication, Users & Customer Profiles] driver_profiles
CREATE TABLE IF NOT EXISTS driver_profiles (
  user_id uuid NOT NULL,
  service_country_codes jsonb DEFAULT '[]'::jsonb NOT NULL,
  vehicle_groups jsonb DEFAULT '[]'::jsonb NOT NULL,
  active boolean DEFAULT false NOT NULL,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT driver_profiles_pkey PRIMARY KEY (user_id),
  CONSTRAINT driver_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- [Rental Locations, Service Zones, Dispatch & Delays] location_hours
CREATE TABLE IF NOT EXISTS location_hours (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  location_id uuid NOT NULL,
  date date NOT NULL,
  is_closed boolean DEFAULT true NOT NULL,
  opens_at time without time zone,
  closes_at time without time zone,
  note character varying(250),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT location_hours_pkey PRIMARY KEY (id),
  CONSTRAINT uq_location_hours UNIQUE (location_id, date),
  CONSTRAINT chk_location_hours_open CHECK (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL),
  CONSTRAINT location_hours_location_id_fkey FOREIGN KEY (location_id) REFERENCES rental_locations(id) ON DELETE CASCADE
);
CREATE INDEX idx_location_hours_date ON public.location_hours USING btree (date);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] mfa_recovery_codes
CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  code_hash character varying(255) NOT NULL,
  used_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  revoked_at timestamp with time zone,
  CONSTRAINT mfa_recovery_codes_pkey PRIMARY KEY (id),
  CONSTRAINT mfa_recovery_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_mfa_recovery_codes_user_active ON public.mfa_recovery_codes USING btree (user_id) WHERE ((used_at IS NULL) AND (revoked_at IS NULL));

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] mfa_verification_attempts
CREATE TABLE IF NOT EXISTS mfa_verification_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  user_id uuid,
  ip_address inet,
  attempt_type character varying(32) NOT NULL,
  succeeded boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT mfa_verification_attempts_pkey PRIMARY KEY (id),
  CONSTRAINT mfa_verification_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_mfa_attempts_ip_type_time ON public.mfa_verification_attempts USING btree (ip_address, attempt_type, created_at DESC) WHERE (succeeded = false);
CREATE INDEX idx_mfa_attempts_user_type_time ON public.mfa_verification_attempts USING btree (user_id, attempt_type, created_at DESC) WHERE (succeeded = false);

-- [Notifications, User Inbox & Encrypted Email Outbox] notification_preferences
CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid NOT NULL,
  booking_updates boolean DEFAULT true NOT NULL,
  rental_reminders boolean DEFAULT true NOT NULL,
  fleet_news boolean DEFAULT true NOT NULL,
  email_enabled boolean DEFAULT false NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT notification_preferences_pkey PRIMARY KEY (user_id),
  CONSTRAINT notification_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- [Authentication, Users & Customer Profiles] one_time_tokens
CREATE TABLE IF NOT EXISTS one_time_tokens (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  type token_type NOT NULL,
  token_hash text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  used_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT one_time_tokens_pkey PRIMARY KEY (id),
  CONSTRAINT one_time_tokens_token_hash_key UNIQUE (token_hash),
  CONSTRAINT one_time_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_one_time_tokens_user ON public.one_time_tokens USING btree (user_id);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] passkey_credentials
CREATE TABLE IF NOT EXISTS passkey_credentials (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  credential_id text NOT NULL,
  public_key bytea NOT NULL,
  counter bigint DEFAULT 0 NOT NULL,
  device_type character varying(32) DEFAULT 'single_device'::character varying NOT NULL,
  backed_up boolean DEFAULT false NOT NULL,
  transports text[] DEFAULT '{}'::text[],
  aaguid uuid,
  device_name character varying(100),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  last_used_at timestamp with time zone,
  CONSTRAINT passkey_credentials_pkey PRIMARY KEY (id),
  CONSTRAINT passkey_credentials_credential_id_key UNIQUE (credential_id),
  CONSTRAINT passkey_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_passkey_credentials_user ON public.passkey_credentials USING btree (user_id);

-- [Platform Settings, Dynamic Pricing Config & Migrations] platform_settings
CREATE TABLE IF NOT EXISTS platform_settings (
  key character varying(100) NOT NULL,
  value text NOT NULL,
  category character varying(50) DEFAULT 'general'::character varying NOT NULL,
  description text,
  updated_by uuid,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT platform_settings_pkey PRIMARY KEY (key),
  CONSTRAINT platform_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_fk_platform_settings_updated_by ON public.platform_settings USING btree (updated_by);

-- [Authentication, Users & Customer Profiles] refresh_tokens
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  token_hash text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  revoked_at timestamp with time zone,
  ip_address inet,
  user_agent text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  session_id uuid DEFAULT gen_random_uuid() NOT NULL,
  admin_session_state character varying(40),
  CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id),
  CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash),
  CONSTRAINT chk_refresh_tokens_admin_session_state CHECK (admin_session_state IS NULL OR (admin_session_state::text = ANY (ARRAY['ADMIN_READ_ONLY'::character varying, 'ADMIN_VERIFIED'::character varying, 'ADMIN_SECURITY_SETUP_REQUIRED'::character varying]::text[]))),
  CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_refresh_tokens_session_id ON public.refresh_tokens USING btree (session_id);
CREATE INDEX idx_refresh_tokens_user ON public.refresh_tokens USING btree (user_id);

-- [Notifications, User Inbox & Encrypted Email Outbox] user_notifications
CREATE TABLE IF NOT EXISTS user_notifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  recipient_id uuid NOT NULL,
  category character varying(32) NOT NULL,
  priority character varying(12) DEFAULT 'info'::character varying NOT NULL,
  title character varying(180) NOT NULL,
  message text DEFAULT ''::text NOT NULL,
  entity_type character varying(40),
  entity_id uuid,
  action_url character varying(350),
  event_key character varying(180),
  read_at timestamp with time zone,
  archived_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  notification_type character varying(48) DEFAULT 'general'::character varying,
  audience character varying(16) DEFAULT 'user'::character varying,
  delivered_at timestamp with time zone,
  CONSTRAINT user_notifications_pkey PRIMARY KEY (id),
  CONSTRAINT uq_user_notification_event UNIQUE (recipient_id, event_key),
  CONSTRAINT chk_notification_audience CHECK (audience::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying, 'user'::character varying]::text[])),
  CONSTRAINT chk_notification_internal_url CHECK (action_url IS NULL OR "left"(action_url::text, 1) = '/'::text AND "left"(action_url::text, 2) <> '//'::text),
  CONSTRAINT user_notifications_category_check CHECK (category::text = ANY (ARRAY['reservations'::character varying, 'rentals'::character varying, 'payments'::character varying, 'security'::character varying, 'fleet'::character varying, 'general'::character varying]::text[])),
  CONSTRAINT user_notifications_priority_check CHECK (priority::text = ANY (ARRAY['info'::character varying, 'success'::character varying, 'warning'::character varying, 'critical'::character varying]::text[])),
  CONSTRAINT user_notifications_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_user_notifications_audience ON public.user_notifications USING btree (audience) WHERE (archived_at IS NULL);
CREATE INDEX idx_user_notifications_inbox ON public.user_notifications USING btree (recipient_id, created_at DESC) WHERE (archived_at IS NULL);
CREATE INDEX idx_user_notifications_type ON public.user_notifications USING btree (recipient_id, notification_type, created_at DESC) WHERE (archived_at IS NULL);
CREATE INDEX idx_user_notifications_unread ON public.user_notifications USING btree (recipient_id) WHERE ((read_at IS NULL) AND (archived_at IS NULL));

-- [Vehicles, Brands, Categories, Models & Media] vehicle_models
CREATE TABLE IF NOT EXISTS vehicle_models (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  brand_id uuid NOT NULL,
  category_id uuid NOT NULL,
  name character varying(100) NOT NULL,
  CONSTRAINT vehicle_models_pkey PRIMARY KEY (id),
  CONSTRAINT uq_model UNIQUE (brand_id, name),
  CONSTRAINT vehicle_models_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_models_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);
CREATE INDEX idx_vehicle_models_category ON public.vehicle_models USING btree (category_id);

-- [Zero-Trust MFA, Passkeys & Security Audit Logs] webauthn_challenges
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid,
  challenge text NOT NULL,
  purpose character varying(32) NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT webauthn_challenges_pkey PRIMARY KEY (id),
  CONSTRAINT webauthn_challenges_challenge_key UNIQUE (challenge),
  CONSTRAINT webauthn_challenges_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_webauthn_challenges_user_id ON public.webauthn_challenges USING btree (user_id);
CREATE INDEX idx_webauthn_challenges_expires ON public.webauthn_challenges USING btree (expires_at);
CREATE INDEX idx_webauthn_challenges_purpose_expires ON public.webauthn_challenges USING btree (purpose, expires_at);

-- [Notifications, User Inbox & Encrypted Email Outbox] customer_email_outbox
CREATE TABLE IF NOT EXISTS customer_email_outbox (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  customer_id uuid NOT NULL,
  subject character varying(200) NOT NULL,
  message text NOT NULL,
  status character varying(12) DEFAULT 'pending'::character varying NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  sent_at timestamp with time zone,
  event_key character varying(180),
  template_type character varying(40),
  recipient_email character varying(255),
  notification_id uuid,
  attempt_count integer DEFAULT 0 NOT NULL,
  max_attempts integer DEFAULT 3 NOT NULL,
  next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
  last_error text,
  locked_at timestamp with time zone,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  html_message text,
  CONSTRAINT customer_email_outbox_pkey PRIMARY KEY (id),
  CONSTRAINT customer_email_outbox_attempt_count_check CHECK (attempt_count >= 0),
  CONSTRAINT customer_email_outbox_max_attempts_check CHECK (max_attempts >= 1),
  CONSTRAINT customer_email_outbox_status_check CHECK (status::text = ANY (ARRAY['pending'::character varying, 'sent'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT customer_email_outbox_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT customer_email_outbox_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES user_notifications(id) ON DELETE SET NULL
);
CREATE INDEX idx_customer_email_outbox_dispatch ON public.customer_email_outbox USING btree (status, next_attempt_at, created_at) WHERE ((status)::text = 'pending'::text);
CREATE INDEX idx_fk_customer_email_outbox_notification_id ON public.customer_email_outbox USING btree (notification_id);
CREATE UNIQUE INDEX uq_customer_email_outbox_event_key ON public.customer_email_outbox USING btree (customer_id, event_key) WHERE (event_key IS NOT NULL);

-- [Rental Locations, Service Zones, Dispatch & Delays] driver_shifts
CREATE TABLE IF NOT EXISTS driver_shifts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  driver_id uuid NOT NULL,
  kind character varying(12) DEFAULT 'shift'::character varying NOT NULL,
  starts_at timestamp with time zone NOT NULL,
  ends_at timestamp with time zone NOT NULL,
  country_code character(2),
  capacity integer DEFAULT 1 NOT NULL,
  notes character varying(250),
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT driver_shifts_pkey PRIMARY KEY (id),
  CONSTRAINT chk_driver_shifts_window CHECK (ends_at > starts_at),
  CONSTRAINT driver_shifts_capacity_check CHECK (capacity >= 0),
  CONSTRAINT driver_shifts_country_code_check CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'::text),
  CONSTRAINT driver_shifts_kind_check CHECK (kind::text = ANY (ARRAY['shift'::character varying, 'absence'::character varying]::text[])),
  CONSTRAINT ex_driver_shifts_no_overlap EXCLUDE USING gist (driver_id WITH =, tstzrange(starts_at, ends_at) WITH &&),
  CONSTRAINT driver_shifts_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT driver_shifts_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES driver_profiles(user_id) ON DELETE CASCADE
);
CREATE INDEX idx_driver_shifts_driver_window ON public.driver_shifts USING btree (driver_id, starts_at, ends_at);
CREATE INDEX idx_fk_driver_shifts_created_by ON public.driver_shifts USING btree (created_by);

-- [Notifications, User Inbox & Encrypted Email Outbox] notification_delivery_logs
CREATE TABLE IF NOT EXISTS notification_delivery_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  notification_id uuid NOT NULL,
  channel character varying(16) NOT NULL,
  status character varying(16) NOT NULL,
  error_message text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT notification_delivery_logs_pkey PRIMARY KEY (id),
  CONSTRAINT notification_delivery_logs_channel_check CHECK (channel::text = ANY (ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying]::text[])),
  CONSTRAINT notification_delivery_logs_status_check CHECK (status::text = ANY (ARRAY['queued'::character varying, 'sent'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT notification_delivery_logs_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES user_notifications(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_notification_delivery_logs_notification_id ON public.notification_delivery_logs USING btree (notification_id);

-- [Vehicles, Brands, Categories, Models & Media] vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  model_id uuid NOT NULL,
  manufacture_year smallint NOT NULL,
  license_plate character varying(20) NOT NULL,
  vin character(17) NOT NULL,
  color character varying(40),
  transmission transmission_type NOT NULL,
  fuel_type fuel_type NOT NULL,
  seats smallint DEFAULT 2 NOT NULL,
  power_hp smallint,
  daily_price numeric(10,2) NOT NULL,
  security_deposit numeric(10,2) NOT NULL,
  mileage_km integer DEFAULT 0 NOT NULL,
  description text,
  status vehicle_status DEFAULT 'active'::vehicle_status NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  engine character varying(120),
  torque_nm integer,
  acceleration_0_100 numeric(4,1),
  top_speed_kmh smallint,
  consumption_l_100km numeric(4,1),
  is_special boolean DEFAULT false NOT NULL,
  is_limited boolean DEFAULT false NOT NULL,
  edition_size integer,
  announced_at timestamp with time zone DEFAULT now() NOT NULL,
  vehicle_value numeric(12,2) NOT NULL,
  home_location_id uuid,
  current_location_id uuid,
  CONSTRAINT vehicles_pkey PRIMARY KEY (id),
  CONSTRAINT vehicles_license_plate_key UNIQUE (license_plate),
  CONSTRAINT vehicles_vin_key UNIQUE (vin),
  CONSTRAINT vehicles_acceleration_0_100_check CHECK (acceleration_0_100 > 0::numeric),
  CONSTRAINT vehicles_consumption_l_100km_check CHECK (consumption_l_100km > 0::numeric),
  CONSTRAINT vehicles_daily_price_check CHECK (daily_price > 0::numeric),
  CONSTRAINT vehicles_edition_size_check CHECK (edition_size > 0),
  CONSTRAINT vehicles_manufacture_year_check CHECK (manufacture_year >= 1990 AND manufacture_year <= 2100),
  CONSTRAINT vehicles_mileage_km_check CHECK (mileage_km >= 0),
  CONSTRAINT vehicles_power_hp_check CHECK (power_hp > 0),
  CONSTRAINT vehicles_seats_check CHECK (seats >= 1 AND seats <= 9),
  CONSTRAINT vehicles_security_deposit_check CHECK (security_deposit >= 0::numeric),
  CONSTRAINT vehicles_top_speed_kmh_check CHECK (top_speed_kmh > 0),
  CONSTRAINT vehicles_torque_nm_check CHECK (torque_nm > 0),
  CONSTRAINT vehicles_vehicle_value_check CHECK (vehicle_value > 0::numeric),
  CONSTRAINT vehicles_current_location_id_fkey FOREIGN KEY (current_location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicles_home_location_id_fkey FOREIGN KEY (home_location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicles_model_id_fkey FOREIGN KEY (model_id) REFERENCES vehicle_models(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_vehicles_current_location_id ON public.vehicles USING btree (current_location_id);
CREATE INDEX idx_fk_vehicles_home_location_id ON public.vehicles USING btree (home_location_id);
CREATE INDEX idx_vehicles_model ON public.vehicles USING btree (model_id);
CREATE INDEX idx_vehicles_status ON public.vehicles USING btree (status);

-- [Vehicles, Brands, Categories, Models & Media] favorite_vehicles
CREATE TABLE IF NOT EXISTS favorite_vehicles (
  customer_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT favorite_vehicles_pkey PRIMARY KEY (customer_id, vehicle_id),
  CONSTRAINT favorite_vehicles_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT favorite_vehicles_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_favorite_vehicles_vehicle_id ON public.favorite_vehicles USING btree (vehicle_id);

-- [Notifications, User Inbox & Encrypted Email Outbox] notifications
CREATE TABLE IF NOT EXISTS notifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  type notification_type DEFAULT 'general'::notification_type NOT NULL,
  title character varying(160) NOT NULL,
  message text,
  vehicle_id uuid,
  is_published boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_notifications_created ON public.notifications USING btree (created_at DESC);
CREATE INDEX idx_notifications_vehicle ON public.notifications USING btree (vehicle_id);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservations
CREATE TABLE IF NOT EXISTS reservations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reservation_number character varying(20) DEFAULT ((('RES-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('reservation_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  customer_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  pickup_at timestamp with time zone NOT NULL,
  return_at timestamp with time zone NOT NULL,
  period tstzrange DEFAULT tstzrange(pickup_at, return_at, '[)'::text),
  rental_days integer NOT NULL,
  daily_price numeric(10,2) NOT NULL,
  deposit_amount numeric(10,2) NOT NULL,
  total_amount numeric(12,2) NOT NULL,
  status reservation_status DEFAULT 'pending'::reservation_status NOT NULL,
  customer_notes text,
  decided_by uuid,
  decided_at timestamp with time zone,
  decision_reason text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  extras_amount numeric(12,2) DEFAULT 0 NOT NULL,
  discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
  delivery_amount numeric(12,2) DEFAULT 0 NOT NULL,
  promotion_code character varying(30),
  archived_at timestamp with time zone,
  archived_by uuid,
  no_show_at timestamp with time zone,
  no_show_reason text,
  payment_deadline_at timestamp with time zone,
  stripe_session_id character varying(255),
  stripe_payment_intent_id character varying(255),
  stripe_refund_id character varying(255),
  payment_url text,
  paid_at timestamp with time zone,
  handover_at timestamp with time zone,
  handover_by uuid,
  handover_inspection jsonb,
  return_confirmed_at timestamp with time zone,
  return_confirmed_by uuid,
  return_inspection jsonb,
  deposit_refund_status character varying(50) DEFAULT 'none'::character varying NOT NULL,
  deposit_refunded_amount numeric(10,2) DEFAULT 0 NOT NULL,
  deposit_retained_amount numeric(10,2) DEFAULT 0 NOT NULL,
  deposit_retention_reason text,
  agency_payment_status character varying(50) DEFAULT 'none'::character varying,
  agency_payment_requested_at timestamp with time zone,
  agency_payment_agency_name character varying(150),
  agency_payment_decided_at timestamp with time zone,
  agency_payment_decided_by uuid,
  agency_payment_decision_notes text,
  is_demo_payment boolean DEFAULT false,
  manual_payment_method character varying(50),
  replacement_proposal jsonb,
  replacement_status character varying DEFAULT 'none'::character varying NOT NULL,
  original_vehicle_id uuid,
  replacement_decided_at timestamp with time zone,
  replacement_decided_by uuid,
  CONSTRAINT reservations_pkey PRIMARY KEY (id),
  CONSTRAINT reservations_reservation_number_key UNIQUE (reservation_number),
  CONSTRAINT chk_res_dates CHECK (return_at > pickup_at),
  CONSTRAINT chk_res_total CHECK (total_amount = (rental_days::numeric * daily_price + extras_amount + delivery_amount - discount_amount) AND discount_amount <= (rental_days::numeric * daily_price + extras_amount + delivery_amount)),
  CONSTRAINT reservations_daily_price_check CHECK (daily_price > 0::numeric),
  CONSTRAINT reservations_delivery_amount_check CHECK (delivery_amount >= 0::numeric),
  CONSTRAINT reservations_deposit_amount_check CHECK (deposit_amount >= 0::numeric),
  CONSTRAINT reservations_discount_amount_check CHECK (discount_amount >= 0::numeric),
  CONSTRAINT reservations_extras_amount_check CHECK (extras_amount >= 0::numeric),
  CONSTRAINT reservations_rental_days_check CHECK (rental_days > 0),
  CONSTRAINT reservations_total_amount_check CHECK (total_amount >= 0::numeric),
  CONSTRAINT ex_res_no_double_booking EXCLUDE USING gist (vehicle_id WITH =, period WITH &&) WHERE (status = ANY (ARRAY['pending'::reservation_status, 'awaiting_payment'::reservation_status, 'confirmed'::reservation_status, 'active_rental'::reservation_status, 'converted'::reservation_status])),
  CONSTRAINT reservations_archived_by_fkey FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT reservations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer_profiles(user_id),
  CONSTRAINT reservations_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT reservations_handover_by_fkey FOREIGN KEY (handover_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT reservations_return_confirmed_by_fkey FOREIGN KEY (return_confirmed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT reservations_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX idx_fk_reservations_archived_by ON public.reservations USING btree (archived_by);
CREATE INDEX idx_fk_reservations_decided_by ON public.reservations USING btree (decided_by);
CREATE INDEX idx_fk_reservations_handover_by ON public.reservations USING btree (handover_by);
CREATE INDEX idx_fk_reservations_return_confirmed_by ON public.reservations USING btree (return_confirmed_by);
CREATE INDEX idx_reservations_activation ON public.reservations USING btree (pickup_at) WHERE (status = 'confirmed'::reservation_status);
CREATE INDEX idx_reservations_agency_payment_status ON public.reservations USING btree (agency_payment_status);
CREATE INDEX idx_reservations_archived_at ON public.reservations USING btree (archived_at);
CREATE INDEX idx_reservations_customer ON public.reservations USING btree (customer_id);
CREATE INDEX idx_reservations_payment_deadline ON public.reservations USING btree (payment_deadline_at) WHERE (status = 'awaiting_payment'::reservation_status);
CREATE INDEX idx_reservations_return_due ON public.reservations USING btree (return_at) WHERE (status = ANY (ARRAY['active_rental'::reservation_status, 'overdue'::reservation_status]));
CREATE INDEX idx_reservations_status ON public.reservations USING btree (status, pickup_at);

-- [Vehicles, Brands, Categories, Models & Media] vehicle_editorial_reviews
CREATE TABLE IF NOT EXISTS vehicle_editorial_reviews (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  language character(2) DEFAULT 'en'::bpchar NOT NULL,
  headline character varying(160) NOT NULL,
  body text NOT NULL,
  verdict character varying(240),
  source character varying(60) DEFAULT 'MAISON'::character varying NOT NULL,
  sort_order smallint DEFAULT 0 NOT NULL,
  is_published boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT vehicle_editorial_reviews_pkey PRIMARY KEY (id),
  CONSTRAINT uq_editorial_review_vehicle_language UNIQUE (vehicle_id, language),
  CONSTRAINT chk_editorial_body CHECK (length(btrim(body)) > 0),
  CONSTRAINT chk_editorial_headline CHECK (length(btrim(headline::text)) > 0),
  CONSTRAINT chk_editorial_language CHECK (language ~ '^[a-z]{2}$'::text),
  CONSTRAINT vehicle_editorial_reviews_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_editorial_reviews_vehicle ON public.vehicle_editorial_reviews USING btree (vehicle_id) WHERE is_published;

-- [Vehicles, Brands, Categories, Models & Media] vehicle_images
CREATE TABLE IF NOT EXISTS vehicle_images (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  storage_path text NOT NULL,
  alt_text character varying(255),
  is_primary boolean DEFAULT false NOT NULL,
  sort_order smallint DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  media_type media_type DEFAULT 'image'::media_type NOT NULL,
  poster_path text,
  CONSTRAINT vehicle_images_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_images_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_vehicle_images_vehicle ON public.vehicle_images USING btree (vehicle_id);
CREATE UNIQUE INDEX uq_vehicle_primary_media ON public.vehicle_images USING btree (vehicle_id, media_type) WHERE is_primary;

-- [Vehicle Availability, Unavailability Blocks & Maintenance] vehicle_maintenance_logs
CREATE TABLE IF NOT EXISTS vehicle_maintenance_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  reason character varying(200) NOT NULL,
  started_at timestamp with time zone DEFAULT now() NOT NULL,
  started_by uuid,
  ended_at timestamp with time zone,
  ended_by uuid,
  repairs_confirmed boolean DEFAULT false NOT NULL,
  safety_checks_confirmed boolean DEFAULT false NOT NULL,
  notes text,
  completion_notes text,
  CONSTRAINT vehicle_maintenance_logs_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_maintenance_logs_ended_by_fkey FOREIGN KEY (ended_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT vehicle_maintenance_logs_started_by_fkey FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT vehicle_maintenance_logs_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_vehicle_maintenance_logs_ended_by ON public.vehicle_maintenance_logs USING btree (ended_by);
CREATE INDEX idx_fk_vehicle_maintenance_logs_started_by ON public.vehicle_maintenance_logs USING btree (started_by);
CREATE INDEX idx_vehicle_maintenance_vehicle_history ON public.vehicle_maintenance_logs USING btree (vehicle_id, started_at DESC);
CREATE UNIQUE INDEX uq_vehicle_maintenance_active ON public.vehicle_maintenance_logs USING btree (vehicle_id) WHERE (ended_at IS NULL);

-- [Rental Locations, Service Zones, Dispatch & Delays] vehicle_rental_locations
CREATE TABLE IF NOT EXISTS vehicle_rental_locations (
  vehicle_id uuid NOT NULL,
  location_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT vehicle_rental_locations_pkey PRIMARY KEY (vehicle_id, location_id),
  CONSTRAINT vehicle_rental_locations_location_id_fkey FOREIGN KEY (location_id) REFERENCES rental_locations(id) ON DELETE CASCADE,
  CONSTRAINT vehicle_rental_locations_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_vehicle_rental_locations_location ON public.vehicle_rental_locations USING btree (location_id);

-- [Vehicle Availability, Unavailability Blocks & Maintenance] vehicle_unavailability
CREATE TABLE IF NOT EXISTS vehicle_unavailability (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  starts_at timestamp with time zone NOT NULL,
  ends_at timestamp with time zone NOT NULL,
  period tstzrange DEFAULT tstzrange(starts_at, ends_at, '[)'::text),
  reason unavailability_reason NOT NULL,
  notes text,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT vehicle_unavailability_pkey PRIMARY KEY (id),
  CONSTRAINT chk_unavail_dates CHECK (ends_at > starts_at),
  CONSTRAINT ex_unavail_no_overlap EXCLUDE USING gist (vehicle_id WITH =, period WITH &&),
  CONSTRAINT vehicle_unavailability_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT vehicle_unavailability_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_vehicle_unavailability_created_by ON public.vehicle_unavailability USING btree (created_by);

-- [Reservations, Check-In Credentials, Quotes & Extras] delivery_quotes
CREATE TABLE IF NOT EXISTS delivery_quotes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  created_for uuid,
  vehicle_id uuid NOT NULL,
  pickup_at timestamp with time zone NOT NULL,
  return_at timestamp with time zone NOT NULL,
  zone_id uuid,
  pickup_method character varying(20) NOT NULL,
  dropoff_method character varying(20) NOT NULL,
  pickup_point jsonb NOT NULL,
  dropoff_point jsonb NOT NULL,
  breakdown jsonb NOT NULL,
  policy_version integer DEFAULT 1 NOT NULL,
  status character varying(12) DEFAULT 'issued'::character varying NOT NULL,
  calculated_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  accepted_reservation_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT delivery_quotes_pkey PRIMARY KEY (id),
  CONSTRAINT chk_delivery_quote_expiry CHECK (expires_at > calculated_at),
  CONSTRAINT chk_delivery_quote_window CHECK (return_at > pickup_at),
  CONSTRAINT delivery_quotes_dropoff_method_check CHECK (dropoff_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[])),
  CONSTRAINT delivery_quotes_pickup_method_check CHECK (pickup_method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[])),
  CONSTRAINT delivery_quotes_policy_version_check CHECK (policy_version >= 1),
  CONSTRAINT delivery_quotes_status_check CHECK (status::text = ANY (ARRAY['issued'::character varying, 'accepted'::character varying, 'expired'::character varying, 'superseded'::character varying]::text[])),
  CONSTRAINT delivery_quotes_accepted_reservation_id_fkey FOREIGN KEY (accepted_reservation_id) REFERENCES reservations(id),
  CONSTRAINT delivery_quotes_created_for_fkey FOREIGN KEY (created_for) REFERENCES users(id),
  CONSTRAINT delivery_quotes_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT delivery_quotes_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES service_zones(id)
);
CREATE INDEX idx_delivery_quotes_creator ON public.delivery_quotes USING btree (created_for, created_at DESC);
CREATE INDEX idx_delivery_quotes_status ON public.delivery_quotes USING btree (status, expires_at);
CREATE INDEX idx_fk_delivery_quotes_accepted_reservation_id ON public.delivery_quotes USING btree (accepted_reservation_id);
CREATE INDEX idx_fk_delivery_quotes_vehicle_id ON public.delivery_quotes USING btree (vehicle_id);
CREATE INDEX idx_fk_delivery_quotes_zone_id ON public.delivery_quotes USING btree (zone_id);

-- [Rentals, Handover Inspections & Extensions] rentals
CREATE TABLE IF NOT EXISTS rentals (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  contract_number character varying(20) DEFAULT ((('CTR-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('contract_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  reservation_id uuid NOT NULL,
  status rental_status DEFAULT 'active'::rental_status NOT NULL,
  started_at timestamp with time zone DEFAULT now() NOT NULL,
  expected_return_at timestamp with time zone NOT NULL,
  returned_at timestamp with time zone,
  closed_at timestamp with time zone,
  opened_by uuid NOT NULL,
  closed_by uuid,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  return_fee_policy_snapshot jsonb,
  CONSTRAINT rentals_pkey PRIMARY KEY (id),
  CONSTRAINT rentals_contract_number_key UNIQUE (contract_number),
  CONSTRAINT rentals_reservation_id_key UNIQUE (reservation_id),
  CONSTRAINT chk_rental_dates CHECK (expected_return_at > started_at),
  CONSTRAINT chk_rental_lifecycle CHECK (status = 'active'::rental_status AND returned_at IS NULL AND closed_at IS NULL OR status = 'returned'::rental_status AND returned_at IS NOT NULL AND closed_at IS NULL OR status = 'closed'::rental_status AND closed_at IS NOT NULL),
  CONSTRAINT rentals_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES users(id),
  CONSTRAINT rentals_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES users(id),
  CONSTRAINT rentals_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id)
);
CREATE INDEX idx_fk_rentals_closed_by ON public.rentals USING btree (closed_by);
CREATE INDEX idx_fk_rentals_opened_by ON public.rentals USING btree (opened_by);
CREATE INDEX idx_rentals_status ON public.rentals USING btree (status, expected_return_at);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservation_checkin_credentials
CREATE TABLE IF NOT EXISTS reservation_checkin_credentials (
  reservation_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  agency_id uuid NOT NULL,
  code_hash character(64) NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  failed_attempts smallint DEFAULT 0 NOT NULL,
  first_viewed_at timestamp with time zone,
  last_rotated_at timestamp with time zone,
  consumed_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT reservation_checkin_credentials_pkey PRIMARY KEY (reservation_id),
  CONSTRAINT reservation_checkin_credentials_failed_attempts_check CHECK (failed_attempts >= 0 AND failed_attempts <= 5),
  CONSTRAINT reservation_checkin_credentials_agency_id_fkey FOREIGN KEY (agency_id) REFERENCES rental_locations(id) ON DELETE RESTRICT,
  CONSTRAINT reservation_checkin_credentials_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT reservation_checkin_credentials_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT
);
CREATE INDEX idx_checkin_credentials_customer ON public.reservation_checkin_credentials USING btree (customer_id, expires_at);
CREATE INDEX idx_fk_reservation_checkin_credentials_agency_id ON public.reservation_checkin_credentials USING btree (agency_id);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservation_extras
CREATE TABLE IF NOT EXISTS reservation_extras (
  reservation_id uuid NOT NULL,
  extra_id uuid NOT NULL,
  name_snapshot character varying(100) NOT NULL,
  amount_snapshot numeric(10,2) NOT NULL,
  pricing_snapshot character varying(10) DEFAULT 'once'::character varying NOT NULL,
  unit_price_snapshot numeric(10,2) DEFAULT 0 NOT NULL,
  CONSTRAINT reservation_extras_pkey PRIMARY KEY (reservation_id, extra_id),
  CONSTRAINT reservation_extras_pricing_snapshot_check CHECK (pricing_snapshot::text = ANY (ARRAY['once'::character varying, 'daily'::character varying]::text[])),
  CONSTRAINT reservation_extras_unit_price_snapshot_check CHECK (unit_price_snapshot >= 0::numeric),
  CONSTRAINT reservation_extras_extra_id_fkey FOREIGN KEY (extra_id) REFERENCES premium_extras(id),
  CONSTRAINT reservation_extras_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_reservation_extras_extra_id ON public.reservation_extras USING btree (extra_id);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservation_preferences
CREATE TABLE IF NOT EXISTS reservation_preferences (
  reservation_id uuid NOT NULL,
  pickup_method character varying(15) DEFAULT 'branch'::character varying NOT NULL,
  delivery_address character varying(250),
  delivery_status character varying(15) DEFAULT 'requested'::character varying NOT NULL,
  checkin_at timestamp with time zone,
  checkin_notes character varying(500),
  pickup_location_id uuid,
  dropoff_location_id uuid,
  pickup_location_snapshot character varying(250),
  dropoff_location_snapshot character varying(250),
  pickup_address character varying(250),
  dropoff_address character varying(250),
  CONSTRAINT reservation_preferences_pkey PRIMARY KEY (reservation_id),
  CONSTRAINT chk_delivery_address CHECK (pickup_method::text <> 'hotel'::text OR NULLIF(TRIM(BOTH FROM delivery_address), ''::text) IS NOT NULL),
  CONSTRAINT reservation_preferences_delivery_status_check CHECK (delivery_status::text = ANY (ARRAY['requested'::character varying, 'accepted'::character varying, 'rejected'::character varying]::text[])),
  CONSTRAINT reservation_preferences_pickup_method_check CHECK (pickup_method::text = ANY (ARRAY['branch'::character varying, 'airport'::character varying, 'hotel'::character varying]::text[])),
  CONSTRAINT reservation_preferences_dropoff_location_id_fkey FOREIGN KEY (dropoff_location_id) REFERENCES rental_locations(id) ON DELETE SET NULL,
  CONSTRAINT reservation_preferences_pickup_location_id_fkey FOREIGN KEY (pickup_location_id) REFERENCES rental_locations(id) ON DELETE SET NULL,
  CONSTRAINT reservation_preferences_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_reservation_preferences_dropoff_location_id ON public.reservation_preferences USING btree (dropoff_location_id);
CREATE INDEX idx_fk_reservation_preferences_pickup_location_id ON public.reservation_preferences USING btree (pickup_location_id);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservation_service_points
CREATE TABLE IF NOT EXISTS reservation_service_points (
  reservation_id uuid NOT NULL,
  direction character varying(16) NOT NULL,
  method character varying(20) NOT NULL,
  location_id uuid,
  address jsonb,
  scheduled_at timestamp with time zone NOT NULL,
  local_date date NOT NULL,
  local_time time without time zone NOT NULL,
  timezone character varying(50) NOT NULL,
  meeting_instructions character varying(500),
  entry_notes text,
  canonical character varying(500) NOT NULL,
  frozen boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT reservation_service_points_pkey PRIMARY KEY (reservation_id, direction),
  CONSTRAINT chk_service_point_shape CHECK (method::text = 'APPROVED_POINT'::text AND location_id IS NOT NULL AND address IS NULL OR method::text = 'DOOR_TO_DOOR'::text AND location_id IS NULL AND address IS NOT NULL),
  CONSTRAINT reservation_service_points_direction_check CHECK (direction::text = ANY (ARRAY['pickup'::character varying, 'dropoff'::character varying]::text[])),
  CONSTRAINT reservation_service_points_method_check CHECK (method::text = ANY (ARRAY['APPROVED_POINT'::character varying, 'DOOR_TO_DOOR'::character varying]::text[])),
  CONSTRAINT reservation_service_points_location_id_fkey FOREIGN KEY (location_id) REFERENCES rental_locations(id),
  CONSTRAINT reservation_service_points_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
);
CREATE INDEX idx_service_points_location ON public.reservation_service_points USING btree (location_id);

-- [Payments, Security Deposits, Invoices & Documents] stripe_processed_events
CREATE TABLE IF NOT EXISTS stripe_processed_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  event_id character varying(255) NOT NULL,
  event_type character varying(100) NOT NULL,
  reservation_id uuid,
  payload jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT stripe_processed_events_pkey PRIMARY KEY (id),
  CONSTRAINT stripe_processed_events_event_id_key UNIQUE (event_id),
  CONSTRAINT stripe_processed_events_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE SET NULL
);
CREATE INDEX idx_fk_stripe_processed_events_reservation_id ON public.stripe_processed_events USING btree (reservation_id);

-- [Rental Locations, Service Zones, Dispatch & Delays] transport_missions
CREATE TABLE IF NOT EXISTS transport_missions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  mission_number character varying(20) DEFAULT ('TM-'::text || lpad((nextval('transport_mission_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  type character varying(16) NOT NULL,
  reservation_id uuid,
  vehicle_id uuid NOT NULL,
  origin_kind character varying(16) NOT NULL,
  origin_location_id uuid,
  origin_address jsonb,
  destination_kind character varying(16) NOT NULL,
  destination_location_id uuid,
  destination_address jsonb,
  planned_start timestamp with time zone NOT NULL,
  planned_end timestamp with time zone NOT NULL,
  assigned_driver_id uuid,
  state character varying(20) DEFAULT 'created'::character varying NOT NULL,
  issue_flags jsonb DEFAULT '[]'::jsonb NOT NULL,
  distance_km numeric(8,2),
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  revision integer DEFAULT 1 NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT transport_missions_pkey PRIMARY KEY (id),
  CONSTRAINT transport_missions_mission_number_key UNIQUE (mission_number),
  CONSTRAINT chk_missions_dest_shape CHECK (destination_kind::text = 'LOCATION'::text AND destination_location_id IS NOT NULL AND destination_address IS NULL OR destination_kind::text = 'ADDRESS'::text AND destination_location_id IS NULL AND destination_address IS NOT NULL),
  CONSTRAINT chk_missions_points_shape CHECK (origin_kind::text = 'LOCATION'::text AND origin_location_id IS NOT NULL AND origin_address IS NULL OR origin_kind::text = 'ADDRESS'::text AND origin_location_id IS NULL AND origin_address IS NOT NULL),
  CONSTRAINT chk_missions_reservation_required CHECK (reservation_id IS NOT NULL OR type::text = 'REPOSITIONING'::text),
  CONSTRAINT chk_missions_window CHECK (planned_end > planned_start),
  CONSTRAINT transport_missions_destination_kind_check CHECK (destination_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[])),
  CONSTRAINT transport_missions_distance_km_check CHECK (distance_km IS NULL OR distance_km >= 0::numeric),
  CONSTRAINT transport_missions_origin_kind_check CHECK (origin_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[])),
  CONSTRAINT transport_missions_revision_check CHECK (revision >= 1),
  CONSTRAINT transport_missions_state_check CHECK (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT transport_missions_type_check CHECK (type::text = ANY (ARRAY['DELIVERY'::character varying, 'COLLECTION'::character varying, 'REPOSITIONING'::character varying]::text[])),
  CONSTRAINT ex_missions_driver_no_overlap EXCLUDE USING gist (assigned_driver_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (assigned_driver_id IS NOT NULL AND (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[]))),
  CONSTRAINT ex_missions_vehicle_no_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(planned_start, planned_end) WITH &&) WHERE (state::text = ANY (ARRAY['created'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'paused'::character varying]::text[])),
  CONSTRAINT transport_missions_assigned_driver_id_fkey FOREIGN KEY (assigned_driver_id) REFERENCES users(id),
  CONSTRAINT transport_missions_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT transport_missions_destination_location_id_fkey FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id),
  CONSTRAINT transport_missions_origin_location_id_fkey FOREIGN KEY (origin_location_id) REFERENCES rental_locations(id),
  CONSTRAINT transport_missions_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT transport_missions_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX idx_fk_transport_missions_created_by ON public.transport_missions USING btree (created_by);
CREATE INDEX idx_fk_transport_missions_destination_location_id ON public.transport_missions USING btree (destination_location_id);
CREATE INDEX idx_fk_transport_missions_origin_location_id ON public.transport_missions USING btree (origin_location_id);
CREATE INDEX idx_missions_driver ON public.transport_missions USING btree (assigned_driver_id);
CREATE INDEX idx_missions_reservation ON public.transport_missions USING btree (reservation_id);
CREATE INDEX idx_missions_state ON public.transport_missions USING btree (state);
CREATE INDEX idx_missions_vehicle ON public.transport_missions USING btree (vehicle_id);
CREATE INDEX idx_missions_window ON public.transport_missions USING btree (planned_start, planned_end);

-- [Rental Locations, Service Zones, Dispatch & Delays] collection_requests
CREATE TABLE IF NOT EXISTS collection_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  reservation_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  mission_id uuid,
  status character varying(24) DEFAULT 'scheduled'::character varying NOT NULL,
  pickup_kind character varying(16) NOT NULL,
  pickup_location_id uuid,
  pickup_address jsonb,
  destination_location_id uuid,
  scheduled_return_at timestamp with time zone NOT NULL,
  collected_at timestamp with time zone,
  collected_by uuid,
  collection_mileage_km integer,
  collection_fuel_pct smallint,
  collection_condition condition_rating,
  collection_notes text,
  collection_photo_urls jsonb DEFAULT '[]'::jsonb NOT NULL,
  damage_detected boolean DEFAULT false NOT NULL,
  damage_notes text,
  customer_ack_at timestamp with time zone,
  delivered_at timestamp with time zone,
  completed_at timestamp with time zone,
  failure_reason character varying(40),
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT collection_requests_pkey PRIMARY KEY (id),
  CONSTRAINT chk_collection_pickup_shape CHECK (pickup_kind::text = 'LOCATION'::text AND pickup_location_id IS NOT NULL AND pickup_address IS NULL OR pickup_kind::text = 'ADDRESS'::text AND pickup_location_id IS NULL AND pickup_address IS NOT NULL),
  CONSTRAINT collection_requests_collection_fuel_pct_check CHECK (collection_fuel_pct IS NULL OR collection_fuel_pct >= 0 AND collection_fuel_pct <= 100),
  CONSTRAINT collection_requests_collection_mileage_km_check CHECK (collection_mileage_km IS NULL OR collection_mileage_km >= 0),
  CONSTRAINT collection_requests_pickup_kind_check CHECK (pickup_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying]::text[])),
  CONSTRAINT collection_requests_status_check CHECK (status::text = ANY (ARRAY['scheduled'::character varying, 'driver_assigned'::character varying, 'accepted'::character varying, 'en_route'::character varying, 'arrived'::character varying, 'collected'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT collection_requests_collected_by_fkey FOREIGN KEY (collected_by) REFERENCES users(id),
  CONSTRAINT collection_requests_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT collection_requests_destination_location_id_fkey FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id),
  CONSTRAINT collection_requests_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT collection_requests_pickup_location_id_fkey FOREIGN KEY (pickup_location_id) REFERENCES rental_locations(id),
  CONSTRAINT collection_requests_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT collection_requests_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT collection_requests_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_collection_requests_rental ON public.collection_requests USING btree (rental_id, created_at DESC);
CREATE INDEX idx_collection_requests_status ON public.collection_requests USING btree (status, scheduled_return_at);
CREATE INDEX idx_fk_collection_requests_collected_by ON public.collection_requests USING btree (collected_by);
CREATE INDEX idx_fk_collection_requests_created_by ON public.collection_requests USING btree (created_by);
CREATE INDEX idx_fk_collection_requests_destination_location_id ON public.collection_requests USING btree (destination_location_id);
CREATE INDEX idx_fk_collection_requests_mission_id ON public.collection_requests USING btree (mission_id);
CREATE INDEX idx_fk_collection_requests_pickup_location_id ON public.collection_requests USING btree (pickup_location_id);
CREATE INDEX idx_fk_collection_requests_reservation_id ON public.collection_requests USING btree (reservation_id);
CREATE INDEX idx_fk_collection_requests_vehicle_id ON public.collection_requests USING btree (vehicle_id);
CREATE UNIQUE INDEX uq_collection_request_active ON public.collection_requests USING btree (rental_id) WHERE ((status)::text <> ALL ((ARRAY['completed'::character varying, 'cancelled'::character varying, 'failed'::character varying])::text[]));

-- [Rental Locations, Service Zones, Dispatch & Delays] customer_handovers
CREATE TABLE IF NOT EXISTS customer_handovers (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reservation_id uuid NOT NULL,
  rental_id uuid,
  mission_id uuid,
  vehicle_id uuid NOT NULL,
  mode character varying(16) NOT NULL,
  status character varying(32) DEFAULT 'in_progress'::character varying NOT NULL,
  scheduled_pickup_at timestamp with time zone NOT NULL,
  late_minutes integer DEFAULT 0 NOT NULL,
  no_show_flag boolean DEFAULT false NOT NULL,
  mileage_km integer,
  fuel_level_pct smallint,
  overall_condition condition_rating,
  inspection_notes text,
  damage_detected boolean DEFAULT false NOT NULL,
  damage_notes text,
  photos jsonb DEFAULT '[]'::jsonb NOT NULL,
  inspected_by uuid,
  inspected_at timestamp with time zone,
  approval_status character varying(16) DEFAULT 'not_required'::character varying NOT NULL,
  approval_reason text,
  approved_by uuid,
  approved_at timestamp with time zone,
  signature_data text,
  signature_consent boolean DEFAULT false NOT NULL,
  signed_by uuid,
  signed_at timestamp with time zone,
  started_by uuid NOT NULL,
  started_at timestamp with time zone DEFAULT now() NOT NULL,
  activated_at timestamp with time zone,
  failure_reason character varying(40),
  failure_notes text,
  failed_by uuid,
  failed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT customer_handovers_pkey PRIMARY KEY (id),
  CONSTRAINT customer_handovers_approval_status_check CHECK (approval_status::text = ANY (ARRAY['not_required'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[])),
  CONSTRAINT customer_handovers_fuel_level_pct_check CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100),
  CONSTRAINT customer_handovers_mileage_km_check CHECK (mileage_km IS NULL OR mileage_km >= 0),
  CONSTRAINT customer_handovers_mode_check CHECK (mode::text = ANY (ARRAY['AGENCY'::character varying, 'DELIVERY'::character varying]::text[])),
  CONSTRAINT customer_handovers_status_check CHECK (status::text = ANY (ARRAY['in_progress'::character varying, 'awaiting_damage_approval'::character varying, 'awaiting_signature'::character varying, 'signed'::character varying, 'completed'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT customer_handovers_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES users(id),
  CONSTRAINT customer_handovers_failed_by_fkey FOREIGN KEY (failed_by) REFERENCES users(id),
  CONSTRAINT customer_handovers_inspected_by_fkey FOREIGN KEY (inspected_by) REFERENCES users(id),
  CONSTRAINT customer_handovers_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT customer_handovers_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT customer_handovers_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT customer_handovers_signed_by_fkey FOREIGN KEY (signed_by) REFERENCES users(id),
  CONSTRAINT customer_handovers_started_by_fkey FOREIGN KEY (started_by) REFERENCES users(id),
  CONSTRAINT customer_handovers_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX idx_customer_handovers_reservation ON public.customer_handovers USING btree (reservation_id, started_at DESC);
CREATE INDEX idx_customer_handovers_status ON public.customer_handovers USING btree (status);
CREATE INDEX idx_fk_customer_handovers_approved_by ON public.customer_handovers USING btree (approved_by);
CREATE INDEX idx_fk_customer_handovers_failed_by ON public.customer_handovers USING btree (failed_by);
CREATE INDEX idx_fk_customer_handovers_inspected_by ON public.customer_handovers USING btree (inspected_by);
CREATE INDEX idx_fk_customer_handovers_mission_id ON public.customer_handovers USING btree (mission_id);
CREATE INDEX idx_fk_customer_handovers_rental_id ON public.customer_handovers USING btree (rental_id);
CREATE INDEX idx_fk_customer_handovers_signed_by ON public.customer_handovers USING btree (signed_by);
CREATE INDEX idx_fk_customer_handovers_started_by ON public.customer_handovers USING btree (started_by);
CREATE INDEX idx_fk_customer_handovers_vehicle_id ON public.customer_handovers USING btree (vehicle_id);
CREATE UNIQUE INDEX uq_customer_handover_active ON public.customer_handovers USING btree (reservation_id) WHERE ((status)::text = ANY ((ARRAY['in_progress'::character varying, 'awaiting_damage_approval'::character varying, 'awaiting_signature'::character varying, 'signed'::character varying])::text[]));

-- [Operational Incidents & Vehicle Actions] incidents
CREATE TABLE IF NOT EXISTS incidents (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('INC-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('incident_reference_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  vehicle_id uuid NOT NULL,
  incident_type character varying(32) NOT NULL,
  severity character varying(16) DEFAULT 'moderate'::character varying NOT NULL,
  status character varying(20) DEFAULT 'reported'::character varying NOT NULL,
  rental_id uuid,
  reservation_id uuid,
  mission_id uuid,
  location_kind character varying(16) DEFAULT 'LOCATION'::character varying NOT NULL,
  location_id uuid,
  incident_address jsonb,
  description text NOT NULL,
  occurred_at timestamp with time zone NOT NULL,
  reported_by uuid NOT NULL,
  reporter_role character varying(16) NOT NULL,
  request_fingerprint character varying(120),
  decision_notes text,
  decided_by uuid,
  decided_at timestamp with time zone,
  reject_reason text,
  resolution_notes text,
  resolved_by uuid,
  resolved_at timestamp with time zone,
  closed_by uuid,
  closed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  ai_analysis jsonb,
  insurance_claim jsonb,
  CONSTRAINT incidents_pkey PRIMARY KEY (id),
  CONSTRAINT incidents_reference_key UNIQUE (reference),
  CONSTRAINT chk_incident_ref_shape CHECK (location_kind::text = 'LOCATION'::text AND location_id IS NOT NULL AND incident_address IS NULL OR location_kind::text = 'ADDRESS'::text AND location_id IS NULL AND incident_address IS NOT NULL OR location_kind::text = 'UNKNOWN'::text AND location_id IS NULL AND incident_address IS NULL),
  CONSTRAINT incidents_incident_type_check CHECK (incident_type::text = ANY (ARRAY['vehicle_damage'::character varying, 'traffic_accident'::character varying, 'mechanical_breakdown'::character varying, 'theft_or_loss'::character varying, 'missing_equipment'::character varying, 'customer_reported_problem'::character varying, 'driver_reported_problem'::character varying, 'other'::character varying]::text[])),
  CONSTRAINT incidents_location_kind_check CHECK (location_kind::text = ANY (ARRAY['LOCATION'::character varying, 'ADDRESS'::character varying, 'UNKNOWN'::character varying]::text[])),
  CONSTRAINT incidents_reporter_role_check CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[])),
  CONSTRAINT incidents_severity_check CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[])),
  CONSTRAINT incidents_status_check CHECK (status::text = ANY (ARRAY['reported'::character varying, 'under_review'::character varying, 'action_required'::character varying, 'resolved'::character varying, 'closed'::character varying, 'rejected'::character varying]::text[])),
  CONSTRAINT incidents_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES users(id),
  CONSTRAINT incidents_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT incidents_location_id_fkey FOREIGN KEY (location_id) REFERENCES rental_locations(id),
  CONSTRAINT incidents_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT incidents_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT incidents_reported_by_fkey FOREIGN KEY (reported_by) REFERENCES users(id),
  CONSTRAINT incidents_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT incidents_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES users(id),
  CONSTRAINT incidents_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_incidents_closed_by ON public.incidents USING btree (closed_by);
CREATE INDEX idx_fk_incidents_decided_by ON public.incidents USING btree (decided_by);
CREATE INDEX idx_fk_incidents_location_id ON public.incidents USING btree (location_id);
CREATE INDEX idx_fk_incidents_reservation_id ON public.incidents USING btree (reservation_id);
CREATE INDEX idx_fk_incidents_resolved_by ON public.incidents USING btree (resolved_by);
CREATE INDEX idx_incidents_mission ON public.incidents USING btree (mission_id) WHERE (mission_id IS NOT NULL);
CREATE INDEX idx_incidents_rental ON public.incidents USING btree (rental_id) WHERE (rental_id IS NOT NULL);
CREATE INDEX idx_incidents_status ON public.incidents USING btree (status, severity, created_at DESC);
CREATE INDEX idx_incidents_vehicle ON public.incidents USING btree (vehicle_id, created_at DESC);
CREATE UNIQUE INDEX uq_incident_fingerprint ON public.incidents USING btree (reported_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL);

-- [Rentals, Handover Inspections & Extensions] inspections
CREATE TABLE IF NOT EXISTS inspections (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  type inspection_type NOT NULL,
  performed_at timestamp with time zone DEFAULT now() NOT NULL,
  performed_by uuid NOT NULL,
  mileage_km integer,
  fuel_level_pct smallint,
  overall_condition condition_rating,
  notes text,
  transport_mission_id uuid,
  CONSTRAINT inspections_pkey PRIMARY KEY (id),
  CONSTRAINT uq_inspection_per_type UNIQUE (rental_id, type),
  CONSTRAINT inspections_fuel_level_pct_check CHECK (fuel_level_pct >= 0 AND fuel_level_pct <= 100),
  CONSTRAINT inspections_mileage_km_check CHECK (mileage_km >= 0),
  CONSTRAINT inspections_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES users(id),
  CONSTRAINT inspections_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE,
  CONSTRAINT inspections_transport_mission_id_fkey FOREIGN KEY (transport_mission_id) REFERENCES transport_missions(id)
);
CREATE INDEX idx_fk_inspections_performed_by ON public.inspections USING btree (performed_by);
CREATE INDEX idx_fk_inspections_transport_mission_id ON public.inspections USING btree (transport_mission_id);

-- [Payments, Security Deposits, Invoices & Documents] invoices
CREATE TABLE IF NOT EXISTS invoices (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  invoice_number character varying(20),
  rental_id uuid NOT NULL,
  status invoice_status DEFAULT 'draft'::invoice_status NOT NULL,
  currency character(3) DEFAULT 'EUR'::bpchar NOT NULL,
  subtotal numeric(12,2) NOT NULL,
  tax_rate numeric(5,2) DEFAULT 0 NOT NULL,
  tax_amount numeric(12,2) NOT NULL,
  total_amount numeric(12,2) NOT NULL,
  issued_at timestamp with time zone,
  issued_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT invoices_pkey PRIMARY KEY (id),
  CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number),
  CONSTRAINT chk_invoice_issued CHECK (status = 'draft'::invoice_status OR invoice_number IS NOT NULL AND issued_at IS NOT NULL),
  CONSTRAINT chk_invoice_total CHECK (total_amount = (subtotal + tax_amount)),
  CONSTRAINT invoices_subtotal_check CHECK (subtotal >= 0::numeric),
  CONSTRAINT invoices_tax_amount_check CHECK (tax_amount >= 0::numeric),
  CONSTRAINT invoices_tax_rate_check CHECK (tax_rate >= 0::numeric AND tax_rate <= 100::numeric),
  CONSTRAINT invoices_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT invoices_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_invoices_issued_by ON public.invoices USING btree (issued_by);
CREATE INDEX idx_invoices_rental ON public.invoices USING btree (rental_id);
CREATE UNIQUE INDEX uq_issued_invoice_per_rental ON public.invoices USING btree (rental_id) WHERE (status = 'issued'::invoice_status);

-- [Rental Locations, Service Zones, Dispatch & Delays] mission_events
CREATE TABLE IF NOT EXISTS mission_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  mission_id uuid NOT NULL,
  seq integer NOT NULL,
  from_state character varying(20),
  to_state character varying(20),
  event_type character varying(40) NOT NULL,
  actor_id uuid,
  actor_role character varying(16),
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  idempotency_key character varying(120),
  CONSTRAINT mission_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_mission_event_seq UNIQUE (mission_id, seq),
  CONSTRAINT mission_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT mission_events_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_mission_events_actor_id ON public.mission_events USING btree (actor_id);
CREATE UNIQUE INDEX uq_mission_event_idempotency ON public.mission_events USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL);

-- [Payments, Security Deposits, Invoices & Documents] payments
CREATE TABLE IF NOT EXISTS payments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid,
  type payment_type NOT NULL,
  method payment_method NOT NULL,
  amount numeric(12,2) NOT NULL,
  currency character(3) DEFAULT 'EUR'::bpchar NOT NULL,
  paid_at timestamp with time zone DEFAULT now() NOT NULL,
  reference character varying(100),
  recorded_by uuid,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  reservation_id uuid NOT NULL,
  provider character varying(20),
  is_simulated boolean DEFAULT false,
  is_demo boolean DEFAULT false,
  CONSTRAINT payments_pkey PRIMARY KEY (id),
  CONSTRAINT payments_amount_check CHECK (amount > 0::numeric),
  CONSTRAINT payments_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES users(id),
  CONSTRAINT payments_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT payments_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_payments_recorded_by ON public.payments USING btree (recorded_by);
CREATE INDEX idx_payments_paid_at ON public.payments USING btree (paid_at);
CREATE INDEX idx_payments_rental ON public.payments USING btree (rental_id);
CREATE INDEX idx_payments_reservation ON public.payments USING btree (reservation_id, paid_at DESC);
CREATE UNIQUE INDEX uq_payment_manual_reference ON public.payments USING btree (rental_id, type, reference) WHERE (reference IS NOT NULL);
CREATE UNIQUE INDEX uq_payment_manual_reference_by_reservation ON public.payments USING btree (reservation_id, type, reference) WHERE (reference IS NOT NULL);
CREATE UNIQUE INDEX uq_payments_stripe_reference ON public.payments USING btree (reference) WHERE (((provider)::text = 'stripe'::text) AND (reference IS NOT NULL));

-- [Rental Locations, Service Zones, Dispatch & Delays] relocation_requests
CREATE TABLE IF NOT EXISTS relocation_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  mission_id uuid,
  status character varying(24) DEFAULT 'requested'::character varying NOT NULL,
  origin_location_id uuid NOT NULL,
  destination_location_id uuid NOT NULL,
  requested_at timestamp with time zone NOT NULL,
  reason character varying(500) NOT NULL,
  notes text,
  pickup_at timestamp with time zone,
  pickup_by uuid,
  pickup_mileage_km integer,
  pickup_fuel_pct smallint,
  pickup_condition condition_rating,
  pickup_notes text,
  pickup_photo_urls jsonb DEFAULT '[]'::jsonb NOT NULL,
  delivered_at timestamp with time zone,
  delivered_by uuid,
  delivery_mileage_km integer,
  delivery_fuel_pct smallint,
  delivery_condition condition_rating,
  delivery_notes text,
  delivery_photo_urls jsonb DEFAULT '[]'::jsonb NOT NULL,
  completed_at timestamp with time zone,
  cancelled_at timestamp with time zone,
  failure_reason character varying(60),
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT relocation_requests_pkey PRIMARY KEY (id),
  CONSTRAINT chk_relocation_distinct_points CHECK (origin_location_id <> destination_location_id),
  CONSTRAINT relocation_requests_delivery_fuel_pct_check CHECK (delivery_fuel_pct IS NULL OR delivery_fuel_pct >= 0 AND delivery_fuel_pct <= 100),
  CONSTRAINT relocation_requests_delivery_mileage_km_check CHECK (delivery_mileage_km IS NULL OR delivery_mileage_km >= 0),
  CONSTRAINT relocation_requests_pickup_fuel_pct_check CHECK (pickup_fuel_pct IS NULL OR pickup_fuel_pct >= 0 AND pickup_fuel_pct <= 100),
  CONSTRAINT relocation_requests_pickup_mileage_km_check CHECK (pickup_mileage_km IS NULL OR pickup_mileage_km >= 0),
  CONSTRAINT relocation_requests_status_check CHECK (status::text = ANY (ARRAY['requested'::character varying, 'scheduled'::character varying, 'assigned'::character varying, 'accepted'::character varying, 'in_progress'::character varying, 'delivered'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'failed'::character varying]::text[])),
  CONSTRAINT relocation_requests_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT relocation_requests_delivered_by_fkey FOREIGN KEY (delivered_by) REFERENCES users(id),
  CONSTRAINT relocation_requests_destination_location_id_fkey FOREIGN KEY (destination_location_id) REFERENCES rental_locations(id),
  CONSTRAINT relocation_requests_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT relocation_requests_origin_location_id_fkey FOREIGN KEY (origin_location_id) REFERENCES rental_locations(id),
  CONSTRAINT relocation_requests_pickup_by_fkey FOREIGN KEY (pickup_by) REFERENCES users(id),
  CONSTRAINT relocation_requests_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_relocation_requests_created_by ON public.relocation_requests USING btree (created_by);
CREATE INDEX idx_fk_relocation_requests_delivered_by ON public.relocation_requests USING btree (delivered_by);
CREATE INDEX idx_fk_relocation_requests_destination_location_id ON public.relocation_requests USING btree (destination_location_id);
CREATE INDEX idx_fk_relocation_requests_mission_id ON public.relocation_requests USING btree (mission_id);
CREATE INDEX idx_fk_relocation_requests_origin_location_id ON public.relocation_requests USING btree (origin_location_id);
CREATE INDEX idx_fk_relocation_requests_pickup_by ON public.relocation_requests USING btree (pickup_by);
CREATE INDEX idx_relocation_requests_status ON public.relocation_requests USING btree (status, requested_at);
CREATE INDEX idx_relocation_requests_vehicle ON public.relocation_requests USING btree (vehicle_id, created_at DESC);
CREATE UNIQUE INDEX uq_relocation_request_active ON public.relocation_requests USING btree (vehicle_id) WHERE ((status)::text <> ALL ((ARRAY['completed'::character varying, 'cancelled'::character varying, 'failed'::character varying])::text[]));

-- [Rentals, Handover Inspections & Extensions] rental_extensions
CREATE TABLE IF NOT EXISTS rental_extensions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  old_return_at timestamp with time zone NOT NULL,
  new_return_at timestamp with time zone NOT NULL,
  old_total_amount numeric(12,2) NOT NULL,
  new_total_amount numeric(12,2) NOT NULL,
  additional_amount numeric(12,2) NOT NULL,
  extended_by uuid NOT NULL,
  reason character varying(500),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT rental_extensions_pkey PRIMARY KEY (id),
  CONSTRAINT chk_extension_amount CHECK (additional_amount = (new_total_amount - old_total_amount)),
  CONSTRAINT chk_extension_later CHECK (new_return_at > old_return_at),
  CONSTRAINT rental_extensions_additional_amount_check CHECK (additional_amount >= 0::numeric),
  CONSTRAINT rental_extensions_check CHECK (new_total_amount >= old_total_amount),
  CONSTRAINT rental_extensions_old_total_amount_check CHECK (old_total_amount >= 0::numeric),
  CONSTRAINT rental_extensions_extended_by_fkey FOREIGN KEY (extended_by) REFERENCES users(id),
  CONSTRAINT rental_extensions_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_rental_extensions_extended_by ON public.rental_extensions USING btree (extended_by);
CREATE INDEX idx_rental_extensions_rental ON public.rental_extensions USING btree (rental_id, created_at DESC);

-- [Reservations, Check-In Credentials, Quotes & Extras] reservation_service_point_revisions
CREATE TABLE IF NOT EXISTS reservation_service_point_revisions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reservation_id uuid NOT NULL,
  direction character varying(16) NOT NULL,
  revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  changed_by uuid,
  reason character varying(250),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT reservation_service_point_revisions_pkey PRIMARY KEY (id),
  CONSTRAINT uq_service_point_revision UNIQUE (reservation_id, direction, revision),
  CONSTRAINT fk_service_point_revision FOREIGN KEY (reservation_id, direction) REFERENCES reservation_service_points(reservation_id, direction) ON DELETE CASCADE,
  CONSTRAINT reservation_service_point_revisions_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_reservation_service_point_revisions_changed_by ON public.reservation_service_point_revisions USING btree (changed_by);

-- [Payments, Security Deposits, Invoices & Documents] security_deposits
CREATE TABLE IF NOT EXISTS security_deposits (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid,
  amount numeric(10,2) NOT NULL,
  status deposit_status DEFAULT 'pending'::deposit_status NOT NULL,
  retained_amount numeric(10,2) DEFAULT 0 NOT NULL,
  retention_reason text,
  held_at timestamp with time zone,
  released_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  reservation_id uuid NOT NULL,
  CONSTRAINT security_deposits_pkey PRIMARY KEY (id),
  CONSTRAINT security_deposits_rental_id_key UNIQUE (rental_id),
  CONSTRAINT chk_retained_le_amount CHECK (retained_amount <= amount),
  CONSTRAINT chk_retention_reason CHECK (retained_amount = 0::numeric OR retention_reason IS NOT NULL),
  CONSTRAINT security_deposits_amount_check CHECK (amount >= 0::numeric),
  CONSTRAINT security_deposits_retained_amount_check CHECK (retained_amount >= 0::numeric),
  CONSTRAINT security_deposits_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE,
  CONSTRAINT security_deposits_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX uq_security_deposit_reservation ON public.security_deposits USING btree (reservation_id);

-- [Vehicles, Brands, Categories, Models & Media] vehicle_location_events
CREATE TABLE IF NOT EXISTS vehicle_location_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  vehicle_id uuid NOT NULL,
  event_kind character varying(24) NOT NULL,
  occurred_at timestamp with time zone DEFAULT now() NOT NULL,
  from_location_id uuid,
  to_location_id uuid,
  from_address jsonb,
  to_address jsonb,
  mission_id uuid,
  reservation_id uuid,
  rental_id uuid,
  actor_id uuid,
  source character varying(16) DEFAULT 'system'::character varying NOT NULL,
  verified_at timestamp with time zone,
  note text,
  CONSTRAINT vehicle_location_events_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_location_events_event_kind_check CHECK (event_kind::text = ANY (ARRAY['reservation_pickup'::character varying, 'reservation_return'::character varying, 'mission_parked_confirmed'::character varying, 'mission_reposition'::character varying, 'admin_manual'::character varying, 'maintenance'::character varying, 'correction'::character varying]::text[])),
  CONSTRAINT vehicle_location_events_source_check CHECK (source::text = ANY (ARRAY['system'::character varying, 'driver'::character varying, 'admin'::character varying]::text[])),
  CONSTRAINT vehicle_location_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT vehicle_location_events_from_location_id_fkey FOREIGN KEY (from_location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicle_location_events_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT vehicle_location_events_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT vehicle_location_events_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT vehicle_location_events_to_location_id_fkey FOREIGN KEY (to_location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicle_location_events_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_vehicle_location_events_actor_id ON public.vehicle_location_events USING btree (actor_id);
CREATE INDEX idx_fk_vehicle_location_events_from_location_id ON public.vehicle_location_events USING btree (from_location_id);
CREATE INDEX idx_fk_vehicle_location_events_rental_id ON public.vehicle_location_events USING btree (rental_id);
CREATE INDEX idx_fk_vehicle_location_events_reservation_id ON public.vehicle_location_events USING btree (reservation_id);
CREATE INDEX idx_fk_vehicle_location_events_to_location_id ON public.vehicle_location_events USING btree (to_location_id);
CREATE INDEX idx_vehicle_location_events_mission ON public.vehicle_location_events USING btree (mission_id) WHERE (mission_id IS NOT NULL);
CREATE INDEX idx_vehicle_location_events_vehicle_time ON public.vehicle_location_events USING btree (vehicle_id, occurred_at DESC);

-- [Vehicles, Brands, Categories, Models & Media] vehicle_reviews
CREATE TABLE IF NOT EXISTS vehicle_reviews (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  customer_id uuid NOT NULL,
  rental_id uuid,
  vehicle_id uuid NOT NULL,
  rating smallint NOT NULL,
  title character varying(100) NOT NULL,
  comment character varying(1500) NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  reservation_id uuid,
  service_rating smallint,
  service_comment character varying(1500),
  CONSTRAINT vehicle_reviews_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_reviews_rental_id_key UNIQUE (rental_id),
  CONSTRAINT chk_review_service_pair CHECK ((service_rating IS NULL) = (service_comment IS NULL)),
  CONSTRAINT chk_review_service_rating CHECK (service_rating IS NULL OR service_rating >= 1 AND service_rating <= 5),
  CONSTRAINT chk_review_target CHECK (rental_id IS NOT NULL OR reservation_id IS NOT NULL),
  CONSTRAINT vehicle_reviews_rating_check CHECK (rating >= 1 AND rating <= 5),
  CONSTRAINT vehicle_reviews_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES users(id),
  CONSTRAINT vehicle_reviews_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT vehicle_reviews_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT vehicle_reviews_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX idx_reviews_customer ON public.vehicle_reviews USING btree (customer_id);
CREATE INDEX idx_reviews_vehicle ON public.vehicle_reviews USING btree (vehicle_id, created_at DESC);
CREATE UNIQUE INDEX uq_review_reservation ON public.vehicle_reviews USING btree (reservation_id) WHERE (reservation_id IS NOT NULL);

-- [Rental Locations, Service Zones, Dispatch & Delays] collection_events
CREATE TABLE IF NOT EXISTS collection_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  collection_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(40) NOT NULL,
  from_status character varying(24),
  to_status character varying(24),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT collection_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_collection_event_seq UNIQUE (collection_id, seq),
  CONSTRAINT collection_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT collection_events_collection_id_fkey FOREIGN KEY (collection_id) REFERENCES collection_requests(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_collection_events_actor_id ON public.collection_events USING btree (actor_id);

-- [Rental Locations, Service Zones, Dispatch & Delays] customer_handover_events
CREATE TABLE IF NOT EXISTS customer_handover_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  handover_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_state character varying(32),
  to_state character varying(32),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT customer_handover_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_customer_handover_event_seq UNIQUE (handover_id, seq),
  CONSTRAINT customer_handover_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT customer_handover_events_handover_id_fkey FOREIGN KEY (handover_id) REFERENCES customer_handovers(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_customer_handover_events_actor_id ON public.customer_handover_events USING btree (actor_id);

-- [Payments, Security Deposits, Invoices & Documents] documents
CREATE TABLE IF NOT EXISTS documents (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  invoice_id uuid,
  type document_type NOT NULL,
  file_name character varying(255) NOT NULL,
  storage_path text NOT NULL,
  mime_type character varying(100) DEFAULT 'application/pdf'::character varying NOT NULL,
  size_bytes integer NOT NULL,
  sha256 character(64) NOT NULL,
  generated_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  reference character varying(32),
  status document_status DEFAULT 'issued'::document_status NOT NULL,
  revision integer DEFAULT 1 NOT NULL,
  supersedes_id uuid,
  snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  signature_kind character varying(24),
  signed_by uuid,
  signed_at timestamp with time zone,
  revoked_at timestamp with time zone,
  revoked_by uuid,
  revoke_reason text,
  CONSTRAINT documents_pkey PRIMARY KEY (id),
  CONSTRAINT documents_storage_path_key UNIQUE (storage_path),
  CONSTRAINT documents_revision_check CHECK (revision > 0),
  CONSTRAINT documents_signature_kind_check CHECK (signature_kind IS NULL OR (signature_kind::text = ANY (ARRAY['handover_acknowledgement'::character varying, 'contract_acceptance'::character varying]::text[]))),
  CONSTRAINT documents_size_bytes_check CHECK (size_bytes > 0),
  CONSTRAINT documents_generated_by_fkey FOREIGN KEY (generated_by) REFERENCES users(id),
  CONSTRAINT documents_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  CONSTRAINT documents_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE,
  CONSTRAINT documents_revoked_by_fkey FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT documents_signed_by_fkey FOREIGN KEY (signed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT documents_supersedes_id_fkey FOREIGN KEY (supersedes_id) REFERENCES documents(id) ON DELETE SET NULL
);
CREATE INDEX idx_documents_rental ON public.documents USING btree (rental_id);
CREATE INDEX idx_documents_supersedes ON public.documents USING btree (supersedes_id) WHERE (supersedes_id IS NOT NULL);
CREATE INDEX idx_documents_type ON public.documents USING btree (type, created_at DESC);
CREATE INDEX idx_fk_documents_generated_by ON public.documents USING btree (generated_by);
CREATE INDEX idx_fk_documents_invoice_id ON public.documents USING btree (invoice_id);
CREATE INDEX idx_fk_documents_revoked_by ON public.documents USING btree (revoked_by);
CREATE INDEX idx_fk_documents_signed_by ON public.documents USING btree (signed_by);
CREATE UNIQUE INDEX uq_documents_reference ON public.documents USING btree (reference) WHERE (reference IS NOT NULL);

-- [Operational Incidents & Vehicle Actions] incident_damages
CREATE TABLE IF NOT EXISTS incident_damages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  incident_id uuid NOT NULL,
  vehicle_zone character varying(60) NOT NULL,
  description text NOT NULL,
  severity character varying(16) NOT NULL,
  pre_existing boolean DEFAULT false NOT NULL,
  reference_inspection_id uuid,
  repair_recommendation text,
  resolution_notes text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT incident_damages_pkey PRIMARY KEY (id),
  CONSTRAINT incident_damages_severity_check CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[])),
  CONSTRAINT incident_damages_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  CONSTRAINT incident_damages_reference_inspection_id_fkey FOREIGN KEY (reference_inspection_id) REFERENCES inspections(id),
  CONSTRAINT incident_damages_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_incident_damages_reference_inspection_id ON public.incident_damages USING btree (reference_inspection_id);
CREATE INDEX idx_fk_incident_damages_reviewed_by ON public.incident_damages USING btree (reviewed_by);
CREATE INDEX idx_incident_damages_incident ON public.incident_damages USING btree (incident_id, created_at);

-- [Operational Incidents & Vehicle Actions] incident_events
CREATE TABLE IF NOT EXISTS incident_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  incident_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(40) NOT NULL,
  from_status character varying(20),
  to_status character varying(20),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT incident_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_incident_event_seq UNIQUE (incident_id, seq),
  CONSTRAINT incident_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT incident_events_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_incident_events_actor_id ON public.incident_events USING btree (actor_id);

-- [Operational Incidents & Vehicle Actions] incident_evidence
CREATE TABLE IF NOT EXISTS incident_evidence (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  incident_id uuid NOT NULL,
  kind character varying(16) DEFAULT 'photo'::character varying NOT NULL,
  storage_path text NOT NULL,
  caption text,
  uploaded_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT incident_evidence_pkey PRIMARY KEY (id),
  CONSTRAINT incident_evidence_kind_check CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[])),
  CONSTRAINT incident_evidence_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  CONSTRAINT incident_evidence_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_incident_evidence_uploaded_by ON public.incident_evidence USING btree (uploaded_by);
CREATE INDEX idx_incident_evidence_incident ON public.incident_evidence USING btree (incident_id, created_at);

-- [Operational Incidents & Vehicle Actions] incident_vehicle_actions
CREATE TABLE IF NOT EXISTS incident_vehicle_actions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  incident_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  action character varying(32) NOT NULL,
  unavailability_id uuid,
  reason text NOT NULL,
  actor_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT incident_vehicle_actions_pkey PRIMARY KEY (id),
  CONSTRAINT incident_vehicle_actions_action_check CHECK (action::text = ANY (ARRAY['flag_inspection'::character varying, 'maintenance_required'::character varying, 'block_handover'::character varying, 'return_to_service'::character varying]::text[])),
  CONSTRAINT incident_vehicle_actions_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT incident_vehicle_actions_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT,
  CONSTRAINT incident_vehicle_actions_unavailability_id_fkey FOREIGN KEY (unavailability_id) REFERENCES vehicle_unavailability(id),
  CONSTRAINT incident_vehicle_actions_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_incident_vehicle_actions_actor_id ON public.incident_vehicle_actions USING btree (actor_id);
CREATE INDEX idx_fk_incident_vehicle_actions_unavailability_id ON public.incident_vehicle_actions USING btree (unavailability_id);
CREATE INDEX idx_fk_incident_vehicle_actions_vehicle_id ON public.incident_vehicle_actions USING btree (vehicle_id);
CREATE INDEX idx_incident_vehicle_actions_incident ON public.incident_vehicle_actions USING btree (incident_id, created_at);

-- [Rentals, Handover Inspections & Extensions] inspection_damages
CREATE TABLE IF NOT EXISTS inspection_damages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  inspection_id uuid NOT NULL,
  vehicle_zone character varying(60) NOT NULL,
  description text NOT NULL,
  severity damage_severity NOT NULL,
  estimated_repair_cost numeric(10,2),
  photo_path text,
  CONSTRAINT inspection_damages_pkey PRIMARY KEY (id),
  CONSTRAINT inspection_damages_estimated_repair_cost_check CHECK (estimated_repair_cost >= 0::numeric),
  CONSTRAINT inspection_damages_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
);
CREATE INDEX idx_damages_inspection ON public.inspection_damages USING btree (inspection_id);

-- [Rentals, Handover Inspections & Extensions] inspection_photos
CREATE TABLE IF NOT EXISTS inspection_photos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  inspection_id uuid NOT NULL,
  photo_path text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT inspection_photos_pkey PRIMARY KEY (id),
  CONSTRAINT inspection_photos_photo_path_key UNIQUE (photo_path),
  CONSTRAINT inspection_photos_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE RESTRICT
);
CREATE INDEX idx_inspection_photos_inspection ON public.inspection_photos USING btree (inspection_id, created_at);

-- [Rental Locations, Service Zones, Dispatch & Delays] operational_delays
CREATE TABLE IF NOT EXISTS operational_delays (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('DLY-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('delay_reference_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  delay_kind character varying(32) NOT NULL,
  status character varying(20) DEFAULT 'reported'::character varying NOT NULL,
  severity character varying(16) DEFAULT 'moderate'::character varying NOT NULL,
  reason_code character varying(32),
  reason text,
  rental_id uuid,
  reservation_id uuid,
  handover_id uuid,
  collection_id uuid,
  relocation_id uuid,
  mission_id uuid,
  vehicle_id uuid,
  scheduled_at timestamp with time zone,
  actual_arrival_at timestamp with time zone,
  estimated_arrival_at timestamp with time zone,
  delay_minutes integer,
  attendance_status character varying(24),
  responsible_user_id uuid,
  contact_attempts integer DEFAULT 0 NOT NULL,
  reported_by uuid NOT NULL,
  reporter_role character varying(16) NOT NULL,
  request_fingerprint character varying(140),
  resolution_notes text,
  decided_by uuid,
  decided_at timestamp with time zone,
  resolved_by uuid,
  resolved_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT operational_delays_pkey PRIMARY KEY (id),
  CONSTRAINT operational_delays_reference_key UNIQUE (reference),
  CONSTRAINT operational_delays_attendance_status_check CHECK (attendance_status::text = ANY (ARRAY['early'::character varying, 'on_time'::character varying, 'late'::character varying, 'no_show'::character varying, 'unknown'::character varying]::text[])),
  CONSTRAINT operational_delays_contact_attempts_check CHECK (contact_attempts >= 0),
  CONSTRAINT operational_delays_delay_kind_check CHECK (delay_kind::text = ANY (ARRAY['customer_handover'::character varying, 'driver_delivery'::character varying, 'driver_collection'::character varying, 'driver_relocation'::character varying, 'customer_no_show_collection'::character varying, 'operational_interruption'::character varying]::text[])),
  CONSTRAINT operational_delays_delay_minutes_check CHECK (delay_minutes IS NULL OR delay_minutes >= 0),
  CONSTRAINT operational_delays_reason_code_check CHECK (reason_code::text = ANY (ARRAY['traffic_delay'::character varying, 'mechanical_problem'::character varying, 'operational_interruption'::character varying, 'location_access_difficulty'::character varying, 'customer_unreachable'::character varying, 'late_arrival'::character varying, 'other'::character varying]::text[])),
  CONSTRAINT operational_delays_reporter_role_check CHECK (reporter_role::text = ANY (ARRAY['customer'::character varying, 'staff'::character varying, 'admin'::character varying, 'driver'::character varying]::text[])),
  CONSTRAINT operational_delays_severity_check CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying, 'critical'::character varying]::text[])),
  CONSTRAINT operational_delays_status_check CHECK (status::text = ANY (ARRAY['reported'::character varying, 'acknowledged'::character varying, 'action_pending'::character varying, 'resolved'::character varying, 'cancelled'::character varying, 'dismissed'::character varying]::text[])),
  CONSTRAINT operational_delays_collection_id_fkey FOREIGN KEY (collection_id) REFERENCES collection_requests(id),
  CONSTRAINT operational_delays_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT operational_delays_handover_id_fkey FOREIGN KEY (handover_id) REFERENCES customer_handovers(id),
  CONSTRAINT operational_delays_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT operational_delays_relocation_id_fkey FOREIGN KEY (relocation_id) REFERENCES relocation_requests(id),
  CONSTRAINT operational_delays_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT operational_delays_reported_by_fkey FOREIGN KEY (reported_by) REFERENCES users(id),
  CONSTRAINT operational_delays_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT operational_delays_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES users(id),
  CONSTRAINT operational_delays_responsible_user_id_fkey FOREIGN KEY (responsible_user_id) REFERENCES users(id),
  CONSTRAINT operational_delays_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX idx_delays_collection ON public.operational_delays USING btree (collection_id) WHERE (collection_id IS NOT NULL);
CREATE INDEX idx_delays_handover ON public.operational_delays USING btree (handover_id) WHERE (handover_id IS NOT NULL);
CREATE INDEX idx_delays_kind ON public.operational_delays USING btree (delay_kind, created_at DESC);
CREATE INDEX idx_delays_mission ON public.operational_delays USING btree (mission_id) WHERE (mission_id IS NOT NULL);
CREATE INDEX idx_delays_rental ON public.operational_delays USING btree (rental_id) WHERE (rental_id IS NOT NULL);
CREATE INDEX idx_delays_status ON public.operational_delays USING btree (status, severity, created_at DESC);
CREATE INDEX idx_fk_operational_delays_decided_by ON public.operational_delays USING btree (decided_by);
CREATE INDEX idx_fk_operational_delays_relocation_id ON public.operational_delays USING btree (relocation_id);
CREATE INDEX idx_fk_operational_delays_reservation_id ON public.operational_delays USING btree (reservation_id);
CREATE INDEX idx_fk_operational_delays_resolved_by ON public.operational_delays USING btree (resolved_by);
CREATE INDEX idx_fk_operational_delays_responsible_user_id ON public.operational_delays USING btree (responsible_user_id);
CREATE INDEX idx_fk_operational_delays_vehicle_id ON public.operational_delays USING btree (vehicle_id);
CREATE UNIQUE INDEX uq_delay_fingerprint ON public.operational_delays USING btree (reported_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL);

-- [Rental Locations, Service Zones, Dispatch & Delays] relocation_events
CREATE TABLE IF NOT EXISTS relocation_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  relocation_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(40) NOT NULL,
  from_status character varying(24),
  to_status character varying(24),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT relocation_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_relocation_event_seq UNIQUE (relocation_id, seq),
  CONSTRAINT relocation_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT relocation_events_relocation_id_fkey FOREIGN KEY (relocation_id) REFERENCES relocation_requests(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_relocation_events_actor_id ON public.relocation_events USING btree (actor_id);

-- [Rentals, Handover Inspections & Extensions] rental_extension_requests
CREATE TABLE IF NOT EXISTS rental_extension_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  requested_date character varying(10) NOT NULL,
  requested_time character varying(5),
  requested_return_at timestamp with time zone NOT NULL,
  reason character varying(500),
  status character varying(16) DEFAULT 'pending'::character varying NOT NULL,
  decided_by uuid,
  decided_at timestamp with time zone,
  decision_reason character varying(500),
  extension_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT rental_extension_requests_pkey PRIMARY KEY (id),
  CONSTRAINT chk_extension_request_status CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[])),
  CONSTRAINT rental_extension_requests_status_check CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[])),
  CONSTRAINT rental_extension_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT rental_extension_requests_extension_id_fkey FOREIGN KEY (extension_id) REFERENCES rental_extensions(id),
  CONSTRAINT rental_extension_requests_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT rental_extension_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_rental_extension_requests_decided_by ON public.rental_extension_requests USING btree (decided_by);
CREATE INDEX idx_fk_rental_extension_requests_extension_id ON public.rental_extension_requests USING btree (extension_id);
CREATE INDEX idx_fk_rental_extension_requests_requested_by ON public.rental_extension_requests USING btree (requested_by);
CREATE INDEX idx_rental_extension_requests_rental ON public.rental_extension_requests USING btree (rental_id, created_at DESC);
CREATE INDEX idx_rental_extension_requests_status ON public.rental_extension_requests USING btree (status, created_at DESC);
CREATE UNIQUE INDEX uq_rental_extension_request_pending ON public.rental_extension_requests USING btree (rental_id) WHERE ((status)::text = 'pending'::text);

-- [Vehicle Returns, Damage Inspection & Preparation] vehicle_returns
CREATE TABLE IF NOT EXISTS vehicle_returns (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('RET-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('vehicle_return_reference_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  rental_id uuid NOT NULL,
  reservation_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  scenario character varying(16) NOT NULL,
  collection_id uuid,
  collection_mission_id uuid,
  scheduled_return_at timestamp with time zone NOT NULL,
  actual_return_at timestamp with time zone,
  return_location_id uuid,
  return_address jsonb,
  responsible_employee_id uuid,
  status character varying(28) DEFAULT 'pending'::character varying NOT NULL,
  inspection_id uuid,
  condition_comparison jsonb DEFAULT '{}'::jsonb NOT NULL,
  new_damage_found boolean DEFAULT false NOT NULL,
  missing_accessories boolean DEFAULT false NOT NULL,
  missing_keys boolean DEFAULT false NOT NULL,
  fuel_discrepancy boolean DEFAULT false NOT NULL,
  mileage_discrepancy boolean DEFAULT false NOT NULL,
  is_late boolean DEFAULT false NOT NULL,
  overdue_minutes integer,
  financial_review_flag boolean DEFAULT false NOT NULL,
  delay_reference character varying(32),
  management_review boolean DEFAULT false NOT NULL,
  dispute boolean DEFAULT false NOT NULL,
  dispute_reason text,
  incident_id uuid,
  customer_tenant_present boolean DEFAULT false NOT NULL,
  customer_acknowledged boolean DEFAULT false NOT NULL,
  customer_ack_at timestamp with time zone,
  decision_notes text,
  decided_by uuid,
  decided_at timestamp with time zone,
  validated_by uuid,
  validated_at timestamp with time zone,
  closed_by uuid,
  closed_at timestamp with time zone,
  request_fingerprint character varying(160),
  awaiting_preparation boolean DEFAULT true NOT NULL,
  preparation_released_at timestamp with time zone,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT vehicle_returns_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_returns_reference_key UNIQUE (reference),
  CONSTRAINT chk_agency_return_location CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL),
  CONSTRAINT chk_return_location_shape CHECK (return_location_id IS NOT NULL OR return_address IS NOT NULL),
  CONSTRAINT chk_return_scenario_collection CHECK (scenario::text = 'AGENCY'::text AND collection_id IS NULL OR scenario::text = 'COLLECTION'::text AND collection_id IS NOT NULL),
  CONSTRAINT vehicle_returns_overdue_minutes_check CHECK (overdue_minutes IS NULL OR overdue_minutes >= 0),
  CONSTRAINT vehicle_returns_scenario_check CHECK (scenario::text = ANY (ARRAY['AGENCY'::character varying, 'COLLECTION'::character varying]::text[])),
  CONSTRAINT vehicle_returns_status_check CHECK (status::text = ANY (ARRAY['pending'::character varying, 'vehicle_received'::character varying, 'inspection_in_progress'::character varying, 'inspection_completed'::character varying, 'additional_info_required'::character varying, 'management_review'::character varying, 'disputed'::character varying, 'rejected_correction'::character varying, 'validated'::character varying, 'pending_settlement'::character varying, 'closed'::character varying]::text[])),
  CONSTRAINT vehicle_returns_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES users(id),
  CONSTRAINT vehicle_returns_collection_id_fkey FOREIGN KEY (collection_id) REFERENCES collection_requests(id),
  CONSTRAINT vehicle_returns_collection_mission_id_fkey FOREIGN KEY (collection_mission_id) REFERENCES transport_missions(id),
  CONSTRAINT vehicle_returns_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT vehicle_returns_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_returns_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT vehicle_returns_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id),
  CONSTRAINT vehicle_returns_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspections(id),
  CONSTRAINT vehicle_returns_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_returns_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_returns_responsible_employee_id_fkey FOREIGN KEY (responsible_employee_id) REFERENCES users(id),
  CONSTRAINT vehicle_returns_return_location_id_fkey FOREIGN KEY (return_location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicle_returns_validated_by_fkey FOREIGN KEY (validated_by) REFERENCES users(id),
  CONSTRAINT vehicle_returns_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_vehicle_returns_closed_by ON public.vehicle_returns USING btree (closed_by);
CREATE INDEX idx_fk_vehicle_returns_collection_mission_id ON public.vehicle_returns USING btree (collection_mission_id);
CREATE INDEX idx_fk_vehicle_returns_decided_by ON public.vehicle_returns USING btree (decided_by);
CREATE INDEX idx_fk_vehicle_returns_inspection_id ON public.vehicle_returns USING btree (inspection_id);
CREATE INDEX idx_fk_vehicle_returns_reservation_id ON public.vehicle_returns USING btree (reservation_id);
CREATE INDEX idx_fk_vehicle_returns_responsible_employee_id ON public.vehicle_returns USING btree (responsible_employee_id);
CREATE INDEX idx_fk_vehicle_returns_return_location_id ON public.vehicle_returns USING btree (return_location_id);
CREATE INDEX idx_fk_vehicle_returns_validated_by ON public.vehicle_returns USING btree (validated_by);
CREATE INDEX idx_returns_collection ON public.vehicle_returns USING btree (collection_id) WHERE (collection_id IS NOT NULL);
CREATE INDEX idx_returns_customer ON public.vehicle_returns USING btree (customer_id, created_at DESC);
CREATE INDEX idx_returns_incident ON public.vehicle_returns USING btree (incident_id) WHERE (incident_id IS NOT NULL);
CREATE INDEX idx_returns_rental ON public.vehicle_returns USING btree (rental_id, created_at DESC);
CREATE INDEX idx_returns_status ON public.vehicle_returns USING btree (status, created_at DESC);
CREATE INDEX idx_returns_vehicle ON public.vehicle_returns USING btree (vehicle_id, created_at DESC);
CREATE UNIQUE INDEX uq_return_fingerprint ON public.vehicle_returns USING btree (created_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL);
CREATE UNIQUE INDEX uq_return_once_per_rental ON public.vehicle_returns USING btree (rental_id);
CREATE UNIQUE INDEX uq_return_open_per_rental ON public.vehicle_returns USING btree (rental_id) WHERE ((status)::text <> 'closed'::text);

-- [Payments, Security Deposits, Invoices & Documents] additional_charges
CREATE TABLE IF NOT EXISTS additional_charges (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  rental_id uuid NOT NULL,
  type charge_type NOT NULL,
  description character varying(255) NOT NULL,
  amount numeric(10,2) NOT NULL,
  inspection_damage_id uuid,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT additional_charges_pkey PRIMARY KEY (id),
  CONSTRAINT additional_charges_amount_check CHECK (amount > 0::numeric),
  CONSTRAINT additional_charges_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT additional_charges_inspection_damage_id_fkey FOREIGN KEY (inspection_damage_id) REFERENCES inspection_damages(id) ON DELETE SET NULL,
  CONSTRAINT additional_charges_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE CASCADE
);
CREATE INDEX idx_charges_rental ON public.additional_charges USING btree (rental_id);
CREATE INDEX idx_fk_additional_charges_created_by ON public.additional_charges USING btree (created_by);
CREATE INDEX idx_fk_additional_charges_inspection_damage_id ON public.additional_charges USING btree (inspection_damage_id);

-- [Payments, Security Deposits, Invoices & Documents] credit_notes
CREATE TABLE IF NOT EXISTS credit_notes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('CN-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('credit_note_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  invoice_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL,
  currency character(3) DEFAULT 'EUR'::bpchar NOT NULL,
  reason text NOT NULL,
  document_id uuid,
  issued_by uuid NOT NULL,
  issued_at timestamp with time zone DEFAULT now() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT credit_notes_pkey PRIMARY KEY (id),
  CONSTRAINT credit_notes_reference_key UNIQUE (reference),
  CONSTRAINT credit_notes_amount_check CHECK (amount > 0::numeric),
  CONSTRAINT credit_notes_document_id_fkey FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL,
  CONSTRAINT credit_notes_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT,
  CONSTRAINT credit_notes_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES users(id),
  CONSTRAINT credit_notes_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT
);
CREATE INDEX idx_credit_notes_invoice ON public.credit_notes USING btree (invoice_id, issued_at DESC);
CREATE INDEX idx_credit_notes_rental ON public.credit_notes USING btree (rental_id, issued_at DESC);
CREATE INDEX idx_fk_credit_notes_document_id ON public.credit_notes USING btree (document_id);
CREATE INDEX idx_fk_credit_notes_issued_by ON public.credit_notes USING btree (issued_by);

-- [Rental Locations, Service Zones, Dispatch & Delays] delay_contact_attempts
CREATE TABLE IF NOT EXISTS delay_contact_attempts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  delay_id uuid NOT NULL,
  channel character varying(24) NOT NULL,
  outcome character varying(24) NOT NULL,
  notes text,
  attempted_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT delay_contact_attempts_pkey PRIMARY KEY (id),
  CONSTRAINT delay_contact_attempts_channel_check CHECK (channel::text = ANY (ARRAY['phone'::character varying, 'sms'::character varying, 'email'::character varying, 'app'::character varying, 'in_person'::character varying, 'other'::character varying]::text[])),
  CONSTRAINT delay_contact_attempts_outcome_check CHECK (outcome::text = ANY (ARRAY['answered'::character varying, 'no_answer'::character varying, 'voicemail'::character varying, 'message_left'::character varying, 'failed'::character varying, 'other'::character varying]::text[])),
  CONSTRAINT delay_contact_attempts_attempted_by_fkey FOREIGN KEY (attempted_by) REFERENCES users(id),
  CONSTRAINT delay_contact_attempts_delay_id_fkey FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE CASCADE
);
CREATE INDEX idx_delay_contact_attempts_delay ON public.delay_contact_attempts USING btree (delay_id, created_at);
CREATE INDEX idx_fk_delay_contact_attempts_attempted_by ON public.delay_contact_attempts USING btree (attempted_by);

-- [Rental Locations, Service Zones, Dispatch & Delays] delay_events
CREATE TABLE IF NOT EXISTS delay_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  delay_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_status character varying(20),
  to_status character varying(20),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT delay_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_delay_event_seq UNIQUE (delay_id, seq),
  CONSTRAINT delay_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT delay_events_delay_id_fkey FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_delay_events_actor_id ON public.delay_events USING btree (actor_id);

-- [Rental Locations, Service Zones, Dispatch & Delays] delay_reschedules
CREATE TABLE IF NOT EXISTS delay_reschedules (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  delay_id uuid NOT NULL,
  mission_id uuid,
  reservation_id uuid,
  original_start_at timestamp with time zone,
  original_end_at timestamp with time zone,
  proposed_start_at timestamp with time zone NOT NULL,
  proposed_end_at timestamp with time zone NOT NULL,
  driver_user_id uuid,
  reason text NOT NULL,
  request_fingerprint character varying(160) NOT NULL,
  applied boolean DEFAULT false NOT NULL,
  mission_revision integer,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT delay_reschedules_pkey PRIMARY KEY (id),
  CONSTRAINT chk_reschedule_window CHECK (proposed_end_at > proposed_start_at),
  CONSTRAINT delay_reschedules_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT delay_reschedules_delay_id_fkey FOREIGN KEY (delay_id) REFERENCES operational_delays(id) ON DELETE RESTRICT,
  CONSTRAINT delay_reschedules_driver_user_id_fkey FOREIGN KEY (driver_user_id) REFERENCES users(id),
  CONSTRAINT delay_reschedules_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT delay_reschedules_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id)
);
CREATE INDEX idx_delay_reschedules_delay ON public.delay_reschedules USING btree (delay_id, created_at);
CREATE INDEX idx_fk_delay_reschedules_created_by ON public.delay_reschedules USING btree (created_by);
CREATE INDEX idx_fk_delay_reschedules_driver_user_id ON public.delay_reschedules USING btree (driver_user_id);
CREATE INDEX idx_fk_delay_reschedules_mission_id ON public.delay_reschedules USING btree (mission_id);
CREATE INDEX idx_fk_delay_reschedules_reservation_id ON public.delay_reschedules USING btree (reservation_id);
CREATE UNIQUE INDEX uq_delay_reschedule_fingerprint ON public.delay_reschedules USING btree (delay_id, request_fingerprint);

-- [Payments, Security Deposits, Invoices & Documents] document_events
CREATE TABLE IF NOT EXISTS document_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  document_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_status character varying(24),
  to_status character varying(24),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT document_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_document_event_seq UNIQUE (document_id, seq),
  CONSTRAINT document_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT document_events_document_id_fkey FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_document_events_actor_id ON public.document_events USING btree (actor_id);

-- [Rental Locations, Service Zones, Dispatch & Delays] mission_reassignments
CREATE TABLE IF NOT EXISTS mission_reassignments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('REA-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('reassignment_reference_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  mission_id uuid NOT NULL,
  original_driver_id uuid,
  replacement_driver_id uuid NOT NULL,
  reason_code character varying(32) NOT NULL,
  reason text,
  previous_state character varying(20) NOT NULL,
  status character varying(24) DEFAULT 'requested'::character varying NOT NULL,
  custody_transferred boolean DEFAULT false NOT NULL,
  custody_evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  last_known_location_id uuid,
  incident_id uuid,
  delay_id uuid,
  replacement_mission_id uuid,
  mission_revision_before integer,
  mission_revision_after integer,
  request_fingerprint character varying(160),
  requested_by uuid NOT NULL,
  decided_by uuid,
  decided_at timestamp with time zone,
  decision_notes text,
  linked_previous_mission_id uuid,
  completed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT mission_reassignments_pkey PRIMARY KEY (id),
  CONSTRAINT mission_reassignments_reference_key UNIQUE (reference),
  CONSTRAINT chk_reassignment_not_self CHECK (original_driver_id IS NULL OR original_driver_id <> replacement_driver_id),
  CONSTRAINT mission_reassignments_reason_code_check CHECK (reason_code::text = ANY (ARRAY['driver_unavailable'::character varying, 'driver_absent_no_show'::character varying, 'driver_delay'::character varying, 'mechanical_breakdown'::character varying, 'driver_emergency'::character varying, 'mission_refusal'::character varying, 'scheduling_conflict'::character varying, 'operational_manager_decision'::character varying]::text[])),
  CONSTRAINT mission_reassignments_status_check CHECK (status::text = ANY (ARRAY['requested'::character varying, 'approved'::character varying, 'rejected'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'recovery_required'::character varying]::text[])),
  CONSTRAINT mission_reassignments_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT mission_reassignments_delay_id_fkey FOREIGN KEY (delay_id) REFERENCES operational_delays(id),
  CONSTRAINT mission_reassignments_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id),
  CONSTRAINT mission_reassignments_last_known_location_id_fkey FOREIGN KEY (last_known_location_id) REFERENCES rental_locations(id),
  CONSTRAINT mission_reassignments_linked_previous_mission_id_fkey FOREIGN KEY (linked_previous_mission_id) REFERENCES transport_missions(id),
  CONSTRAINT mission_reassignments_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES transport_missions(id),
  CONSTRAINT mission_reassignments_original_driver_id_fkey FOREIGN KEY (original_driver_id) REFERENCES users(id),
  CONSTRAINT mission_reassignments_replacement_driver_id_fkey FOREIGN KEY (replacement_driver_id) REFERENCES users(id),
  CONSTRAINT mission_reassignments_replacement_mission_id_fkey FOREIGN KEY (replacement_mission_id) REFERENCES transport_missions(id),
  CONSTRAINT mission_reassignments_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_mission_reassignments_decided_by ON public.mission_reassignments USING btree (decided_by);
CREATE INDEX idx_fk_mission_reassignments_last_known_location_id ON public.mission_reassignments USING btree (last_known_location_id);
CREATE INDEX idx_fk_mission_reassignments_linked_previous_mission_id ON public.mission_reassignments USING btree (linked_previous_mission_id);
CREATE INDEX idx_fk_mission_reassignments_replacement_mission_id ON public.mission_reassignments USING btree (replacement_mission_id);
CREATE INDEX idx_reassignments_delay ON public.mission_reassignments USING btree (delay_id) WHERE (delay_id IS NOT NULL);
CREATE INDEX idx_reassignments_incident ON public.mission_reassignments USING btree (incident_id) WHERE (incident_id IS NOT NULL);
CREATE INDEX idx_reassignments_mission ON public.mission_reassignments USING btree (mission_id, created_at DESC);
CREATE INDEX idx_reassignments_original_driver ON public.mission_reassignments USING btree (original_driver_id) WHERE (original_driver_id IS NOT NULL);
CREATE INDEX idx_reassignments_replacement_driver ON public.mission_reassignments USING btree (replacement_driver_id);
CREATE INDEX idx_reassignments_status ON public.mission_reassignments USING btree (status, created_at DESC);
CREATE UNIQUE INDEX uq_reassignment_fingerprint ON public.mission_reassignments USING btree (requested_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL);

-- [Rentals, Handover Inspections & Extensions] rental_extension_request_events
CREATE TABLE IF NOT EXISTS rental_extension_request_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  request_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  from_status character varying(16),
  to_status character varying(16) NOT NULL,
  actor_id uuid,
  message character varying(500),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT rental_extension_request_events_pkey PRIMARY KEY (id),
  CONSTRAINT rental_extension_request_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT rental_extension_request_events_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT rental_extension_request_events_request_id_fkey FOREIGN KEY (request_id) REFERENCES rental_extension_requests(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_rental_extension_request_events_actor_id ON public.rental_extension_request_events USING btree (actor_id);
CREATE INDEX idx_fk_rental_extension_request_events_rental_id ON public.rental_extension_request_events USING btree (rental_id);
CREATE INDEX idx_rental_extension_request_events_request ON public.rental_extension_request_events USING btree (request_id, created_at);

-- [Vehicle Returns, Damage Inspection & Preparation] return_damages
CREATE TABLE IF NOT EXISTS return_damages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  return_id uuid NOT NULL,
  vehicle_zone character varying(60) NOT NULL,
  description text NOT NULL,
  severity character varying(16) NOT NULL,
  pre_existing boolean DEFAULT false NOT NULL,
  reference_inspection_id uuid,
  incident_id uuid,
  incident_damage_id uuid,
  photo_path text,
  evidence jsonb DEFAULT '[]'::jsonb NOT NULL,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT return_damages_pkey PRIMARY KEY (id),
  CONSTRAINT return_damages_severity_check CHECK (severity::text = ANY (ARRAY['minor'::character varying, 'moderate'::character varying, 'major'::character varying]::text[])),
  CONSTRAINT return_damages_incident_damage_id_fkey FOREIGN KEY (incident_damage_id) REFERENCES incident_damages(id),
  CONSTRAINT return_damages_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES incidents(id),
  CONSTRAINT return_damages_reference_inspection_id_fkey FOREIGN KEY (reference_inspection_id) REFERENCES inspections(id),
  CONSTRAINT return_damages_return_id_fkey FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE,
  CONSTRAINT return_damages_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_return_damages_incident_damage_id ON public.return_damages USING btree (incident_damage_id);
CREATE INDEX idx_fk_return_damages_incident_id ON public.return_damages USING btree (incident_id);
CREATE INDEX idx_fk_return_damages_reference_inspection_id ON public.return_damages USING btree (reference_inspection_id);
CREATE INDEX idx_fk_return_damages_reviewed_by ON public.return_damages USING btree (reviewed_by);
CREATE INDEX idx_return_damages_return ON public.return_damages USING btree (return_id, created_at);

-- [Vehicle Returns, Damage Inspection & Preparation] return_events
CREATE TABLE IF NOT EXISTS return_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  return_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_status character varying(28),
  to_status character varying(28),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT return_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_return_event_seq UNIQUE (return_id, seq),
  CONSTRAINT return_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT return_events_return_id_fkey FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_return_events_actor_id ON public.return_events USING btree (actor_id);

-- [Vehicle Returns, Damage Inspection & Preparation] return_evidence
CREATE TABLE IF NOT EXISTS return_evidence (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  return_id uuid NOT NULL,
  inspection_id uuid,
  kind character varying(16) DEFAULT 'photo'::character varying NOT NULL,
  storage_path text NOT NULL,
  caption text,
  uploaded_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT return_evidence_pkey PRIMARY KEY (id),
  CONSTRAINT return_evidence_kind_check CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[])),
  CONSTRAINT return_evidence_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT return_evidence_return_id_fkey FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE,
  CONSTRAINT return_evidence_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_return_evidence_inspection_id ON public.return_evidence USING btree (inspection_id);
CREATE INDEX idx_fk_return_evidence_uploaded_by ON public.return_evidence USING btree (uploaded_by);
CREATE INDEX idx_return_evidence_return ON public.return_evidence USING btree (return_id, created_at);

-- [Vehicle Returns, Damage Inspection & Preparation] return_inspections
CREATE TABLE IF NOT EXISTS return_inspections (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  return_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  inspection_id uuid,
  mileage_km integer,
  fuel_level_pct smallint,
  exterior_condition condition_rating,
  interior_condition condition_rating,
  tires_condition condition_rating,
  glass_condition condition_rating,
  mechanical_warnings boolean DEFAULT false NOT NULL,
  mechanical_notes text,
  cleanliness condition_rating,
  accessories_ok boolean DEFAULT true NOT NULL,
  accessories_notes text,
  keys_returned boolean DEFAULT false NOT NULL,
  keys_count smallint,
  photos jsonb DEFAULT '[]'::jsonb NOT NULL,
  inspector_notes text,
  submitted_at timestamp with time zone,
  submitted_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  ai_damage_analysis jsonb,
  damage_review_status character varying DEFAULT 'pending'::character varying NOT NULL,
  damage_reviewed_by uuid,
  damage_reviewed_at timestamp with time zone,
  damage_review_notes text,
  linked_incident_id uuid,
  CONSTRAINT return_inspections_pkey PRIMARY KEY (id),
  CONSTRAINT return_inspections_return_id_key UNIQUE (return_id),
  CONSTRAINT return_inspections_fuel_level_pct_check CHECK (fuel_level_pct IS NULL OR fuel_level_pct >= 0 AND fuel_level_pct <= 100),
  CONSTRAINT return_inspections_keys_count_check CHECK (keys_count IS NULL OR keys_count >= 0),
  CONSTRAINT return_inspections_mileage_km_check CHECK (mileage_km IS NULL OR mileage_km >= 0),
  CONSTRAINT return_inspections_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspections(id),
  CONSTRAINT return_inspections_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT return_inspections_return_id_fkey FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE CASCADE,
  CONSTRAINT return_inspections_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_return_inspections_inspection_id ON public.return_inspections USING btree (inspection_id);
CREATE INDEX idx_fk_return_inspections_submitted_by ON public.return_inspections USING btree (submitted_by);
CREATE INDEX idx_return_inspections_rental ON public.return_inspections USING btree (rental_id);

-- [Payments, Security Deposits, Invoices & Documents] invoice_items
CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  invoice_id uuid NOT NULL,
  description character varying(255) NOT NULL,
  quantity numeric(10,2) NOT NULL,
  unit_price numeric(10,2) NOT NULL,
  line_total numeric(12,2) DEFAULT round((quantity * unit_price), 2),
  additional_charge_id uuid,
  CONSTRAINT invoice_items_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_items_quantity_check CHECK (quantity > 0::numeric),
  CONSTRAINT invoice_items_unit_price_check CHECK (unit_price >= 0::numeric),
  CONSTRAINT invoice_items_additional_charge_id_fkey FOREIGN KEY (additional_charge_id) REFERENCES additional_charges(id) ON DELETE SET NULL,
  CONSTRAINT invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);
CREATE INDEX idx_fk_invoice_items_additional_charge_id ON public.invoice_items USING btree (additional_charge_id);
CREATE INDEX idx_invoice_items_invoice ON public.invoice_items USING btree (invoice_id);

-- [Rental Locations, Service Zones, Dispatch & Delays] reassignment_events
CREATE TABLE IF NOT EXISTS reassignment_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reassignment_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_status character varying(24),
  to_status character varying(24),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT reassignment_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_reassignment_event_seq UNIQUE (reassignment_id, seq),
  CONSTRAINT reassignment_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT reassignment_events_reassignment_id_fkey FOREIGN KEY (reassignment_id) REFERENCES mission_reassignments(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_reassignment_events_actor_id ON public.reassignment_events USING btree (actor_id);

-- [Vehicle Returns, Damage Inspection & Preparation] vehicle_preparations
CREATE TABLE IF NOT EXISTS vehicle_preparations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  reference character varying(24) DEFAULT ((('PRP-'::text || to_char(now(), 'YYYY'::text)) || '-'::text) || lpad((nextval('vehicle_preparation_reference_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
  vehicle_id uuid NOT NULL,
  return_id uuid,
  rental_id uuid,
  reservation_id uuid,
  return_inspection_id uuid,
  preparation_unavailability_id uuid,
  status character varying(28) DEFAULT 'awaiting_preparation'::character varying NOT NULL,
  cleaning_assigned_to uuid,
  cleaning_started_at timestamp with time zone,
  cleaning_completed_at timestamp with time zone,
  cleaning_completed boolean DEFAULT false NOT NULL,
  maintenance_required boolean DEFAULT false NOT NULL,
  maintenance_completed boolean DEFAULT false NOT NULL,
  quality_checked_by uuid,
  quality_checked_at timestamp with time zone,
  quality_approved boolean DEFAULT false NOT NULL,
  quality_notes text,
  operational_ready boolean DEFAULT false NOT NULL,
  ready_at timestamp with time zone,
  reintegrated_at timestamp with time zone,
  reintegrated_by uuid,
  location_id uuid,
  final_mileage_km integer,
  final_fuel_level_pct smallint,
  block_reason text,
  request_fingerprint character varying(160),
  superseded_by_id uuid,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT vehicle_preparations_pkey PRIMARY KEY (id),
  CONSTRAINT vehicle_preparations_reference_key UNIQUE (reference),
  CONSTRAINT vehicle_preparations_final_fuel_level_pct_check CHECK (final_fuel_level_pct IS NULL OR final_fuel_level_pct >= 0 AND final_fuel_level_pct <= 100),
  CONSTRAINT vehicle_preparations_final_mileage_km_check CHECK (final_mileage_km IS NULL OR final_mileage_km >= 0),
  CONSTRAINT vehicle_preparations_status_check CHECK (status::text = ANY (ARRAY['awaiting_preparation'::character varying, 'inspection'::character varying, 'cleaning'::character varying, 'maintenance_if_required'::character varying, 'final_quality_check'::character varying, 'ready_for_service'::character varying, 'blocked'::character varying, 'requires_additional_repair'::character varying, 'failed_quality_check'::character varying, 'cancelled'::character varying]::text[])),
  CONSTRAINT vehicle_preparations_cleaning_assigned_to_fkey FOREIGN KEY (cleaning_assigned_to) REFERENCES users(id),
  CONSTRAINT vehicle_preparations_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT vehicle_preparations_location_id_fkey FOREIGN KEY (location_id) REFERENCES rental_locations(id),
  CONSTRAINT vehicle_preparations_preparation_unavailability_id_fkey FOREIGN KEY (preparation_unavailability_id) REFERENCES vehicle_unavailability(id) ON DELETE SET NULL,
  CONSTRAINT vehicle_preparations_quality_checked_by_fkey FOREIGN KEY (quality_checked_by) REFERENCES users(id),
  CONSTRAINT vehicle_preparations_reintegrated_by_fkey FOREIGN KEY (reintegrated_by) REFERENCES users(id),
  CONSTRAINT vehicle_preparations_rental_id_fkey FOREIGN KEY (rental_id) REFERENCES rentals(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_preparations_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_preparations_return_id_fkey FOREIGN KEY (return_id) REFERENCES vehicle_returns(id) ON DELETE RESTRICT,
  CONSTRAINT vehicle_preparations_return_inspection_id_fkey FOREIGN KEY (return_inspection_id) REFERENCES return_inspections(id) ON DELETE SET NULL,
  CONSTRAINT vehicle_preparations_superseded_by_id_fkey FOREIGN KEY (superseded_by_id) REFERENCES vehicle_preparations(id) ON DELETE SET NULL,
  CONSTRAINT vehicle_preparations_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_vehicle_preparations_location_id ON public.vehicle_preparations USING btree (location_id);
CREATE INDEX idx_fk_vehicle_preparations_preparation_unavailability_id ON public.vehicle_preparations USING btree (preparation_unavailability_id);
CREATE INDEX idx_fk_vehicle_preparations_quality_checked_by ON public.vehicle_preparations USING btree (quality_checked_by);
CREATE INDEX idx_fk_vehicle_preparations_reintegrated_by ON public.vehicle_preparations USING btree (reintegrated_by);
CREATE INDEX idx_fk_vehicle_preparations_reservation_id ON public.vehicle_preparations USING btree (reservation_id);
CREATE INDEX idx_fk_vehicle_preparations_return_inspection_id ON public.vehicle_preparations USING btree (return_inspection_id);
CREATE INDEX idx_fk_vehicle_preparations_superseded_by_id ON public.vehicle_preparations USING btree (superseded_by_id);
CREATE INDEX idx_prep_cleaning_assignee ON public.vehicle_preparations USING btree (cleaning_assigned_to) WHERE (cleaning_assigned_to IS NOT NULL);
CREATE INDEX idx_prep_rental ON public.vehicle_preparations USING btree (rental_id) WHERE (rental_id IS NOT NULL);
CREATE INDEX idx_prep_return ON public.vehicle_preparations USING btree (return_id) WHERE (return_id IS NOT NULL);
CREATE INDEX idx_prep_status ON public.vehicle_preparations USING btree (status, created_at DESC);
CREATE INDEX idx_prep_vehicle ON public.vehicle_preparations USING btree (vehicle_id, created_at DESC);
CREATE UNIQUE INDEX uq_prep_active_per_vehicle ON public.vehicle_preparations USING btree (vehicle_id) WHERE ((status)::text <> ALL ((ARRAY['ready_for_service'::character varying, 'cancelled'::character varying])::text[]));
CREATE UNIQUE INDEX uq_prep_fingerprint ON public.vehicle_preparations USING btree (created_by, request_fingerprint) WHERE (request_fingerprint IS NOT NULL);

-- [Vehicle Returns, Damage Inspection & Preparation] preparation_cleaning_tasks
CREATE TABLE IF NOT EXISTS preparation_cleaning_tasks (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  preparation_id uuid NOT NULL,
  task_key character varying(40) NOT NULL,
  completed boolean DEFAULT false NOT NULL,
  required boolean DEFAULT true NOT NULL,
  notes text,
  photos jsonb DEFAULT '[]'::jsonb NOT NULL,
  completed_by uuid,
  completed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT preparation_cleaning_tasks_pkey PRIMARY KEY (id),
  CONSTRAINT uq_cleaning_task UNIQUE (preparation_id, task_key),
  CONSTRAINT preparation_cleaning_tasks_task_key_check CHECK (task_key::text = ANY (ARRAY['return_cleaning'::character varying, 'exterior_wash'::character varying, 'interior_cleaning'::character varying, 'seat_upholstery'::character varying, 'dashboard_surfaces'::character varying, 'windows_mirrors'::character varying, 'wheel_cleaning'::character varying, 'odor_verification'::character varying, 'personal_belongings_check'::character varying, 'luxury_presentation'::character varying]::text[])),
  CONSTRAINT preparation_cleaning_tasks_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES users(id),
  CONSTRAINT preparation_cleaning_tasks_preparation_id_fkey FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE CASCADE
);
CREATE INDEX idx_cleaning_tasks_prep ON public.preparation_cleaning_tasks USING btree (preparation_id);
CREATE INDEX idx_fk_preparation_cleaning_tasks_completed_by ON public.preparation_cleaning_tasks USING btree (completed_by);

-- [Vehicle Returns, Damage Inspection & Preparation] preparation_events
CREATE TABLE IF NOT EXISTS preparation_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  preparation_id uuid NOT NULL,
  seq integer NOT NULL,
  event_type character varying(48) NOT NULL,
  from_status character varying(28),
  to_status character varying(28),
  actor_id uuid,
  actor_role character varying(16),
  reason text,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  server_ts timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT preparation_events_pkey PRIMARY KEY (id),
  CONSTRAINT uq_prep_event_seq UNIQUE (preparation_id, seq),
  CONSTRAINT preparation_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT preparation_events_preparation_id_fkey FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE RESTRICT
);
CREATE INDEX idx_fk_preparation_events_actor_id ON public.preparation_events USING btree (actor_id);

-- [Vehicle Returns, Damage Inspection & Preparation] preparation_evidence
CREATE TABLE IF NOT EXISTS preparation_evidence (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  preparation_id uuid NOT NULL,
  stage character varying(24) DEFAULT 'cleaning'::character varying NOT NULL,
  kind character varying(16) DEFAULT 'photo'::character varying NOT NULL,
  storage_path text NOT NULL,
  caption text,
  uploaded_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT preparation_evidence_pkey PRIMARY KEY (id),
  CONSTRAINT preparation_evidence_kind_check CHECK (kind::text = ANY (ARRAY['photo'::character varying, 'document'::character varying]::text[])),
  CONSTRAINT preparation_evidence_stage_check CHECK (stage::text = ANY (ARRAY['inspection'::character varying, 'cleaning'::character varying, 'maintenance'::character varying, 'quality'::character varying]::text[])),
  CONSTRAINT preparation_evidence_preparation_id_fkey FOREIGN KEY (preparation_id) REFERENCES vehicle_preparations(id) ON DELETE CASCADE,
  CONSTRAINT preparation_evidence_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES users(id)
);
CREATE INDEX idx_fk_preparation_evidence_uploaded_by ON public.preparation_evidence USING btree (uploaded_by);
CREATE INDEX idx_prep_evidence_prep ON public.preparation_evidence USING btree (preparation_id, created_at);

-- 4. STORED FUNCTIONS (7)
CREATE OR REPLACE FUNCTION public.find_available_vehicles(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS SETOF vehicles
 LANGUAGE sql
 STABLE
AS $function$

  SELECT v.*

  FROM vehicles v

  WHERE v.status = 'active'

    AND NOT EXISTS (

      SELECT 1 FROM reservations r

      WHERE r.vehicle_id = v.id

        AND r.status IN ('pending', 'confirmed', 'converted')

        AND r.period && tstzrange(p_from, p_to, '[)'))

    AND NOT EXISTS (

      SELECT 1 FROM vehicle_unavailability u

      WHERE u.vehicle_id = v.id

        AND u.period && tstzrange(p_from, p_to, '[)'));

$function$;

CREATE OR REPLACE FUNCTION public.protect_financial_audit_log()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.action IN (
        'FINANCIAL_PAYMENT_RECORDED',
        'SECURITY_DEPOSIT_RECEIVED',
        'SECURITY_DEPOSIT_SETTLED',
        'FINANCIAL_CHARGE_RECORDED',
        'FINANCIAL_INVOICE_ISSUED'
    ) THEN
        RAISE EXCEPTION 'Financial audit records are immutable';
    END IF;
    RETURN OLD;
END; $function$;

CREATE OR REPLACE FUNCTION public.reject_payment_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    RAISE EXCEPTION 'Payment ledger records are append-only';
END; $function$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$

BEGIN

  NEW.updated_at := now();

  RETURN NEW;

END; $function$;

CREATE OR REPLACE FUNCTION public.trg_inspection_mileage()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    handover_exists boolean;
    start_km integer;
BEGIN
    IF NEW.type = 'return' THEN
        SELECT EXISTS (
            SELECT 1 FROM inspections
            WHERE rental_id = NEW.rental_id AND type = 'handover'
        ), (
            SELECT mileage_km FROM inspections
            WHERE rental_id = NEW.rental_id AND type = 'handover'
            LIMIT 1
        )
        INTO handover_exists, start_km;

        IF NOT handover_exists THEN
            RAISE EXCEPTION 'A handover inspection is required before the return inspection';
        END IF;

        IF NEW.mileage_km IS NOT NULL AND start_km IS NOT NULL
           AND NEW.mileage_km < start_km THEN
            RAISE EXCEPTION 'Return mileage (%) is lower than handover mileage (%)', NEW.mileage_km, start_km;
        END IF;
    END IF;

    RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.trg_reservation_vs_unavailability()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental', 'converted') THEN
    PERFORM 1 FROM vehicles WHERE id = NEW.vehicle_id FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM vehicle_unavailability u
      WHERE u.vehicle_id = NEW.vehicle_id
        AND u.period && tstzrange(NEW.pickup_at, NEW.return_at, '[)')
    ) THEN
      RAISE EXCEPTION 'Vehicle % is unavailable during the requested period', NEW.vehicle_id
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_unavailability_vs_reservation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  PERFORM 1 FROM vehicles WHERE id = NEW.vehicle_id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.vehicle_id = NEW.vehicle_id
      AND r.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental', 'converted')
      AND r.period && tstzrange(NEW.starts_at, NEW.ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Vehicle % has reservations during this period', NEW.vehicle_id
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$function$;

-- 5. TRIGGERS (17)
CREATE TRIGGER trg_financial_audit_immutable BEFORE DELETE OR UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION protect_financial_audit_log();
CREATE TRIGGER trg_delivery_pricing_rules_updated_at BEFORE UPDATE ON delivery_pricing_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_driver_profiles_updated_at BEFORE UPDATE ON driver_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_inspections_mileage BEFORE INSERT ON inspections FOR EACH ROW EXECUTE FUNCTION trg_inspection_mileage();
CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_append_only BEFORE DELETE OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION reject_payment_mutation();
CREATE TRIGGER trg_rentals_updated_at BEFORE UPDATE ON rentals FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservation_service_points_updated_at BEFORE UPDATE ON reservation_service_points FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservations_vs_unavailability BEFORE INSERT OR UPDATE OF vehicle_id, pickup_at, return_at, status ON reservations FOR EACH ROW EXECUTE FUNCTION trg_reservation_vs_unavailability();
CREATE TRIGGER trg_security_deposits_updated_at BEFORE UPDATE ON security_deposits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_service_zones_updated_at BEFORE UPDATE ON service_zones FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_transport_missions_updated_at BEFORE UPDATE ON transport_missions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_editorial_reviews_updated BEFORE UPDATE ON vehicle_editorial_reviews FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_unavailability_vs_reservations BEFORE INSERT OR UPDATE OF vehicle_id, starts_at, ends_at ON vehicle_unavailability FOR EACH ROW EXECUTE FUNCTION trg_unavailability_vs_reservation();
CREATE TRIGGER trg_vehicles_updated_at BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
