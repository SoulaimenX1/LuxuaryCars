import { createHash } from 'node:crypto';
import type { MigrationInterface, QueryRunner } from 'typeorm';

type FkTarget = readonly [table: string, column: string];

/**
 * All 140 relational foreign keys identified by PostgreSQL catalog inspection
 * without a matching leading B-tree index. Adding leading indexes prevents
 * full-table locks/scans during parent updates/deletes and speeds joins.
 */
const MISSING_FK_TARGETS: readonly FkTarget[] = [
    ['additional_charges', 'created_by'],
    ['additional_charges', 'inspection_damage_id'],
    ['admin_security_enrollments', 'issued_by'],
    ['agency_staff_assignments', 'agency_id'],
    ['agency_staff_assignments', 'assigned_by'],
    ['collection_events', 'actor_id'],
    ['collection_requests', 'collected_by'],
    ['collection_requests', 'created_by'],
    ['collection_requests', 'destination_location_id'],
    ['collection_requests', 'mission_id'],
    ['collection_requests', 'pickup_location_id'],
    ['collection_requests', 'reservation_id'],
    ['collection_requests', 'vehicle_id'],
    ['credit_notes', 'document_id'],
    ['credit_notes', 'issued_by'],
    ['customer_email_outbox', 'notification_id'],
    ['customer_handover_events', 'actor_id'],
    ['customer_handovers', 'approved_by'],
    ['customer_handovers', 'failed_by'],
    ['customer_handovers', 'inspected_by'],
    ['customer_handovers', 'mission_id'],
    ['customer_handovers', 'rental_id'],
    ['customer_handovers', 'signed_by'],
    ['customer_handovers', 'started_by'],
    ['customer_handovers', 'vehicle_id'],
    ['customer_profiles', 'license_verified_by'],
    ['delay_contact_attempts', 'attempted_by'],
    ['delay_events', 'actor_id'],
    ['delay_reschedules', 'created_by'],
    ['delay_reschedules', 'driver_user_id'],
    ['delay_reschedules', 'mission_id'],
    ['delay_reschedules', 'reservation_id'],
    ['delivery_pricing_rules', 'created_by'],
    ['delivery_quotes', 'accepted_reservation_id'],
    ['delivery_quotes', 'vehicle_id'],
    ['delivery_quotes', 'zone_id'],
    ['document_events', 'actor_id'],
    ['documents', 'generated_by'],
    ['documents', 'invoice_id'],
    ['documents', 'revoked_by'],
    ['documents', 'signed_by'],
    ['driver_shifts', 'created_by'],
    ['favorite_vehicles', 'vehicle_id'],
    ['incident_damages', 'reference_inspection_id'],
    ['incident_damages', 'reviewed_by'],
    ['incident_events', 'actor_id'],
    ['incident_evidence', 'uploaded_by'],
    ['incident_vehicle_actions', 'actor_id'],
    ['incident_vehicle_actions', 'unavailability_id'],
    ['incident_vehicle_actions', 'vehicle_id'],
    ['incidents', 'closed_by'],
    ['incidents', 'decided_by'],
    ['incidents', 'location_id'],
    ['incidents', 'reservation_id'],
    ['incidents', 'resolved_by'],
    ['inspections', 'performed_by'],
    ['inspections', 'transport_mission_id'],
    ['invoice_items', 'additional_charge_id'],
    ['invoices', 'issued_by'],
    ['mission_events', 'actor_id'],
    ['mission_reassignments', 'decided_by'],
    ['mission_reassignments', 'last_known_location_id'],
    ['mission_reassignments', 'linked_previous_mission_id'],
    ['mission_reassignments', 'replacement_mission_id'],
    ['notification_delivery_logs', 'notification_id'],
    ['operational_delays', 'decided_by'],
    ['operational_delays', 'relocation_id'],
    ['operational_delays', 'reservation_id'],
    ['operational_delays', 'resolved_by'],
    ['operational_delays', 'responsible_user_id'],
    ['operational_delays', 'vehicle_id'],
    ['payments', 'recorded_by'],
    ['platform_settings', 'updated_by'],
    ['preparation_cleaning_tasks', 'completed_by'],
    ['preparation_events', 'actor_id'],
    ['preparation_evidence', 'uploaded_by'],
    ['reassignment_events', 'actor_id'],
    ['relocation_events', 'actor_id'],
    ['relocation_requests', 'created_by'],
    ['relocation_requests', 'delivered_by'],
    ['relocation_requests', 'destination_location_id'],
    ['relocation_requests', 'mission_id'],
    ['relocation_requests', 'origin_location_id'],
    ['relocation_requests', 'pickup_by'],
    ['rental_extension_request_events', 'actor_id'],
    ['rental_extension_request_events', 'rental_id'],
    ['rental_extension_requests', 'decided_by'],
    ['rental_extension_requests', 'extension_id'],
    ['rental_extension_requests', 'requested_by'],
    ['rental_extensions', 'extended_by'],
    ['rentals', 'closed_by'],
    ['rentals', 'opened_by'],
    ['reservation_checkin_credentials', 'agency_id'],
    ['reservation_extras', 'extra_id'],
    ['reservation_preferences', 'dropoff_location_id'],
    ['reservation_preferences', 'pickup_location_id'],
    ['reservation_service_point_revisions', 'changed_by'],
    ['reservations', 'archived_by'],
    ['reservations', 'decided_by'],
    ['reservations', 'handover_by'],
    ['reservations', 'return_confirmed_by'],
    ['return_damages', 'incident_damage_id'],
    ['return_damages', 'incident_id'],
    ['return_damages', 'reference_inspection_id'],
    ['return_damages', 'reviewed_by'],
    ['return_events', 'actor_id'],
    ['return_evidence', 'inspection_id'],
    ['return_evidence', 'uploaded_by'],
    ['return_inspections', 'inspection_id'],
    ['return_inspections', 'submitted_by'],
    ['stripe_processed_events', 'reservation_id'],
    ['transport_missions', 'created_by'],
    ['transport_missions', 'destination_location_id'],
    ['transport_missions', 'origin_location_id'],
    ['vehicle_location_events', 'actor_id'],
    ['vehicle_location_events', 'from_location_id'],
    ['vehicle_location_events', 'rental_id'],
    ['vehicle_location_events', 'reservation_id'],
    ['vehicle_location_events', 'to_location_id'],
    ['vehicle_maintenance_logs', 'ended_by'],
    ['vehicle_maintenance_logs', 'started_by'],
    ['vehicle_preparations', 'location_id'],
    ['vehicle_preparations', 'preparation_unavailability_id'],
    ['vehicle_preparations', 'quality_checked_by'],
    ['vehicle_preparations', 'reintegrated_by'],
    ['vehicle_preparations', 'reservation_id'],
    ['vehicle_preparations', 'return_inspection_id'],
    ['vehicle_preparations', 'superseded_by_id'],
    ['vehicle_returns', 'closed_by'],
    ['vehicle_returns', 'collection_mission_id'],
    ['vehicle_returns', 'decided_by'],
    ['vehicle_returns', 'inspection_id'],
    ['vehicle_returns', 'reservation_id'],
    ['vehicle_returns', 'responsible_employee_id'],
    ['vehicle_returns', 'return_location_id'],
    ['vehicle_returns', 'validated_by'],
    ['vehicle_unavailability', 'created_by'],
    ['vehicles', 'current_location_id'],
    ['vehicles', 'home_location_id'],
    ['webauthn_challenges', 'user_id'],
];

