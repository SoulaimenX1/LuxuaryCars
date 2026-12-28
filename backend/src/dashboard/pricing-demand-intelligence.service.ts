import { includedVatCents, loadPlatformRules } from '../settings/platform-rules.js';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DynamicPricingService } from '../pricing/dynamic-pricing.service.js';
import { VehiclesService } from '../vehicles/vehicles.service.js';
import type {
  ApplyPricingRecommendationDto,
  DismissPricingRecommendationDto,
  PricingDemandOverviewQueryDto,
  PricingDemandOverviewResponseDto,
  RollbackPricingRuleDto,
  ScopedPricingRuleDto,
  SimulatePricingRecommendationDto,
  SimulationResultDto,
} from './dto/pricing-demand.dto.js';
import {
  buildCategoryBreakdown,
  buildDataReadiness,
  buildDemandForecasts,
  buildSeasonalityInsight,
  buildSmartPricingRecommendations,
  buildTimeline,
  buildUpcomingPressure,
  estimateVehicleElasticity,
  isCommittedStatus,
  isPipelineStatus,
  isPriceFrictionLostStatus,
  type ReservationDbRow,
  type VehicleDbRow,
  type VehicleEnrichmentSignals,
} from './pricing-demand.analytics.js';

@Injectable()
export class PricingDemandIntelligenceService {
  private readonly logger = new Logger(PricingDemandIntelligenceService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly vehiclesService: VehiclesService,
    @Optional() private readonly dynamicPricingService?: DynamicPricingService,
  ) {}

  private async checkIsEnabled(): Promise<boolean> {
    try {
      const rows = await this.dataSource.query(
        `SELECT value FROM platform_settings WHERE key = 'predictive_analytics_enabled' LIMIT 1`,
      );
      if (rows?.[0]?.value !== undefined) {
        return rows[0].value === 'true';
      }
    } catch {
      // Graceful fallback to env flag
    }
    return process.env.ENABLE_PREDICTIVE_ANALYTICS === 'true';
  }

  private async getStoredRules(): Promise<ScopedPricingRuleDto[]> {
    if (this.dynamicPricingService) {
      return this.dynamicPricingService.getApprovedPricingRules();
    }
    try {
      const rows = await this.dataSource.query(
        `SELECT value FROM platform_settings WHERE key = 'approved_pricing_rules' LIMIT 1`,
      );
      if (rows?.[0]?.value) {
        return JSON.parse(rows[0].value) as ScopedPricingRuleDto[];
      }
    } catch (err) {
      this.logger.warn(`Could not load approved_pricing_rules: ${err instanceof Error ? err.message : String(err)}`);
    }
    return [];
  }

