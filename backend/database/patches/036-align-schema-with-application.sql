-- ============================================================
-- 036 — Align a freshly migrated database with the application
-- ------------------------------------------------------------
-- These objects were only ever added by hand (patches 009, 018
-- and 029 were never turned into migrations), so a database
-- created from the migrations alone was missing them.
--
-- Idempotent and additive: no effect where they already exist.
-- ============================================================

-- Cars hidden from the public catalogue (009).
ALTER TYPE vehicle_status ADD VALUE IF NOT EXISTS 'inactive';

-- Driving licence check done by an administrator.
ALTER TABLE customer_profiles
    ADD COLUMN IF NOT EXISTS license_verified_at timestamptz,
    ADD COLUMN IF NOT EXISTS license_verified_by uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_fk_customer_profiles_license_verified_by
    ON customer_profiles (license_verified_by);

-- Online payments have no staff member behind them.
ALTER TABLE payments ALTER COLUMN recorded_by DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_stripe_reference
    ON payments (reference) WHERE provider = 'stripe' AND reference IS NOT NULL;

-- Deposit settlement always has a state and amounts.
UPDATE reservations SET deposit_refund_status = 'none' WHERE deposit_refund_status IS NULL;
UPDATE reservations SET deposit_refunded_amount = 0 WHERE deposit_refunded_amount IS NULL;
UPDATE reservations SET deposit_retained_amount = 0 WHERE deposit_retained_amount IS NULL;
ALTER TABLE reservations
    ALTER COLUMN deposit_refund_status SET DEFAULT 'none',
    ALTER COLUMN deposit_refund_status SET NOT NULL,
    ALTER COLUMN deposit_refunded_amount SET DEFAULT 0,
    ALTER COLUMN deposit_refunded_amount SET NOT NULL,
    ALTER COLUMN deposit_retained_amount SET DEFAULT 0,
    ALTER COLUMN deposit_retained_amount SET NOT NULL;

-- In-app deliveries are logged next to e-mail, SMS and push.
ALTER TABLE notification_delivery_logs
    DROP CONSTRAINT IF EXISTS notification_delivery_logs_channel_check;
ALTER TABLE notification_delivery_logs
    ADD CONSTRAINT notification_delivery_logs_channel_check
    CHECK (channel IN ('in_app', 'email', 'sms', 'push'));

-- Stripe webhook idempotency (029).
CREATE TABLE IF NOT EXISTS stripe_processed_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id varchar(255) NOT NULL UNIQUE,
    event_type varchar(100) NOT NULL,
    reservation_id uuid REFERENCES reservations(id) ON DELETE SET NULL,
    payload jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fk_stripe_processed_events_reservation_id
    ON stripe_processed_events (reservation_id);
CREATE INDEX IF NOT EXISTS idx_reservations_payment_deadline
    ON reservations (payment_deadline_at) WHERE status = 'awaiting_payment';

-- Journal of released maintenance blocks (018).
CREATE TABLE IF NOT EXISTS vehicle_unavailability_audit (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    unavailability_id uuid NOT NULL,
    vehicle_id uuid NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    reason unavailability_reason NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamptz,
    released_at timestamptz NOT NULL DEFAULT now(),
    released_by uuid,
    release_reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_unavail_audit_unavailability
    ON vehicle_unavailability_audit (unavailability_id);
CREATE INDEX IF NOT EXISTS idx_unavail_audit_vehicle
    ON vehicle_unavailability_audit (vehicle_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_unavail_audit_released_at
    ON vehicle_unavailability_audit (released_at DESC);

-- One open return per rental, and no duplicate submissions.
CREATE UNIQUE INDEX IF NOT EXISTS uq_return_open_per_rental
    ON vehicle_returns (rental_id) WHERE status <> 'closed';
CREATE UNIQUE INDEX IF NOT EXISTS uq_return_fingerprint
    ON vehicle_returns (created_by, request_fingerprint) WHERE request_fingerprint IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_prep_fingerprint
    ON vehicle_preparations (created_by, request_fingerprint) WHERE request_fingerprint IS NOT NULL;

-- Double-booking guards must also cover reservations that are
-- waiting for payment and rentals that are on the road.
CREATE OR REPLACE FUNCTION trg_reservation_vs_unavailability() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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
$$;

CREATE OR REPLACE FUNCTION trg_unavailability_vs_reservation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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
$$;
