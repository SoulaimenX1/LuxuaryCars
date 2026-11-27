import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtendAdminVerificationTtl1792705400000
    implements MigrationInterface
{
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE admin_mfa_elevations
              DROP CONSTRAINT IF EXISTS chk_admin_mfa_elevations_max_ttl;
            ALTER TABLE admin_mfa_elevations
              ADD CONSTRAINT chk_admin_mfa_elevations_max_ttl
              CHECK (expires_at <= granted_at + interval '30 minutes');
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE admin_mfa_elevations
            SET expires_at = LEAST(expires_at, granted_at + interval '5 minutes')
            WHERE expires_at > granted_at + interval '5 minutes';
            ALTER TABLE admin_mfa_elevations
              DROP CONSTRAINT IF EXISTS chk_admin_mfa_elevations_max_ttl;
            ALTER TABLE admin_mfa_elevations
              ADD CONSTRAINT chk_admin_mfa_elevations_max_ttl
              CHECK (expires_at <= granted_at + interval '5 minutes');
        `);
    }
}