  private async saveStoredRules(rules: ScopedPricingRuleDto[]): Promise<void> {
    if (this.dynamicPricingService) {
      return this.dynamicPricingService.saveApprovedPricingRules(rules);
    }
    await this.dataSource.query(
      `INSERT INTO platform_settings (key, value, category, description, updated_at)
       VALUES ('approved_pricing_rules', $1, 'pricing', 'P7.1 Approved Scoped Pricing Rules', NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(rules)],
    );
  }

  private async getDismissedRecommendations(): Promise<
    Array<{ recommendationId: string; dismissedAt: string; reason?: string }>
  > {
    try {
      const rows = await this.dataSource.query(
        `SELECT value FROM platform_settings WHERE key = 'dismissed_pricing_recommendations' LIMIT 1`,
      );
      if (rows?.[0]?.value) {
        return JSON.parse(rows[0].value);
      }
    } catch (err) {
      this.logger.warn(`Could not load dismissed_pricing_recommendations: ${err instanceof Error ? err.message : String(err)}`);
    }
    return [];
  }

  private async saveDismissedRecommendations(
    items: Array<{ recommendationId: string; dismissedAt: string; reason?: string }>,
  ): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO platform_settings (key, value, category, description, updated_at)
       VALUES ('dismissed_pricing_recommendations', $1, 'pricing', 'P7.1 Dismissed Pricing Recommendations', NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(items)],
    );
  }

  async getApprovedPricingRules(): Promise<ScopedPricingRuleDto[]> {
    return this.getStoredRules();
  }

  async getPricingDemandOverview(
    query?: PricingDemandOverviewQueryDto,
  ): Promise<PricingDemandOverviewResponseDto> {
    const [vehicles, reservations, locationsCount, enabled, storedRules, dismissedRecs, enrichmentMap] =
      await Promise.all([
        this.fetchActiveVehicles(),
        this.fetchReservations(query?.from, query?.to),
        this.fetchOperationalLocationsCount(),
        this.checkIsEnabled(),
        this.getStoredRules(),
        this.getDismissedRecommendations(),
        this.fetchVehicleEnrichmentMap(),
      ]);

    const now = new Date();
    const dataReadiness = buildDataReadiness(
      reservations,
      vehicles.length,
      locationsCount,
    );

    const timeline = buildTimeline(reservations);
    const categories = buildCategoryBreakdown(
      vehicles,
      reservations,
      dataReadiness.historicalDaysObserved,
    );
    const upcomingPressure = buildUpcomingPressure(
      vehicles,
      reservations,
      categories,
      now,
    );
    const forecasts = buildDemandForecasts(
      reservations,
      dataReadiness,
      upcomingPressure,
      categories,
      now,
    );
    const recommendations = buildSmartPricingRecommendations(
      vehicles,
      categories,
      reservations,
      storedRules,
      dismissedRecs,
      enrichmentMap,
      now,
    );
    const seasonality = buildSeasonalityInsight(
      dataReadiness.historicalDaysObserved,
      reservations,
      now,
    );

    return {
      enabled,
      dataReadiness,
      timeline,
      categories,
      upcomingPressure,
      forecasts,
      recommendations,
      seasonality,
      generatedAt: now.toISOString(),
    };
  }

  async simulateRecommendation(
    recommendationId: string,
    dto: SimulatePricingRecommendationDto,
  ): Promise<SimulationResultDto> {
    const rawPlate = dto.licensePlate?.trim().toUpperCase();
    let vehicleRows: VehicleDbRow[] = [];

    if (rawPlate) {
      const queriedRows = await this.dataSource.query(
        `SELECT v.id, v.license_plate, v.daily_price, v.status, v.manufacture_year,
                m.name AS model_name, b.name AS brand_name,
                c.id AS category_id, c.name AS category_name
         FROM vehicles v
         JOIN vehicle_models m ON m.id = v.model_id
         JOIN brands b ON b.id = m.brand_id
         JOIN categories c ON c.id = m.category_id
         WHERE UPPER(v.license_plate) = $1 LIMIT 1`,
        [rawPlate],
      );
      if (Array.isArray(queriedRows) && queriedRows.length > 0) {
        const exactPlateMatch = queriedRows.find(
          (r) => String(r.license_plate || '').trim().toUpperCase() === rawPlate,
        );
        vehicleRows = exactPlateMatch ? [exactPlateMatch] : queriedRows;
      }
    }

    if (!vehicleRows || vehicleRows.length === 0) {
      const allVehicles = await this.fetchActiveVehicles();
      const match = allVehicles.find(
        (v) =>
          v.id === recommendationId ||
          recommendationId.includes(v.license_plate.replace(/[^A-Z0-9]/g, '')),
      );
      if (match) {
        vehicleRows = [match];
      } else if (allVehicles.length > 0) {
        vehicleRows = [allVehicles[0]];
      } else {
        throw new NotFoundException('Vehicle not found for simulation');
      }
    }

    const vehicle = vehicleRows[0];
    const currentPrice = Number(vehicle.daily_price);
    const simulatedPrice = dto.simulatedDailyPrice
      ? Number(dto.simulatedDailyPrice)
      : Math.round(currentPrice * 1.05);

    if (simulatedPrice < 50 || simulatedPrice > 50000) {
      throw new BadRequestException('Simulated daily price must be between €50 and €50,000');
    }
    const shiftRatio = Math.abs(simulatedPrice - currentPrice) / currentPrice;
    if (shiftRatio > 0.5) {
      throw new BadRequestException('Simulated price variance exceeds maximum single-step 50% guardrail');
    }

    const rentalDays = dto.rentalDays || 3;
    const now = new Date();
    const startDate = dto.startDate
      ? new Date(dto.startDate.includes('T') ? dto.startDate : `${dto.startDate}T10:00:00Z`)
      : new Date(now.getTime() + 86400000);
    const safeStartDate = Number.isNaN(startDate.getTime())
      ? new Date(now.getTime() + 86400000)
      : startDate;
    const endDate = new Date(safeStartDate.getTime() + rentalDays * 86400000);

    let currentGrossTotal = currentPrice * rentalDays;
    let simulatedGrossTotal = simulatedPrice * rentalDays;
    let dynamicPricingActive = false;
    const { vatRatePercentage } = await loadPlatformRules(this.dataSource);
    let breakdownDetails = {
      baseDailyRate: simulatedPrice,
      effectiveDailyRate: simulatedPrice,
      durationDiscountAmount: 0,
      taxesAmount: includedVatCents(simulatedGrossTotal, vatRatePercentage),
      adjustments: [] as Array<{ code: string; label: string; percentage: number; amount: number }>,
    };

    const scenarioDefs = [
      { days: 1, label: 'Single Day Hire (1D)' },
      { days: 3, label: 'Extended Weekend (3D)' },
      { days: 7, label: 'Weekly Privilege (7D)' },
      { days: 14, label: 'Fortnightly Grand Hire (14D)' },
      { days: 30, label: 'Monthly Executive (30D)' },
    ];
    const variancePercent = Number((((simulatedPrice - currentPrice) / currentPrice) * 100).toFixed(1));

    let scenarios = scenarioDefs.map(({ days, label }) => {
      const cTot = currentPrice * days;
      const sTot = simulatedPrice * days;
      return {
        days,
        label,
        currentGrossTotal: cTot,
        simulatedGrossTotal: sTot,
        difference: sTot - cTot,
        variancePercent,
      };
    });

    if (this.dynamicPricingService) {
      try {
        dynamicPricingActive = this.dynamicPricingService.isEnabled();

        const [currentCalc, simCalc, ...scenarioPairs] = await Promise.all([
          this.dynamicPricingService.calculate({
            vehicleId: vehicle.id,
            baseDailyPriceCents: Math.round(currentPrice * 100),
            pickupAt: safeStartDate,
            returnAt: endDate,
            rentalDays,
            categoryName: vehicle.category_name,
          }),
          this.dynamicPricingService.calculate({
            vehicleId: vehicle.id,
            baseDailyPriceCents: Math.round(simulatedPrice * 100),
            pickupAt: safeStartDate,
            returnAt: endDate,
            rentalDays,
            categoryName: vehicle.category_name,
          }),
          ...scenarioDefs.map(async ({ days, label }) => {
            const scEnd = new Date(safeStartDate.getTime() + days * 86400000);
            const [cSc, sSc] = await Promise.all([
              this.dynamicPricingService!.calculate({
                vehicleId: vehicle.id,
                baseDailyPriceCents: Math.round(currentPrice * 100),
                pickupAt: safeStartDate,
                returnAt: scEnd,
                rentalDays: days,
                categoryName: vehicle.category_name,
              }),
              this.dynamicPricingService!.calculate({
                vehicleId: vehicle.id,
                baseDailyPriceCents: Math.round(simulatedPrice * 100),
                pickupAt: safeStartDate,
                returnAt: scEnd,
                rentalDays: days,
                categoryName: vehicle.category_name,
              }),
            ]);
            const cTot = Math.round((cSc.baseAmountCents - cSc.discountAmountCents) / 100);
            const sTot = Math.round((sSc.baseAmountCents - sSc.discountAmountCents) / 100);
            return {
              days,
              label,
              currentGrossTotal: cTot,
              simulatedGrossTotal: sTot,
              difference: sTot - cTot,
              variancePercent,
            };
          }),
        ]);

        currentGrossTotal = Math.round(
          (currentCalc.baseAmountCents - currentCalc.discountAmountCents) / 100,
        );
        simulatedGrossTotal = Math.round(
          (simCalc.baseAmountCents - simCalc.discountAmountCents) / 100,
        );
        scenarios = scenarioPairs;

        breakdownDetails = {
          baseDailyRate: simulatedPrice,
          effectiveDailyRate: Math.round(simCalc.effectiveDailyPriceCents / 100),
          durationDiscountAmount: Math.round(simCalc.durationDiscountCents / 100),
          taxesAmount: Math.round(
            Number(simCalc.breakdown?.taxes?.amount ?? includedVatCents(simulatedGrossTotal, vatRatePercentage)),
          ),
          adjustments: (simCalc.breakdown?.adjustments || []).map((a) => ({
            code: a.code,
            label: a.label,
            percentage: a.percentage,
            amount: Math.round(Number(a.amount) || 0),
          })),
        };
      } catch (err) {
        this.logger.warn(`DynamicPricingService simulation fallback: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const varianceTotal = simulatedGrossTotal - currentGrossTotal;

    // Empirical price-elasticity projection for monthly RevPAM simulation
    let confirmedCount = 0;
    let lostCount = 0;
    let validBookingsCount = 0;
    let avgDays = 3;
    try {
      const resRows = (await this.fetchReservations()) as ReservationDbRow[];
      const vehRes = resRows.filter((r) => r.vehicle_id === vehicle.id);
      let daysSum = 0;
      for (const r of vehRes) {
        if (isCommittedStatus(r.status)) {
          confirmedCount += 1;
          validBookingsCount += 1;
          daysSum += Math.max(1, Number(r.rental_days) || 1);
        } else if (isPipelineStatus(r.status)) {
          validBookingsCount += 1;
          daysSum += Math.max(1, Number(r.rental_days) || 1);
        } else if (isPriceFrictionLostStatus(r.status)) {
          lostCount += 1;
        }
      }
      if (validBookingsCount > 0) {
        avgDays = Math.max(1.5, daysSum / validBookingsCount);
      }
    } catch {
      // Safe fallback to category baseline elasticity
    }

    const estimatedElasticity = estimateVehicleElasticity(
      vehicle.category_name,
      confirmedCount,
      lostCount,
    );
    const projectedDemandDeltaPercent = Number(
      (estimatedElasticity * (variancePercent / 100) * 100).toFixed(1),
    );
    const baselineMonthlyBookings = Math.max(0.6, validBookingsCount * 0.75);
    const projectedMonthlyRevenueCurrent = Math.round(
      baselineMonthlyBookings * avgDays * currentPrice,
    );
    const projectedMonthlyRevenueSimulated = Math.round(
      baselineMonthlyBookings *
        Math.max(0.2, 1 + projectedDemandDeltaPercent / 100) *
        avgDays *
        simulatedPrice,
    );
    const projectedMonthlyRevenueDelta =
      projectedMonthlyRevenueSimulated - projectedMonthlyRevenueCurrent;

    return {
      recommendationId,
      vehicleId: vehicle.id,
      licensePlate: vehicle.license_plate,
      brand: vehicle.brand_name,
      model: vehicle.model_name,
      category: vehicle.category_name,
      currentDailyPrice: currentPrice,
      simulatedDailyPrice: simulatedPrice,
      variancePercent,
      rentalDays,
      currentGrossTotal,
      simulatedGrossTotal,
      varianceTotal,
      dynamicPricingActive,
      estimatedElasticity,
      projectedDemandDeltaPercent,
      projectedMonthlyRevenueCurrent,
      projectedMonthlyRevenueSimulated,
      projectedMonthlyRevenueDelta,
      simulationStartDate: safeStartDate.toISOString().slice(0, 10),
      breakdown: breakdownDetails,
      scenarios,
      calculatedAt: new Date().toISOString(),
    };
  }

  async applyRecommendation(
    recommendationId: string,
    licensePlate: string,
    dto: ApplyPricingRecommendationDto,
    actorId?: string,
  ): Promise<{
    success: boolean;
    ruleId?: string;
    recommendationId: string;
    licensePlate: string;
    oldDailyPrice: number;
    newDailyPrice: number;
    appliedAt: string;
    auditLogId?: string;
  }> {
    const cleanPlate = (licensePlate || dto.licensePlate || '').trim().toUpperCase();
    if (!cleanPlate) {
      throw new BadRequestException('License plate is required to apply recommendation');
    }

    const vehicleRows = await this.dataSource.query(
      `SELECT id, license_plate, daily_price, status FROM vehicles WHERE UPPER(license_plate) = $1`,
      [cleanPlate],
    );

    if (!vehicleRows || vehicleRows.length === 0) {
      throw new NotFoundException(
        `Vehicle with license plate ${cleanPlate} not found`,
      );
    }

    const vehicle = vehicleRows[0];
    const oldPrice = Number(vehicle.daily_price);
    const newPrice = Number(dto.approvedPrice);

    if (newPrice <= 0 || !Number.isFinite(newPrice)) {
      throw new BadRequestException('Approved price must be a positive number');
    }

    // Safety guardrail: do not allow price shifts greater than +/- 50% in a single advisory action
    const shiftRatio = Math.abs(newPrice - oldPrice) / oldPrice;
    if (shiftRatio > 0.5) {
      throw new BadRequestException(
        `Approved price variance of ${(shiftRatio * 100).toFixed(
          1,
        )}% exceeds the maximum allowable single-step safety guardrail (50%).`,
      );
    }

    // Update vehicle through existing sanctioned VehiclesService
    await this.vehiclesService.updateVehicle(cleanPlate, {
      dailyPrice: newPrice,
    });

    const nowIso = new Date().toISOString();
    const ruleId = `RULE-${cleanPlate.replace(/[^A-Z0-9]/g, '')}-${Date.now().toString(36).toUpperCase()}`;

    const scopedRule: ScopedPricingRuleDto = {
      ruleId,
      recommendationId,
      vehicleId: vehicle.id,
      licensePlate: cleanPlate,
      brand: vehicle.brand_name || '',
      model: vehicle.model_name || '',
      category: vehicle.category_name || '',
      originalDailyPrice: oldPrice,
      approvedDailyPrice: newPrice,
      variancePercent: Number((((newPrice - oldPrice) / oldPrice) * 100).toFixed(1)),
      startDate: dto.startDate || nowIso.slice(0, 10),
      endDate: dto.endDate,
      adminReason: dto.adminReason?.trim() || 'Smart Pricing Recommendation Approved',
      approvedBy: actorId,
      appliedAt: nowIso,
      status: 'active',
    };

    try {
      const existingRules = await this.getStoredRules();
      existingRules.unshift(scopedRule);
      await this.saveStoredRules(existingRules);
    } catch (saveErr) {
      this.logger.warn(`Could not save rule to platform_settings: ${saveErr instanceof Error ? saveErr.message : String(saveErr)}`);
    }

    const auditPayload = {
      ruleId,
      recommendationId,
      oldDailyPrice: oldPrice,
      newDailyPrice: newPrice,
      variancePercent: ((newPrice - oldPrice) / oldPrice) * 100,
      adminReason: dto.adminReason?.trim() || 'Smart Pricing Recommendation Approved',
      approvedAt: nowIso,
      startDate: scopedRule.startDate,
      endDate: scopedRule.endDate,
    };

    let auditLogId: string | undefined;
    try {
      const auditRes = await this.dataSource.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
         VALUES ($1, 'SMART_PRICING_RECOMMENDATION_APPROVED', 'vehicle', $2, $3::jsonb, $4::jsonb)
         RETURNING id`,
        [
          actorId ?? null,
          vehicle.id,
          JSON.stringify({ daily_price: oldPrice }),
          JSON.stringify(auditPayload),
        ],
      );
      if (auditRes?.[0]?.id) {
        auditLogId = String(auditRes[0].id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to insert audit log for price change: ${msg}`);
    }

    return {
      success: true,
      ruleId,
      recommendationId,
      licensePlate: cleanPlate,
      oldDailyPrice: oldPrice,
      newDailyPrice: newPrice,
      appliedAt: nowIso,
      auditLogId,
    };
  }

