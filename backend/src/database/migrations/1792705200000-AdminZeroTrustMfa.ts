import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminZeroTrustMfa1792705200000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE users
              ADD COLUMN IF NOT EXISTS mfa_enrolled boolean NOT NULL DEFAULT false,
              ADD COLUMN IF NOT EXISTS mfa_required boolean NOT NULL DEFAULT false,
              ADD COLUMN IF NOT EXISTS mfa_recovery_regenerated_at timestamptz NULL;
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS passkey_credentials (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              credential_id text NOT NULL UNIQUE,
              public_key bytea NOT NULL,
              counter bigint NOT NULL DEFAULT 0,
              device_type varchar(32) NOT NULL DEFAULT 'single_device',
              backed_up boolean NOT NULL DEFAULT false,
              transports text[] NOT NULL DEFAULT '{}',
              aaguid uuid NULL,
              device_name varchar(120) NULL,
              created_at timestamptz NOT NULL DEFAULT now(),
              last_used_at timestamptz NULL
            );
            CREATE INDEX IF NOT EXISTS idx_passkey_credentials_user_id
              ON passkey_credentials(user_id);
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS webauthn_challenges (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id uuid NULL REFERENCES users(id) ON DELETE CASCADE,
              challenge text NOT NULL UNIQUE,
              purpose varchar(32) NOT NULL,
              expires_at timestamptz NOT NULL,
              created_at timestamptz NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires_at
              ON webauthn_challenges(expires_at);
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              code_hash varchar(255) NOT NULL,
              used_at timestamptz NULL,
              revoked_at timestamptz NULL,
              created_at timestamptz NOT NULL DEFAULT now()
            );
            ALTER TABLE mfa_recovery_codes
              ADD COLUMN IF NOT EXISTS revoked_at timestamptz NULL;
            CREATE INDEX IF NOT EXISTS idx_mfa_recovery_codes_user_active
              ON mfa_recovery_codes(user_id)
              WHERE used_at IS NULL AND revoked_at IS NULL;
        `);

        await queryRunner.query(`
            ALTER TABLE refresh_tokens
              ADD COLUMN IF NOT EXISTS session_id uuid NOT NULL DEFAULT gen_random_uuid();
            CREATE INDEX IF NOT EXISTS idx_refresh_tokens_session_id
              ON refresh_tokens(session_id);
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS admin_mfa_elevations (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              session_id uuid NOT NULL,
              method varchar(32) NOT NULL CHECK (method IN ('webauthn', 'recovery_code')),
              credential_id text NULL,
              granted_at timestamptz NOT NULL DEFAULT now(),
              expires_at timestamptz NOT NULL,
              revoked_at timestamptz NULL,
              revoked_reason varchar(64) NULL,
              ip_address inet NULL,
              user_agent text NULL,
              CONSTRAINT chk_admin_mfa_elevations_max_ttl
                CHECK (expires_at <= granted_at + interval '5 minutes')
            );
            CREATE INDEX IF NOT EXISTS idx_admin_mfa_elevations_active
              ON admin_mfa_elevations(user_id, session_id, expires_at DESC)
              WHERE revoked_at IS NULL;
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS mfa_verification_attempts (
              id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
              user_id uuid NULL REFERENCES users(id) ON DELETE CASCADE,
              ip_address inet NULL,
              attempt_type varchar(32) NOT NULL,
              succeeded boolean NOT NULL DEFAULT false,
              created_at timestamptz NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_mfa_attempts_user_type_time
              ON mfa_verification_attempts(user_id, attempt_type, created_at DESC)
              WHERE succeeded = false;
            CREATE INDEX IF NOT EXISTS idx_mfa_attempts_ip_type_time
              ON mfa_verification_attempts(ip_address, attempt_type, created_at DESC)
              WHERE succeeded = false;
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS platform_settings (
              key varchar(100) PRIMARY KEY,
              value text NOT NULL,
              category varchar(64) NULL,
              description text NULL,
              updated_at timestamptz NOT NULL DEFAULT now(),
              updated_by uuid NULL REFERENCES users(id) ON DELETE SET NULL
            );
            ALTER TABLE platform_settings
              ADD COLUMN IF NOT EXISTS category varchar(64) NULL,
              ADD COLUMN IF NOT EXISTS description text NULL;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS mfa_verification_attempts;`);
        await queryRunner.query(`DROP TABLE IF EXISTS admin_mfa_elevations;`);
        await queryRunner.query(`DROP INDEX IF EXISTS idx_refresh_tokens_session_id;`);
        await queryRunner.query(`ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS session_id;`);
        await queryRunner.query(`DROP INDEX IF EXISTS idx_mfa_recovery_codes_user_active;`);
        await queryRunner.query(`ALTER TABLE mfa_recovery_codes DROP COLUMN IF EXISTS revoked_at;`);
        await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS mfa_recovery_regenerated_at;`);
    }
}
