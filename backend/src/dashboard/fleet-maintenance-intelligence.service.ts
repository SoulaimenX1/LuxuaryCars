import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import type {
  CreateMaintenanceRecordRequestDto,
  FleetMaintenanceOverviewResponseDto,
  FleetVehicleHealthDto,
  PredictiveMaintenanceInsightDto,
  VehicleHealthStatus,
} from './dto/fleet-maintenance.dto.js';
import {
  APPROACHING_THRESHOLD_DAYS,
  APPROACHING_THRESHOLD_KM,
  SERVICE_INTERVAL_KM,
  buildFleetSummaryAnalytics,
  evaluateVehicleHealthAnalytics,
  type AuditMaintenanceLogRow,
  type DamageRecordRow,
  type EvaluateVehicleHealthParams,
  type IncidentRow,
  type InspectionRow,
  type PreparationFlagRow,
  type PreparationOrderRow,
  type ReturnInspectionWarningRow,
  type UnavailabilityRow,
  type VehicleBaseRow,
} from './fleet-maintenance.analytics.js';

export {
  APPROACHING_THRESHOLD_DAYS,
  APPROACHING_THRESHOLD_KM,
  SERVICE_INTERVAL_KM,
};

@Injectable()
export class FleetMaintenanceIntelligenceService {
  constructor(private readonly dataSource: DataSource) {}

  async getFleetMaintenanceOverview(
    referenceNow: Date = new Date(),
  ): Promise<FleetMaintenanceOverviewResponseDto> {
    const [
      vehicleRows,
      unavailabilityRows,
      prepOrderRows,
      prepFlagRows,
      inspectionRows,
      returnWarningRows,
      damageRows,
      incidentRows,
      auditLogRows,
    ] = await Promise.all([
      this.queryVehiclesWithRevenue(),
      this.queryUnavailabilityHistory(),
      this.queryPreparationMaintenanceOrders(),
      this.queryActivePreparationFlags(),
      this.queryLatestInspections(),
      this.queryReturnMechanicalWarnings(),
      this.queryDamageRecords(),
      this.queryIncidents(),
      this.queryAuditMaintenanceLogs(),
    ]);

    const vehicles: FleetVehicleHealthDto[] = [];
    const predictions: PredictiveMaintenanceInsightDto[] = [];

    for (const v of vehicleRows) {
      const vUnavail = unavailabilityRows.filter((r) => r.vehicle_id === v.id);
      const vOrders = prepOrderRows.filter((r) => r.vehicle_id === v.id);
      const vPreps = prepFlagRows.filter((r) => r.vehicle_id === v.id);
      const vInspections = inspectionRows.filter((r) => r.vehicle_id === v.id);
      const vReturnWarnings = returnWarningRows.filter(
        (r) => r.vehicle_id === v.id,
      );
      const vDamages = damageRows.filter((r) => r.vehicle_id === v.id);
      const vIncidents = incidentRows.filter((r) => r.vehicle_id === v.id);
      const vAuditLogs = auditLogRows.filter((r) => r.entity_id === v.id);

      const evaluated = this.evaluateVehicleHealth({
        vehicle: v,
        unavailabilities: vUnavail,
        prepOrders: vOrders,
        prepFlags: vPreps,
        inspections: vInspections,
        returnWarnings: vReturnWarnings,
        damages: vDamages,
        incidents: vIncidents,
        auditLogs: vAuditLogs,
        now: referenceNow,
      });

      vehicles.push(evaluated.health);
      predictions.push(...evaluated.predictions);
    }

    // Sort vehicles by operational priority: OVERDUE -> ATTENTION_REQUIRED -> APPROACHING -> INSUFFICIENT_DATA -> HEALTHY
    const statusPriority: Record<VehicleHealthStatus, number> = {
      MAINTENANCE_OVERDUE: 1,
      ATTENTION_REQUIRED: 2,
      MAINTENANCE_APPROACHING: 3,
      INSUFFICIENT_DATA: 4,
      HEALTHY: 5,
    };

    vehicles.sort((a, b) => {
      const diff =
        statusPriority[a.healthStatus] - statusPriority[b.healthStatus];
      if (diff !== 0) return diff;
      return (b.recordedMileageKm ?? 0) - (a.recordedMileageKm ?? 0);
    });

    const severityPriority: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = {
      HIGH: 1,
      MEDIUM: 2,
      LOW: 3,
    };
    predictions.sort(
      (a, b) => severityPriority[a.severity] - severityPriority[b.severity],
    );

    const summary = buildFleetSummaryAnalytics(vehicles);

    return {
      generatedAt: referenceNow.toISOString(),
      serviceIntervalRuleKm: SERVICE_INTERVAL_KM,
      approachingThresholdKm: APPROACHING_THRESHOLD_KM,
      approachingThresholdDays: APPROACHING_THRESHOLD_DAYS,
      summary,
      vehicles,
      predictions,
      methodologyAndLimitations: [
        'Health statuses and maintenance predictions are computed deterministically from verified PostgreSQL records (vehicles.mileage_km, vehicle_unavailability, preparation_maintenance_orders, vehicle_preparations, inspections, inspection_damages, return_inspections, incidents, and audit_logs).',
        'No live OBD-II telemetry, engine sensor streams, or real-time fault codes exist in the database; therefore, the system never fabricates mechanical failure probabilities.',
        'Vehicles lacking baseline inspection records or verified maintenance history are explicitly flagged with data-readiness indicators rather than synthetic predictions.',
        'Operational safety rule: Maintenance alerts and logged service records never automatically block vehicle availability or cancel customer reservations without explicit human administrator approval.',
      ],
    };
  }