  async dismissRecommendation(
    recommendationId: string,
    dto: DismissPricingRecommendationDto,
    actorId?: string,
  ): Promise<{ success: boolean; recommendationId: string; dismissedAt: string }> {
    const dismissed = await this.getDismissedRecommendations();
    const nowIso = new Date().toISOString();

    const existingIdx = dismissed.findIndex((d) => d.recommendationId === recommendationId);
    if (existingIdx >= 0) {
      dismissed[existingIdx] = {
        recommendationId,
        dismissedAt: nowIso,
        reason: dto.reason?.trim(),
      };
    } else {
      dismissed.push({
        recommendationId,
        dismissedAt: nowIso,
        reason: dto.reason?.trim(),
      });
    }

    await this.saveDismissedRecommendations(dismissed);

    try {
      await this.dataSource.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
         VALUES ($1, 'SMART_PRICING_RECOMMENDATION_DISMISSED', 'pricing_recommendation', NULL, NULL, $2::jsonb)`,
        [
          actorId ?? null,
          JSON.stringify({ recommendationId, reason: dto.reason || 'Dismissed by administrator', dismissedAt: nowIso }),
        ],
      );
    } catch (err) {
      this.logger.warn(`Failed to insert audit log for dismissed recommendation: ${err instanceof Error ? err.message : String(err)}`);
    }

    return {
      success: true,
      recommendationId,
      dismissedAt: nowIso,
    };
  }

  async rollbackPricingRule(
    ruleId: string,
    dto: RollbackPricingRuleDto,
    actorId?: string,
  ): Promise<{ success: boolean; rule: ScopedPricingRuleDto; auditLogId?: string }> {
    const rules = await this.getStoredRules();
    const rule = rules.find((r) => r.ruleId === ruleId);

    if (!rule) {
      throw new NotFoundException(`Pricing rule ${ruleId} not found`);
    }

    if (rule.status === 'rolled_back') {
      throw new BadRequestException(`Pricing rule ${ruleId} is already rolled back`);
    }

    // Restore original daily price on vehicle
    await this.vehiclesService.updateVehicle(rule.licensePlate, {
      dailyPrice: rule.originalDailyPrice,
    });

    const nowIso = new Date().toISOString();
    rule.status = 'rolled_back';
    rule.rolledBackAt = nowIso;
    rule.rolledBackBy = actorId;
    rule.rollbackReason = dto.reason?.trim() || 'Administrative rollback';

    await this.saveStoredRules(rules);

    let auditLogId: string | undefined;
    try {
      const auditRes = await this.dataSource.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
         VALUES ($1, 'SMART_PRICING_RULE_ROLLED_BACK', 'pricing_rule', NULL, $2::jsonb, $3::jsonb)
         RETURNING id`,
        [
          actorId ?? null,
          JSON.stringify({ dailyPrice: rule.approvedDailyPrice }),
          JSON.stringify({
            ruleId: rule.ruleId,
            restoredDailyPrice: rule.originalDailyPrice,
            rollbackReason: rule.rollbackReason,
            rolledBackAt: nowIso,
          }),
        ],
      );
      if (auditRes?.[0]?.id) {
        auditLogId = String(auditRes[0].id);
      }
    } catch (err) {
      this.logger.warn(`Failed to insert audit log for rule rollback: ${err instanceof Error ? err.message : String(err)}`);
    }

