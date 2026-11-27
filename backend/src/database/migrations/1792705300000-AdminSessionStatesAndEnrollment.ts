import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminSessionStatesAndEnrollment1792705300000
    implements MigrationInterface
{
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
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
        `);

        await queryRunner.query(`
            ALTER TABLE admin_mfa_elevations
              ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();
            CREATE INDEX IF NOT EXISTS idx_admin_mfa_elevations_activity
              ON admin_mfa_elevations(user_id, session_id, last_activity_at DESC)
              WHERE revoked_at IS NULL;
        `);

        await queryRunner.query(`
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
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS admin_security_enrollments;`);
        await queryRunner.query(`DROP INDEX IF EXISTS idx_admin_mfa_elevations_activity;`);
        await queryRunner.query(`ALTER TABLE admin_mfa_elevations DROP COLUMN IF EXISTS last_activity_at;`);
        await queryRunner.query(`ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS chk_refresh_tokens_admin_session_state;`);
        await queryRunner.query(`ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS admin_session_state;`);
    }
}
