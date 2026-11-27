-- ============================================================
-- 034-extend-admin-verification-ttl.sql
-- Extends admin MFA verification / elevation TTL cap from
-- 5 minutes to 30 minutes (1800 seconds).
-- Idempotent for both fresh test DBs and existing live DBs.
-- ============================================================

ALTER TABLE admin_mfa_elevations
  DROP CONSTRAINT IF EXISTS chk_admin_mfa_elevations_max_ttl;

ALTER TABLE admin_mfa_elevations
  ADD CONSTRAINT chk_admin_mfa_elevations_max_ttl
  CHECK (expires_at <= granted_at + interval '30 minutes');