    return {
      success: true,
      rule,
      auditLogId,
    };
  }

  // =========================================================================
  // DATABASE QUERIES (PARAMETERIZED & SAFE)
  // =========================================================================

  private async fetchActiveVehicles(): Promise<VehicleDbRow[]> {
    return this.dataSource.query(
      `SELECT v.id, v.license_plate, v.daily_price, v.status, v.manufacture_year,
              m.name AS model_name, b.id AS brand_id, b.name AS brand_name, b.logo_url AS brand_logo_url,
              c.id AS category_id, c.name AS category_name,
              vi.storage_path AS primary_image_url
       FROM vehicles v
       JOIN vehicle_models m ON m.id = v.model_id
       JOIN brands b ON b.id = m.brand_id
       JOIN categories c ON c.id = m.category_id
       LEFT JOIN LATERAL (
         SELECT storage_path FROM vehicle_images
         WHERE vehicle_id = v.id AND media_type = 'image'
         ORDER BY is_primary DESC, sort_order ASC, created_at ASC
         LIMIT 1
       ) vi ON true
       WHERE v.status = 'active'
       ORDER BY c.name ASC, b.name ASC, m.name ASC`,
    );
  }

  private async fetchReservations(
    from?: string,
    to?: string,
  ): Promise<ReservationDbRow[]> {
    let sql = `
      SELECT id, reservation_number, vehicle_id, pickup_at, return_at,
             rental_days, daily_price, total_amount, status, created_at
      FROM reservations
    `;
    const params: unknown[] = [];

    if (from && to) {
      sql += ` WHERE created_at >= $1::timestamptz AND created_at <= $2::timestamptz`;
      params.push(`${from}T00:00:00Z`, `${to}T23:59:59Z`);
    } else if (from) {
      sql += ` WHERE created_at >= $1::timestamptz`;
      params.push(`${from}T00:00:00Z`);
    } else if (to) {
      sql += ` WHERE created_at <= $1::timestamptz`;
      params.push(`${to}T23:59:59Z`);
    }

    sql += ` ORDER BY created_at ASC`;
    return this.dataSource.query(sql, params);
  }

  private async fetchVehicleEnrichmentMap(): Promise<Map<string, VehicleEnrichmentSignals>> {
    const map = new Map<string, VehicleEnrichmentSignals>();
    const ensure = (vehicleId: string): VehicleEnrichmentSignals => {
      let item = map.get(vehicleId);
      if (!item) {
        item = {
          vehicleId,
          favoriteCount: 0,
          reviewCount: 0,
          averageRating: null,
          blockedDaysObserved: 0,
          blockedDays30d: 0,
          maintenanceCount: 0,
        };
        map.set(vehicleId, item);
      }
      return item;
    };

    const [favRows, reviewRows, unavailRows, maintRows] = await Promise.all([
      this.safeQuery<Array<{ vehicle_id: string; fav_cnt: string | number }>>(
        `SELECT vehicle_id, COUNT(*)::int AS fav_cnt FROM favorite_vehicles GROUP BY vehicle_id`,
      ),
      this.safeQuery<Array<{ vehicle_id: string; rev_cnt: string | number; avg_rating: string | number }>>(
        `SELECT vehicle_id, COUNT(*)::int AS rev_cnt, ROUND(AVG(rating)::numeric, 2) AS avg_rating FROM vehicle_reviews GROUP BY vehicle_id`,
      ),
      this.safeQuery<Array<{ vehicle_id: string; starts_at: Date | string; ends_at: Date | string }>>(
        `SELECT vehicle_id, starts_at, ends_at FROM vehicle_unavailability`,
      ),
      this.safeQuery<Array<{ vehicle_id: string; mnt_cnt: string | number }>>(
        `SELECT vehicle_id, COUNT(*)::int AS mnt_cnt FROM vehicle_maintenance_logs GROUP BY vehicle_id`,
      ),
    ]);

    for (const r of favRows) {
      ensure(r.vehicle_id).favoriteCount = Number(r.fav_cnt) || 0;
    }
    for (const r of reviewRows) {
      const target = ensure(r.vehicle_id);
      target.reviewCount = Number(r.rev_cnt) || 0;
      target.averageRating = r.avg_rating !== null && r.avg_rating !== undefined ? Number(r.avg_rating) : null;
    }

    const nowMs = Date.now();
    const fwd30Ms = nowMs + 30 * 86_400_000;
    const past30Ms = nowMs - 30 * 86_400_000;
    for (const u of unavailRows) {
      const sMs = new Date(u.starts_at).getTime();
      const eMs = new Date(u.ends_at).getTime();
      if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) continue;
      const target = ensure(u.vehicle_id);
      if (eMs >= past30Ms && sMs <= nowMs) {
        const overlap = Math.min(nowMs, eMs) - Math.max(past30Ms, sMs);
        target.blockedDaysObserved += Math.max(0, Math.round(overlap / 86_400_000));
      }
      if (eMs >= nowMs && sMs <= fwd30Ms) {
        const overlap = Math.min(fwd30Ms, eMs) - Math.max(nowMs, sMs);
        target.blockedDays30d += Math.max(0, Math.round(overlap / 86_400_000));
      }
    }

    for (const m of maintRows) {
      ensure(m.vehicle_id).maintenanceCount = Number(m.mnt_cnt) || 0;
    }

    return map;
  }

  private async safeQuery<T = unknown[]>(sql: string): Promise<T> {
    try {
      const res = await this.dataSource.query(sql);
      return (Array.isArray(res) ? res : []) as unknown as T;
    } catch {
      return [] as unknown as T;
    }
  }

  private async fetchOperationalLocationsCount(): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS cnt
       FROM rental_locations
       WHERE enabled = TRUE AND category = 'showroom' AND code NOT LIKE 'DEMO-%'`,
    );
    return Number(rows?.[0]?.cnt || 1);
  }
}
