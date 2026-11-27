-- ============================================================================
-- Patch 035: Align disposable SQL-patch baseline with TypeORM schema additions
-- ============================================================================
-- Ensures throwaway integration test databases built from schema.sql + patches/
-- include brands.logo_url, pricing_rules, platform_settings, and outbox
-- html_message identically to the TypeORM-migrated database.

ALTER TABLE brands
  ADD COLUMN IF NOT EXISTS logo_url varchar NULL;

ALTER TABLE customer_email_outbox
  ADD COLUMN IF NOT EXISTS html_message text NULL;

CREATE TABLE IF NOT EXISTS pricing_rules (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id              varchar(64) NOT NULL UNIQUE,
  recommendation_id    varchar(64) NOT NULL,
  vehicle_id           uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  license_plate        varchar(32) NOT NULL,
  original_daily_price numeric(10, 2) NOT NULL,
  approved_daily_price numeric(10, 2) NOT NULL,
  variance_percent     numeric(5, 2) NOT NULL,
  start_date           date NULL,
  end_date             date NULL,
  admin_reason         text NULL,
  approved_by          uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  status               varchar(24) NOT NULL DEFAULT 'active',
  applied_at           timestamptz NOT NULL DEFAULT now(),
  rolled_back_at       timestamptz NULL,
  rolled_back_by       uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  rollback_reason      text NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pricing_rules_vehicle_id
  ON pricing_rules(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_license_plate
  ON pricing_rules(license_plate);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_status
  ON pricing_rules(status);

CREATE TABLE IF NOT EXISTS platform_settings (
  key         varchar(100) PRIMARY KEY,
  value       text NOT NULL,
  category    varchar(64) NULL,
  description text NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid NULL REFERENCES users(id) ON DELETE SET NULL
);
