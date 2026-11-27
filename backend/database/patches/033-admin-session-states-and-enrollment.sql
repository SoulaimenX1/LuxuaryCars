-- ============================================================
-- 033-admin-session-states-and-enrollment.sql
-- Adds server-side admin session state tracking (ADMIN_READ_ONLY,
-- ADMIN_VERIFIED, ADMIN_SECURITY_SETUP_REQUIRED), 5-minute idle activity
-- tracking on elevations, and trusted one-time admin enrollment tokens.
-- Idempotent for both existing databases and fresh test DBs.
-- ============================================================

-- 1. Track explicit admin session state on refresh_tokens
ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS admin_session_state varchar(40) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_refresh_tokens_admin_session_state'
  ) THEN
    ALTER TABLE refresh_tokens
      ADD CONSTRAINT chk_refresh_tokens_admin_session_state
      CHECK (
        admin_session_state IS NULL OR
        admin_session_state IN (
          'ADMIN_READ_ONLY',
          'ADMIN_VERIFIED',
          'ADMIN_SECURITY_SETUP_REQUIRED'
        )
      );
  END IF;
END $$;

-- 2. Track sliding last activity timestamp on 5-minute elevations
ALTER TABLE admin_mfa_elevations
  ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_admin_mfa_elevations_activity
  ON admin_mfa_elevations(user_id, session_id, last_activity_at DESC)
  WHERE revoked_at IS NULL;

-- 3. Trusted one-time administrator initial security enrollment tokens
CREATE TABLE IF NOT EXISTS admin_security_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  issued_by uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  verification_note text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_security_enrollments_user_active
  ON admin_security_enrollments(user_id, expires_at DESC)
  WHERE used_at IS NULL;
