import type { MigrationInterface, QueryRunner } from 'typeorm';

const REDUNDANT_NON_CONSTRAINT_INDEXES = [
    'idx_passkey_credentials_cred_id',
    'idx_passkey_credentials_user_id',
    'idx_stripe_event_id',
    'idx_webauthn_challenges_challenge',
    'idx_webauthn_challenges_expires_at',
    'idx_collection_events_collection',
    'idx_delay_events_delay',
    'idx_document_events_document',
    'idx_incident_events_incident',
    'idx_prep_events_prep',
    'idx_reassignment_events_reassignment',
    'idx_relocation_events_relocation',
    'idx_return_events_return',
] as const;

export class CleanUnusedViewsDemoTablesAndDuplicateIndexes1792705600000
    implements MigrationInterface
{
    name = 'CleanUnusedViewsDemoTablesAndDuplicateIndexes1792705600000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Remove leftover manual demo metadata tables and unimplemented 3D placeholder table
        await queryRunner.query(`DROP TABLE IF EXISTS public._demo_seed_meta;`);
        await queryRunner.query(`DROP TABLE IF EXISTS public._demo_seed_metadata;`);
        await queryRunner.query(`DROP TABLE IF EXISTS public.vehicle_3d_models;`);

        // 2. Remove unused legacy baseline SQL views (superseded by live dashboard/finance services)
        await queryRunner.query(`DROP VIEW IF EXISTS public.v_dashboard_summary;`);
        await queryRunner.query(`DROP VIEW IF EXISTS public.v_monthly_revenue;`);

        // 3. Drop duplicate non-constraint B-tree indexes already covered by identical unique/sibling indexes
        for (const indexName of REDUNDANT_NON_CONSTRAINT_INDEXES) {
            await queryRunner.query(`DROP INDEX IF EXISTS public."${indexName}";`);
        }

        await queryRunner.query(`ANALYZE;`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DO $$
            BEGIN
                IF to_regclass('public.vehicles') IS NOT NULL THEN
                    CREATE TABLE IF NOT EXISTS public.vehicle_3d_models (
                        vehicle_id uuid PRIMARY KEY REFERENCES public.vehicles(id) ON DELETE CASCADE,
                        model_path text NOT NULL CHECK (model_path ~~ '/vehicles/models/%.glb'::text),
                        uploaded_at timestamptz NOT NULL DEFAULT now()
                    );
                END IF;
            END $$;
        `);

        await queryRunner.query(`
            CREATE OR REPLACE VIEW public.v_dashboard_summary AS
            SELECT
                (SELECT count(*) FROM public.vehicles WHERE status = 'active') AS active_vehicles,
                (SELECT count(*) FROM public.reservations WHERE status = 'pending') AS pending_reservations,
                (SELECT count(*) FROM public.rentals WHERE status = 'active') AS active_rentals,
                (SELECT count(*) FROM public.rentals WHERE status = 'active' AND expected_return_at < now()) AS overdue_rentals,
                (SELECT count(*) FROM public.users WHERE role = 'customer') AS customers;
        `);

        await queryRunner.query(`
            CREATE OR REPLACE VIEW public.v_monthly_revenue AS
            SELECT date_trunc('month', paid_at) AS month,
                   sum(CASE WHEN type IN ('rental_payment', 'charge_payment') THEN amount
                            WHEN type = 'refund' THEN -amount
                            ELSE 0 END) AS revenue
            FROM public.payments
            GROUP BY 1
            ORDER BY 1;
        `);

        const recreateStatements: Record<(typeof REDUNDANT_NON_CONSTRAINT_INDEXES)[number], [string, string]> = {
            idx_passkey_credentials_cred_id: ['passkey_credentials', '(credential_id)'],
            idx_passkey_credentials_user_id: ['passkey_credentials', '(user_id)'],
            idx_stripe_event_id: ['stripe_processed_events', '(event_id)'],
            idx_webauthn_challenges_challenge: ['webauthn_challenges', '(challenge)'],
            idx_webauthn_challenges_expires_at: ['webauthn_challenges', '(expires_at)'],
            idx_collection_events_collection: ['collection_events', '(collection_id, seq)'],
            idx_delay_events_delay: ['delay_events', '(delay_id, seq)'],
            idx_document_events_document: ['document_events', '(document_id, seq)'],
            idx_incident_events_incident: ['incident_events', '(incident_id, seq)'],
            idx_prep_events_prep: ['preparation_events', '(preparation_id, seq)'],
            idx_reassignment_events_reassignment: ['reassignment_events', '(reassignment_id, seq)'],
            idx_relocation_events_relocation: ['relocation_events', '(relocation_id, seq)'],
            idx_return_events_return: ['return_events', '(return_id, seq)'],
        };

        for (const [indexName, [table, cols]] of Object.entries(recreateStatements)) {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF to_regclass('public."${table}"') IS NOT NULL THEN
                        EXECUTE 'CREATE INDEX IF NOT EXISTS "${indexName}" ON public."${table}" ${cols}';
                    END IF;
                END $$;
            `);
        }
    }
}
