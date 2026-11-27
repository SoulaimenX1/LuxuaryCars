-- ============================================================
-- 031 — MINI MAINTENANCE MANAGEMENT (MANUAL VEHICLE MAINTENANCE)
-- ============================================================
-- Minimal, additive, idempotent migration for manual vehicle
-- maintenance history and active maintenance tracking.
-- ============================================================

SET client_encoding TO 'UTF8';

BEGIN;

CREATE TABLE IF NOT EXISTS vehicle_maintenance_logs (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id              uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    reason                  varchar(200) NOT NULL,
    notes                   text,
    completion_notes        text,
    started_at              timestamptz NOT NULL DEFAULT now(),
    started_by              uuid REFERENCES users(id) ON DELETE SET NULL,
    ended_at                timestamptz,
    ended_by                uuid REFERENCES users(id) ON DELETE SET NULL,
    repairs_confirmed       boolean NOT NULL DEFAULT false,
    safety_checks_confirmed boolean NOT NULL DEFAULT false,
    CONSTRAINT chk_maintenance_reason_nonempty CHECK (length(btrim(reason)) >= 3),
    CONSTRAINT chk_maintenance_end_after_start CHECK (ended_at IS NULL OR ended_at >= started_at),
    CONSTRAINT chk_maintenance_finish_checks CHECK (
        ended_at IS NULL OR (repairs_confirmed = true AND safety_checks_confirmed = true)
    )
);

ALTER TABLE vehicle_maintenance_logs
    ADD COLUMN IF NOT EXISTS notes text,
    ADD COLUMN IF NOT EXISTS completion_notes text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_maintenance_active
    ON vehicle_maintenance_logs (vehicle_id)
    WHERE ended_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_vehicle_history
    ON vehicle_maintenance_logs (vehicle_id, started_at DESC);

COMMIT;