/**
 * Deterministic PostgreSQL index identifier guaranteed <= 63 ASCII chars
 * (PostgreSQL NAMEDATALEN - 1) with collision-free hash suffix when truncated.
 */
function buildFkIndexName(table: string, column: string): string {
    const raw = `idx_fk_${table}_${column}`;
    if (raw.length <= 63) {
        return raw;
    }
    const suffix = createHash('sha256')
        .update(`${table}.${column}`)
        .digest('hex')
        .slice(0, 6);
    return `${raw.slice(0, 56)}_${suffix}`;
}

export class DatabaseHardeningAndFkIndexes1792705500000
    implements MigrationInterface
{
    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Canonical TypeORM ownership of tables/columns previously ensured at runtime.
        await queryRunner.query(`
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
                safety_checks_confirmed boolean NOT NULL DEFAULT false
            );
            ALTER TABLE vehicle_maintenance_logs
                ADD COLUMN IF NOT EXISTS notes text,
                ADD COLUMN IF NOT EXISTS completion_notes text;
            CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_maintenance_active
                ON vehicle_maintenance_logs (vehicle_id)
                WHERE ended_at IS NULL;
            CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_vehicle_history
                ON vehicle_maintenance_logs (vehicle_id, started_at DESC);
        `);

        await queryRunner.query(`
            DO $$
            BEGIN
                IF to_regclass('public.customer_email_outbox') IS NOT NULL THEN
                    ALTER TABLE customer_email_outbox
                        ADD COLUMN IF NOT EXISTS event_key varchar(180),
                        ADD COLUMN IF NOT EXISTS template_type varchar(40),
                        ADD COLUMN IF NOT EXISTS recipient_email varchar(255),
                        ADD COLUMN IF NOT EXISTS html_message text,
                        ADD COLUMN IF NOT EXISTS notification_id uuid REFERENCES user_notifications(id) ON DELETE SET NULL,
                        ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0,
                        ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 3,
                        ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now(),
                        ADD COLUMN IF NOT EXISTS last_error text,
                        ADD COLUMN IF NOT EXISTS locked_at timestamptz,
                        ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_email_outbox_event_key
                        ON customer_email_outbox (customer_id, event_key)
                        WHERE event_key IS NOT NULL;
                    CREATE INDEX IF NOT EXISTS idx_customer_email_outbox_dispatch
                        ON customer_email_outbox (status, next_attempt_at, created_at)
                        WHERE status = 'pending';
                END IF;
            END $$;
        `);

        // 2. Drop strictly redundant MFA partial index superseded by idx_mfa_recovery_codes_user_active.
        await queryRunner.query(
            `DROP INDEX IF EXISTS idx_mfa_recovery_codes_user_unused;`,
        );

        // 3. Create missing leading B-tree indexes for relational foreign keys.
        for (const [table, column] of MISSING_FK_TARGETS) {
            const indexName = buildFkIndexName(table, column);
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF to_regclass('public."${table}"') IS NOT NULL AND EXISTS (
                        SELECT 1
                        FROM information_schema.columns
                        WHERE table_schema = 'public'
                          AND table_name = '${table}'
                          AND column_name = '${column}'
                    ) THEN
                        EXECUTE 'CREATE INDEX IF NOT EXISTS "${indexName}" ON public."${table}" ("${column}")';
                    END IF;
                END $$;
            `);
        }

        // 4. Refresh planner statistics so query plans reflect current live cardinality.
        await queryRunner.query(`ANALYZE;`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        for (const [table, column] of [...MISSING_FK_TARGETS].reverse()) {
            const indexName = buildFkIndexName(table, column);
            await queryRunner.query(`DROP INDEX IF EXISTS public."${indexName}";`);
        }

        await queryRunner.query(`
            DO $$
            BEGIN
                IF to_regclass('public.mfa_recovery_codes') IS NOT NULL THEN
                    CREATE INDEX IF NOT EXISTS idx_mfa_recovery_codes_user_unused
                        ON public.mfa_recovery_codes (user_id)
                        WHERE used_at IS NULL;
                END IF;
            END $$;
        `);
    }
}