  async recordMaintenanceActivity(
    dto: CreateMaintenanceRecordRequestDto,
    actorId?: string,
  ): Promise<{
    recordId: string;
    vehicleHealth: FleetVehicleHealthDto;
  }> {
    const parsedServiceDate = new Date(dto.serviceDate);
    if (Number.isNaN(parsedServiceDate.getTime())) {
      throw new BadRequestException('Invalid serviceDate ISO format.');
    }

    if (dto.nextServiceDueAt) {
      const parsedNextDate = new Date(dto.nextServiceDueAt);
      if (Number.isNaN(parsedNextDate.getTime())) {
        throw new BadRequestException('Invalid nextServiceDueAt ISO format.');
      }
    }

    const vehicleCheck = await this.dataSource.query<
      Array<{ id: string; mileage_km: number | null }>
    >(`SELECT id, mileage_km FROM vehicles WHERE id = $1 LIMIT 1`, [
      dto.vehicleId,
    ]);

    if (vehicleCheck.length === 0) {
      throw new NotFoundException(`Vehicle ${dto.vehicleId} not found.`);
    }

    const recordId = randomUUID();
    const nowIso = new Date().toISOString();

    const payload = {
      recordId,
      category: dto.category,
      title: dto.title.trim(),
      status: dto.status,
      serviceDate: parsedServiceDate.toISOString(),
      completedAt:
        dto.status === 'COMPLETED' ? parsedServiceDate.toISOString() : null,
      mileageAtServiceKm:
        typeof dto.mileageAtServiceKm === 'number'
          ? dto.mileageAtServiceKm
          : null,
      costEur:
        typeof dto.costEur === 'number'
          ? Math.round(dto.costEur * 100) / 100
          : null,
      nextServiceDueAt: dto.nextServiceDueAt
        ? new Date(dto.nextServiceDueAt).toISOString()
        : null,
      nextServiceDueKm:
        typeof dto.nextServiceDueKm === 'number' ? dto.nextServiceDueKm : null,
      notes: dto.notes ? dto.notes.trim() : null,
      recordedAt: nowIso,
    };

    await this.dataSource.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'MAINTENANCE_RECORD_LOGGED', 'vehicle_maintenance', $2, $3::jsonb)`,
      [actorId ?? null, dto.vehicleId, JSON.stringify(payload)],
    );

    // If a COMPLETED service includes a verified odometer reading higher than the current vehicles.mileage_km, update mileage_km safely without touching availability or reservations.
    const currentMileage = vehicleCheck[0].mileage_km ?? 0;
    if (
      dto.status === 'COMPLETED' &&
      typeof dto.mileageAtServiceKm === 'number' &&
      dto.mileageAtServiceKm > currentMileage
    ) {
      await this.dataSource.query(
        `UPDATE vehicles SET mileage_km = $1, updated_at = NOW() WHERE id = $2`,
        [dto.mileageAtServiceKm, dto.vehicleId],
      );
    }

    const overview = await this.getFleetMaintenanceOverview();
    const updatedVehicle = overview.vehicles.find(
      (v) => v.vehicleId === dto.vehicleId,
    );

    if (!updatedVehicle) {
      throw new NotFoundException(
        `Unable to reload health state for vehicle ${dto.vehicleId}.`,
      );
    }

    return {
      recordId,
      vehicleHealth: updatedVehicle,
    };
  }

  evaluateVehicleHealth(params: EvaluateVehicleHealthParams): {
    health: FleetVehicleHealthDto;
    predictions: PredictiveMaintenanceInsightDto[];
  } {
    return evaluateVehicleHealthAnalytics(params);
  }

  private async queryVehiclesWithRevenue(): Promise<VehicleBaseRow[]> {
    return this.dataSource.query<VehicleBaseRow[]>(`
      SELECT
        v.id,
        b.name AS brand_name,
        vm.name AS model_name,
        c.name AS category_name,
        v.manufacture_year,
        v.status::text AS status,
        v.daily_price::text AS daily_price,
        v.mileage_km,
        COUNT(DISTINCT r.id) FILTER (WHERE r.status::text IN ('confirmed', 'active_rental', 'completed', 'converted'))::int AS completed_rentals_count,
        COALESCE(SUM(p.amount) FILTER (WHERE p.paid_at IS NOT NULL AND r.status::text IN ('confirmed', 'active_rental', 'completed', 'converted')), 0)::text AS collected_revenue_eur
      FROM vehicles v
      INNER JOIN vehicle_models vm ON vm.id = v.model_id
      INNER JOIN brands b ON b.id = vm.brand_id
      INNER JOIN categories c ON c.id = vm.category_id
      LEFT JOIN reservations r ON r.vehicle_id = v.id
      LEFT JOIN payments p ON p.reservation_id = r.id
      GROUP BY v.id, b.name, vm.name, c.name
      ORDER BY b.name ASC, vm.name ASC
    `);
  }

  private async queryUnavailabilityHistory(): Promise<UnavailabilityRow[]> {
    return this.dataSource.query<UnavailabilityRow[]>(`
      SELECT
        id,
        vehicle_id,
        starts_at,
        ends_at,
        reason::text AS reason,
        notes,
        created_at,
        'active'::text AS source_kind
      FROM vehicle_unavailability
      UNION ALL
      SELECT
        unavailability_id AS id,
        vehicle_id,
        starts_at,
        ends_at,
        reason::text AS reason,
        notes,
        COALESCE(created_at, released_at) AS created_at,
        'released'::text AS source_kind
      FROM vehicle_unavailability_audit
      ORDER BY starts_at DESC
    `);
  }

  private async queryPreparationMaintenanceOrders(): Promise<
    PreparationOrderRow[]
  > {
    return this.dataSource.query<PreparationOrderRow[]>(`
      SELECT
        id,
        vehicle_id,
        category,
        severity,
        status,
        description,
        repairs,
        scheduled_for,
        completed_at,
        notes,
        created_at
      FROM preparation_maintenance_orders
      ORDER BY created_at DESC
    `);
  }

  private async queryActivePreparationFlags(): Promise<PreparationFlagRow[]> {
    return this.dataSource.query<PreparationFlagRow[]>(`
      SELECT
        id,
        reference,
        vehicle_id,
        status,
        maintenance_required,
        maintenance_completed,
        final_mileage_km,
        block_reason,
        created_at
      FROM vehicle_preparations
      WHERE maintenance_required = true
      ORDER BY created_at DESC
    `);
  }

  private async queryLatestInspections(): Promise<InspectionRow[]> {
    return this.dataSource.query<InspectionRow[]>(`
      SELECT
        i.id,
        res.vehicle_id,
        i.type::text AS type,
        i.performed_at,
        i.mileage_km,
        i.fuel_level_pct,
        i.overall_condition::text AS overall_condition,
        i.notes
      FROM inspections i
      INNER JOIN rentals ren ON ren.id = i.rental_id
      INNER JOIN reservations res ON res.id = ren.reservation_id
      ORDER BY i.performed_at DESC
    `);
  }

  private async queryReturnMechanicalWarnings(): Promise<
    ReturnInspectionWarningRow[]
  > {
    return this.dataSource.query<ReturnInspectionWarningRow[]>(`
      SELECT
        ri.id,
        res.vehicle_id,
        ri.submitted_at,
        ri.mileage_km,
        ri.mechanical_warnings,
        ri.mechanical_notes,
        ri.tires_condition::text AS tires_condition,
        ri.exterior_condition::text AS exterior_condition
      FROM return_inspections ri
      INNER JOIN rentals ren ON ren.id = ri.rental_id
      INNER JOIN reservations res ON res.id = ren.reservation_id
      ORDER BY COALESCE(ri.submitted_at, ri.created_at) DESC
    `);
  }

  private async queryDamageRecords(): Promise<DamageRecordRow[]> {
    return this.dataSource.query<DamageRecordRow[]>(`
      SELECT
        id.id,
        res.vehicle_id,
        'INSPECTION_DAMAGE'::text AS source_type,
        id.vehicle_zone,
        id.description,
        id.severity::text AS severity,
        id.estimated_repair_cost::text AS estimated_repair_cost,
        i.performed_at AS recorded_at
      FROM inspection_damages id
      INNER JOIN inspections i ON i.id = id.inspection_id
      INNER JOIN rentals ren ON ren.id = i.rental_id
      INNER JOIN reservations res ON res.id = ren.reservation_id
      UNION ALL
      SELECT
        rd.id,
        vr.vehicle_id,
        'RETURN_DAMAGE'::text AS source_type,
        rd.vehicle_zone,
        rd.description,
        rd.severity,
        NULL::text AS estimated_repair_cost,
        rd.created_at AS recorded_at
      FROM return_damages rd
      INNER JOIN vehicle_returns vr ON vr.id = rd.return_id
      UNION ALL
      SELECT
        ind.id,
        inc.vehicle_id,
        'INCIDENT_DAMAGE'::text AS source_type,
        ind.vehicle_zone,
        ind.description,
        ind.severity,
        NULL::text AS estimated_repair_cost,
        ind.created_at AS recorded_at
      FROM incident_damages ind
      INNER JOIN incidents inc ON inc.id = ind.incident_id
      ORDER BY recorded_at DESC
    `);
  }

  private async queryIncidents(): Promise<IncidentRow[]> {
    return this.dataSource.query<IncidentRow[]>(`
      SELECT
        id,
        reference,
        vehicle_id,
        incident_type,
        severity,
        status,
        description,
        occurred_at
      FROM incidents
      ORDER BY occurred_at DESC
    `);
  }

  private async queryAuditMaintenanceLogs(): Promise<AuditMaintenanceLogRow[]> {
    return this.dataSource.query<AuditMaintenanceLogRow[]>(`
      SELECT
        id::text AS id,
        entity_id::text AS entity_id,
        action,
        new_values,
        created_at
      FROM audit_logs
      WHERE entity_type = 'vehicle_maintenance'
        AND entity_id IS NOT NULL
      ORDER BY created_at DESC
    `);
  }
}
