import type {
  DataReadinessAssessmentDto,
  DemandCategoryBreakdownDto,
  DemandForecastDto,
  DemandTimelinePointDto,
  PricingSignalContributionDto,
  ScopedPricingRuleDto,
  SeasonalityInsightDto,
  SmartPricingRecommendationDto,
  UpcomingDemandPressureDto,
} from './dto/pricing-demand.dto.js';

export interface VehicleDbRow {
  id: string;
  license_plate: string;
  daily_price: string;
  status: string;
  manufacture_year: number;
  model_name: string;
  brand_id?: string | null;
  brand_name: string;
  brand_logo_url?: string | null;
  category_id: string;
  category_name: string;
  primary_image_url?: string;
}

export interface ReservationDbRow {
  id: string;
  reservation_number: string;
  vehicle_id: string;
  pickup_at: Date;
  return_at: Date;
  rental_days: number;
  daily_price: string;
  total_amount: string;
  status: string;
  created_at: Date;
}

export interface VehicleEnrichmentSignals {
  vehicleId: string;
  favoriteCount: number;
  reviewCount: number;
  averageRating: number | null;
  blockedDaysObserved: number;
  blockedDays30d: number;
  maintenanceCount: number;
}

const MS_PER_DAY = 86_400_000;
const COMMITTED_STATUSES = new Set(['completed', 'confirmed', 'active_rental', 'converted']);
const PIPELINE_STATUSES = new Set(['pending', 'awaiting_payment']);
const PRICE_FRICTION_LOST_STATUSES = new Set(['cancelled_unpaid', 'expired', 'cancelled']);
const ALL_LOST_STATUSES = new Set(['cancelled_unpaid', 'expired', 'cancelled', 'rejected', 'no_show']);

export function isCommittedStatus(status: string): boolean {
  return COMMITTED_STATUSES.has((status || '').toLowerCase());
}

export function isPipelineStatus(status: string): boolean {
  return PIPELINE_STATUSES.has((status || '').toLowerCase());
}

export function isLostStatus(status: string): boolean {
  return ALL_LOST_STATUSES.has((status || '').toLowerCase());
}

export function isPriceFrictionLostStatus(status: string): boolean {
  return PRICE_FRICTION_LOST_STATUSES.has((status || '').toLowerCase());
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundToLuxuryStep(price: number): number {
  const safe = Math.max(50, Math.min(50_000, price));
  if (safe < 1500) return Math.round(safe / 25) * 25;
  if (safe < 5000) return Math.round(safe / 50) * 50;
  if (safe < 15000) return Math.round(safe / 100) * 100;
  return Math.round(safe / 250) * 250;
}

export interface SeasonalityProfile {
  monthName: string;
  phase: string;
  index: number;
  nextPeakWindow: string;
  benchmarkSummary: string;
}

/**
 * Resolve Budapest / Central European luxury fleet seasonality for any calendar date.
 */
export function getSeasonalityProfileForDate(date: Date): SeasonalityProfile {
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const monthName = date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });

  if ((month === 12 && day >= 20) || (month === 1 && day <= 5)) {
    return {
      monthName,
      phase: 'Festive & New Year Luxury Peak (Central Europe / Budapest)',
      index: 1.22,
      nextPeakWindow: 'Current Festive Peak (through Jan 5); next surge begins Apr 1',
      benchmarkSummary:
        'Year-end luxury charter demand peaks around 1.20–1.25× index across flagship Hypercars, Limousines, and Executive SUVs before moderating in mid-January.',
    };
  }

  if ((month === 6 && day >= 15) || month === 7 || month === 8 || (month === 9 && day <= 15)) {
    const isF1Corridor = (month === 7 && day >= 15) || (month === 8 && day <= 25);
    return {
      monthName,
      phase: isF1Corridor
        ? 'Peak Summer & Grand Prix Corridor (Budapest)'
        : 'Summer Grand Touring Peak (Central Europe / Budapest)',
      index: isF1Corridor ? 1.28 : 1.18,
      nextPeakWindow: 'Active Summer Peak (Jun 15 – Sep 15)',
      benchmarkSummary:
        'European luxury fleet benchmarks reach peak utilization (1.18–1.35× index) during Summer touring and the Budapest Formula 1 corridor, with strong rate elasticity on flagship exotics.',
    };
  }

  if (month === 4 || month === 5 || (month === 6 && day < 15)) {
    return {
      monthName,
      phase: 'Spring Touring Shoulder Season (Central Europe / Budapest)',
      index: 1.06,
      nextPeakWindow: 'Summer Peak starts Jun 15 (1.18–1.28×)',
      benchmarkSummary:
        'Spring corporate travel and early Mediterranean charters lift luxury fleet demand slightly above neutral baseline (1.04–1.08× index) ahead of the Jun 15 Summer surge.',
    };
  }

  if ((month === 9 && day > 15) || month === 10) {
    return {
      monthName,
      phase: 'Autumn Heritage Shoulder Season (Central Europe / Budapest)',
      index: 1.04,
      nextPeakWindow: 'Winter Festive Surge begins Dec 20 (1.22×)',
      benchmarkSummary:
        'Early autumn executive travel and weekend grand touring sustain slightly elevated baseline demand (1.02–1.06× index) prior to November cooling.',
    };
  }

  if (month === 11 || (month === 12 && day < 20)) {
    return {
      monthName,
      phase: 'Late Autumn Shoulder Season (Central Europe / Budapest)',
      index: 0.85,
      nextPeakWindow: 'Winter Festive Peak Dec 20 – Jan 5 (1.22×)',
      benchmarkSummary:
        'European luxury automotive benchmarks show summer peak indices (1.18–1.35) and December holiday peaks (1.22), while Nov 1 – Dec 19 operates in a quieter value shoulder band (0.82–0.88).',
    };
  }

  return {
    monthName,
    phase: 'Winter Value Season (Central Europe / Budapest)',
    index: 0.88,
    nextPeakWindow: 'Spring Shoulder starts Apr 1 (1.06×)',
    benchmarkSummary:
      'Post-holiday Q1 months track below annual average utilization (0.85–0.92×), favoring targeted trial pricing on Executive Sedans and Luxury SUVs.',
  };
}

/** Average seasonal index across an upcoming calendar horizon [startDate .. startDate + horizonDays). */
export function getHorizonSeasonalityFactor(startDate: Date, horizonDays: number): {
  avgSeasonalIndex: number;
  weekendDensity: number;
} {
  const days = Math.max(1, horizonDays);
  let seasonSum = 0;
  let weekendDays = 0;

  for (let i = 0; i < days; i++) {
    const d = new Date(startDate.getTime() + i * MS_PER_DAY);
    seasonSum += getSeasonalityProfileForDate(d).index;
    const dow = d.getUTCDay();
    if (dow === 5 || dow === 6 || dow === 0) weekendDays += 1;
  }

  return {
    avgSeasonalIndex: Number((seasonSum / days).toFixed(3)),
    weekendDensity: Number((weekendDays / days).toFixed(3)),
  };
}

/** Estimate category-level and vehicle-adjusted constant price elasticity of demand. */
export function estimateVehicleElasticity(
  categoryName: string,
  confirmedCount: number,
  priceLostCount: number,
): number {
  const cat = (categoryName || '').toLowerCase();
  let baseElasticity = -0.85;

  if (cat.includes('hypercar')) {
    baseElasticity = -0.45; // Prestige trophy demand is relatively price-inelastic
  } else if (cat.includes('supercar')) {
    baseElasticity = -0.65;
  } else if (cat.includes('convertible') || cat.includes('sport') || cat.includes('grand tourer')) {
    baseElasticity = -0.78;
  } else if (cat.includes('suv')) {
    baseElasticity = -1.02;
  } else if (cat.includes('sedan') || cat.includes('electric')) {
    baseElasticity = -1.12;
  }

  // Scarcity & proven demand reduces effective price elasticity; checkout abandonment increases it
  const totalResolved = confirmedCount + priceLostCount;
  const frictionRatio = totalResolved > 0 ? priceLostCount / totalResolved : 0.25;
  const provenDemandShift = confirmedCount >= 2 && confirmedCount >= priceLostCount ? 0.24 : 0;
  const frictionShift = (frictionRatio - 0.25) * -0.35;
  return Number(clamp(baseElasticity + provenDemandShift + frictionShift, -1.45, -0.32).toFixed(2));
}

/** Compute an honest readiness score and qualitative assessment of observed demand telemetry. */
export function buildDataReadiness(
  reservations: ReservationDbRow[],
  availableFleetCount: number,
  activeLocationsCount: number,
): DataReadinessAssessmentDto {
  const historicalBookingsCount = reservations.length;
  const committedCount = reservations.filter((r) => isCommittedStatus(r.status)).length;
  const lostCount = reservations.filter((r) => isLostStatus(r.status)).length;

  let historicalDaysObserved = 0;
  let distinctMonths = 0;
  if (reservations.length > 0) {
    const timestamps = reservations.map((r) => new Date(r.created_at).getTime());
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    historicalDaysObserved = Math.max(1, Math.ceil((maxTs - minTs) / MS_PER_DAY));
    distinctMonths = new Set(
      reservations.map((r) => new Date(r.created_at).toISOString().slice(0, 7)),
    ).size;
  }

  const volumeScore = Math.min(35, (historicalBookingsCount / 120) * 35);
  const durationScore = Math.min(30, (historicalDaysObserved / 90) * 30);

  const bookedVehicleIds = new Set(reservations.map((r) => r.vehicle_id));
  const fleetCoverageRatio =
    availableFleetCount > 0 ? bookedVehicleIds.size / availableFleetCount : 0;
  const coverageScore = Math.min(20, fleetCoverageRatio * 20);
  const seasonSpanScore = Math.min(15, (distinctMonths / 12) * 15);

  const rawCompleteness = Math.round(volumeScore + durationScore + coverageScore + seasonSpanScore);
  const dataCompletenessPercentage = Math.max(10, Math.min(100, rawCompleteness));

  const status: 'sparse' | 'moderate' | 'sufficient' =
    dataCompletenessPercentage < 40
      ? 'sparse'
      : dataCompletenessPercentage < 75
        ? 'moderate'
        : 'sufficient';

  const hasMultiYearHistory = historicalDaysObserved >= 365;
  const missingDataFactors = [
    hasMultiYearHistory
      ? 'Multi-year seasonality calibrated.'
      : `${historicalDaysObserved}d across ${distinctMonths} mo observed.`,
    'Search drop-off telemetry.',
    'Competitor rate feeds.',
  ];

  const conversionPct =
    committedCount + lostCount > 0
      ? Math.round((committedCount / (committedCount + lostCount)) * 100)
      : 0;

  const readinessNotes =
    status === 'sparse'
      ? `Sample sparse · ${historicalBookingsCount} bookings / ${historicalDaysObserved}d (${conversionPct}% conv).`
      : `${historicalBookingsCount} bookings / ${historicalDaysObserved}d (${conversionPct}% conv · ${bookedVehicleIds.size}/${availableFleetCount} units).`;

  return {
    status,
    dataCompletenessPercentage,
    historicalBookingsCount,
    historicalDaysObserved,
    availableFleetCount,
    activeLocationsCount,
    hasSearchLogs: false,
    hasMultiYearHistory,
    missingDataFactors,
    readinessNotes,
  };
}

/** Aggregate daily bookings created, committed rental starts, and daily revenue. */
export function buildTimeline(reservations: ReservationDbRow[]): DemandTimelinePointDto[] {
  const dailyMap = new Map<
    string,
    { bookingsCreated: number; activeRentals: number; dailyRevenue: number }
  >();

  for (const res of reservations) {
    const dateKey = new Date(res.created_at).toISOString().slice(0, 10);
    const existing = dailyMap.get(dateKey) || {
      bookingsCreated: 0,
      activeRentals: 0,
      dailyRevenue: 0,
    };

    existing.bookingsCreated += 1;
    if (isCommittedStatus(res.status)) {
      existing.activeRentals += 1;
      existing.dailyRevenue += Number(res.total_amount) || 0;
    }

    dailyMap.set(dateKey, existing);
  }

  return Array.from(dailyMap.keys())
    .sort()
    .map((date) => {
      const val = dailyMap.get(date)!;
      return {
        date,
        bookingsCreated: val.bookingsCreated,
        activeRentals: val.activeRentals,
        dailyRevenue: Math.round(val.dailyRevenue),
      };
    });
}

/** Compute conversion-aware per-category fleet share, occupancy, lead time, and price elasticity metrics. */
export function buildCategoryBreakdown(
  vehicles: VehicleDbRow[],
  reservations: ReservationDbRow[],
  observedDays = 14,
): DemandCategoryBreakdownDto[] {
  const catMap = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      fleetCount: number;
      prices: number[];
      bookingsCount: number;
      confirmedBookingsCount: number;
      lostBookingsCount: number;
      priceFrictionLostCount: number;
      confirmedRentalDays: number;
      pipelineRentalDays: number;
      confirmedRevenue: number;
      leadTimeSum: number;
      leadTimeCount: number;
      rentalDaysSum: number;
      rentalDaysCount: number;
    }
  >();

  const vehicleCategoryLookup = new Map<string, string>();
  for (const v of vehicles) {
    vehicleCategoryLookup.set(v.id, v.category_name);
    const existing = catMap.get(v.category_name) || {
      categoryId: v.category_id,
      categoryName: v.category_name,
      fleetCount: 0,
      prices: [],
      bookingsCount: 0,
      confirmedBookingsCount: 0,
      lostBookingsCount: 0,
      priceFrictionLostCount: 0,
      confirmedRentalDays: 0,
      pipelineRentalDays: 0,
      confirmedRevenue: 0,
      leadTimeSum: 0,
      leadTimeCount: 0,
      rentalDaysSum: 0,
      rentalDaysCount: 0,
    };
    existing.fleetCount += 1;
    existing.prices.push(Number(v.daily_price) || 0);
    catMap.set(v.category_name, existing);
  }

  for (const r of reservations) {
    const catName = vehicleCategoryLookup.get(r.vehicle_id);
    if (!catName || !catMap.has(catName)) continue;

    const item = catMap.get(catName)!;
    const days = Math.max(1, Number(r.rental_days) || 1);
    const status = (r.status || '').toLowerCase();

    if (isCommittedStatus(status)) {
      item.bookingsCount += 1;
      item.confirmedBookingsCount += 1;
      item.confirmedRentalDays += days;
      item.confirmedRevenue += Number(r.total_amount) || 0;
      item.rentalDaysSum += days;
      item.rentalDaysCount += 1;
    } else if (isPipelineStatus(status)) {
      item.bookingsCount += 1;
      item.pipelineRentalDays += days;
      item.rentalDaysSum += days;
      item.rentalDaysCount += 1;
    } else if (isLostStatus(status)) {
      item.lostBookingsCount += 1;
      if (isPriceFrictionLostStatus(status)) {
        item.priceFrictionLostCount += 1;
      }
    }

    const pickupMs = new Date(r.pickup_at).getTime();
    const createdMs = new Date(r.created_at).getTime();
    if (Number.isFinite(pickupMs) && Number.isFinite(createdMs) && pickupMs >= createdMs) {
      item.leadTimeSum += (pickupMs - createdMs) / MS_PER_DAY;
      item.leadTimeCount += 1;
    }
  }

  const totalValidDemand = Math.max(
    1,
    Array.from(catMap.values()).reduce((acc, c) => acc + c.bookingsCount, 0),
  );
  const validObservedDays = Math.max(1, observedDays);

  return Array.from(catMap.values())
    .map((item) => {
      const priceSum = item.prices.reduce((a, b) => a + b, 0);
      const avgDailyPrice = item.fleetCount > 0 ? Math.round(priceSum / item.fleetCount) : 0;
      const minDailyPrice = item.prices.length > 0 ? Math.round(Math.min(...item.prices)) : 0;
      const maxDailyPrice = item.prices.length > 0 ? Math.round(Math.max(...item.prices)) : 0;

      const demandSharePercent = Number(((item.bookingsCount / totalValidDemand) * 100).toFixed(1));
      const fleetCapacityDays = Math.max(1, item.fleetCount * validObservedDays);
      const weightedActiveDays = item.confirmedRentalDays + 0.35 * item.pipelineRentalDays;
      const occupancyPercent = Number(
        clamp((weightedActiveDays / fleetCapacityDays) * 100, 0, 100).toFixed(1),
      );

      const turnoverRatio =
        item.fleetCount > 0 ? Number((item.bookingsCount / item.fleetCount).toFixed(2)) : 0;

      const resolvedAttempts = item.confirmedBookingsCount + item.lostBookingsCount;
      const conversionRatePercent =
        resolvedAttempts > 0
          ? Number(((item.confirmedBookingsCount / resolvedAttempts) * 100).toFixed(1))
          : 0;

      const averageLeadTimeDays =
        item.leadTimeCount > 0
          ? Number((item.leadTimeSum / item.leadTimeCount).toFixed(1))
          : 0;

      const averageRentalDays =
        item.rentalDaysCount > 0
          ? Number((item.rentalDaysSum / item.rentalDaysCount).toFixed(1))
          : 0;

      const priceElasticity = estimateVehicleElasticity(
        item.categoryName,
        item.confirmedBookingsCount,
        item.priceFrictionLostCount,
      );

      return {
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        fleetCount: item.fleetCount,
        bookingsCount: item.bookingsCount,
        demandSharePercent,
        avgDailyPrice,
        confirmedRevenue: Math.round(item.confirmedRevenue),
        utilizationScore: occupancyPercent,
        occupancyPercent,
        turnoverRatio,
        confirmedBookingsCount: item.confirmedBookingsCount,
        lostBookingsCount: item.lostBookingsCount,
        conversionRatePercent,
        averageLeadTimeDays,
        averageRentalDays,
        priceElasticity,
        minDailyPrice,
        maxDailyPrice,
      };
    })
    .sort(
      (a, b) =>
        b.bookingsCount - a.bookingsCount ||
        b.confirmedRevenue - a.confirmedRevenue ||
        b.fleetCount - a.fleetCount,
    );
}

/** Project forward fleet utilization and pressure across 7, 14, and 30 day horizons. */
export function buildUpcomingPressure(
  vehicles: VehicleDbRow[],
  reservations: ReservationDbRow[],
  categories: DemandCategoryBreakdownDto[],
  now: Date = new Date(),
): UpcomingDemandPressureDto[] {
  const horizons = [7, 14, 30];

  const vehicleCategoryLookup = new Map<string, string>();
  for (const v of vehicles) {
    vehicleCategoryLookup.set(v.id, v.category_name);
  }

  return horizons.map((horizonDays) => {
    const horizonEnd = new Date(now.getTime() + horizonDays * MS_PER_DAY);

    const activeInHorizon = reservations.filter((r) => {
      const pickup = new Date(r.pickup_at);
      const ret = new Date(r.return_at);
      return (isCommittedStatus(r.status) || isPipelineStatus(r.status)) && pickup <= horizonEnd && ret >= now;
    });

    const confirmedBookings = activeInHorizon.filter((r) => isCommittedStatus(r.status)).length;
    const pendingRequests = activeInHorizon.filter((r) => isPipelineStatus(r.status)).length;

    const distinctActiveVehicles = new Set(activeInHorizon.map((r) => r.vehicle_id)).size;
    const fleetUtilizationProjectedPercent =
      vehicles.length > 0 ? Number(((distinctActiveVehicles / vehicles.length) * 100).toFixed(1)) : 0;

    const catCount = new Map<string, number>();
    for (const r of activeInHorizon) {
      const cat = vehicleCategoryLookup.get(r.vehicle_id) || 'General';
      catCount.set(cat, (catCount.get(cat) || 0) + 1);
    }

    const highPressureCategories: string[] = [];
    const lowPressureCategories: string[] = [];

    for (const cat of categories) {
      const count = catCount.get(cat.categoryName) || 0;
      const forwardRatio = cat.fleetCount > 0 ? count / cat.fleetCount : 0;
      if (forwardRatio >= 0.35 || count >= 2 || cat.demandSharePercent >= 20) {
        highPressureCategories.push(cat.categoryName);
      } else if (count === 0 && (cat.occupancyPercent ?? 0) < 15 && cat.fleetCount >= 2) {
        lowPressureCategories.push(cat.categoryName);
      }
    }

    return {
      horizonDays,
      periodLabel: `Next ${horizonDays} Days`,
      confirmedBookings,
      pendingRequests,
      fleetUtilizationProjectedPercent,
      highPressureCategories: Array.from(new Set(highPressureCategories)).slice(0, 3),
      lowPressureCategories: Array.from(new Set(lowPressureCategories)).slice(0, 3),
    };
  });
}

function computeEwmaAndSlope(dailyCounts: number[]): {
  mean: number;
  ewma: number;
  stdDev: number;
  slopePerDay: number;
} {
  if (dailyCounts.length === 0) {
    return { mean: 0, ewma: 0, stdDev: 0, slopePerDay: 0 };
  }

  const n = dailyCounts.length;
  const mean = dailyCounts.reduce((a, b) => a + b, 0) / n;

  const alpha = 0.22;
  let ewma = dailyCounts[0];
  for (let i = 1; i < n; i++) {
    ewma = alpha * dailyCounts[i] + (1 - alpha) * ewma;
  }

  const variance =
    n > 1 ? dailyCounts.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1) : mean * 0.5;
  const stdDev = Math.sqrt(Math.max(0.05, variance));

  let slopePerDay = 0;
  if (n >= 4) {
    const xMean = (n - 1) / 2;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - xMean) * (dailyCounts[i] - mean);
      den += (i - xMean) ** 2;
    }
    slopePerDay = den > 0 ? num / den : 0;
  }

  return { mean, ewma, stdDev, slopePerDay };
}

/**
 * Produce statistical EWMA + regression + seasonal demand forecasts with honest empirical intervals.
 */
export function buildDemandForecasts(
  reservations: ReservationDbRow[],
  dataReadiness: DataReadinessAssessmentDto,
  upcomingPressure: UpcomingDemandPressureDto[],
  categories: DemandCategoryBreakdownDto[] = [],
  now: Date = new Date(),
): DemandForecastDto[] {
  const historicalBookings = reservations.length;
  const productiveBookings = reservations.filter(
    (r) => isCommittedStatus(r.status) || isPipelineStatus(r.status),
  );
  const committedCount = reservations.filter((r) => isCommittedStatus(r.status)).length;
  const lostCount = reservations.filter((r) => isLostStatus(r.status)).length;
  const empiricalConversionRate =
    committedCount + lostCount > 0 ? committedCount / (committedCount + lostCount) : 0.55;

  const daysObserved = Math.max(1, dataReadiness.historicalDaysObserved);

  // Build dense chronological daily series from first booking through max(last booking, now)
  const dailySeries: number[] = [];
  if (reservations.length > 0) {
    const minTs = Math.min(...reservations.map((r) => new Date(r.created_at).getTime()));
    const latestBookingTs = Math.max(...reservations.map((r) => new Date(r.created_at).getTime()));
    const seriesEndTs = Math.max(latestBookingTs, now.getTime());
    const spanDays = clamp(Math.ceil((seriesEndTs - minTs) / MS_PER_DAY) + 1, 1, 180);
    const countsByDay = new Map<string, number>();

    for (const r of productiveBookings.length > 0 ? productiveBookings : reservations) {
      const key = new Date(r.created_at).toISOString().slice(0, 10);
      countsByDay.set(key, (countsByDay.get(key) || 0) + 1);
    }

    for (let i = 0; i < spanDays; i++) {
      const key = new Date(seriesEndTs - (spanDays - 1 - i) * MS_PER_DAY).toISOString().slice(0, 10);
      dailySeries.push(countsByDay.get(key) || 0);
    }
  }

  const ts = computeEwmaAndSlope(dailySeries);
  const effectiveSpanDays = Math.max(1, dailySeries.length);
  const currentVelocity = productiveBookings.length > 0
    ? productiveBookings.length / effectiveSpanDays
    : historicalBookings / daysObserved;
  const sampleShrinkage = clamp(productiveBookings.length / 60, 0, 0.65);
  const recencyDailyRate =
    dailySeries.length > 0
      ? (1 - 0.35 * sampleShrinkage) * currentVelocity + 0.35 * sampleShrinkage * ts.ewma
      : 0;

  const rawTrendRatio = currentVelocity > 0 ? (ts.ewma - currentVelocity) / currentVelocity : 0;
  const clampedTrendPct = Number((clamp(rawTrendRatio, -0.35, 0.35) * 100).toFixed(1));
  const trendDirection: 'accelerating' | 'steady' | 'softening' =
    clampedTrendPct >= 8 ? 'accelerating' : clampedTrendPct <= -8 ? 'softening' : 'steady';

  const currentSeason = getSeasonalityProfileForDate(now);
  const topCategories = categories.filter((c) => c.bookingsCount > 0).slice(0, 2);
  const lowUtilCategories = categories
    .filter((c) => (c.occupancyPercent ?? 0) < 20 && c.fleetCount >= 2)
    .slice(0, 2);

  const horizons: Array<7 | 14 | 30> = [7, 14, 30];

  return horizons.map((horizonDays) => {
    const pressure = upcomingPressure.find((p) => p.horizonDays === horizonDays);
    const confirmedOnBooks = pressure?.confirmedBookings ?? 0;
    const pendingPipeline = pressure?.pendingRequests ?? 0;

    const { avgSeasonalIndex, weekendDensity } = getHorizonSeasonalityFactor(now, horizonDays);
    const relativeSeasonalMultiplier = clamp(
      avgSeasonalIndex / Math.max(0.7, currentSeason.index),
      0.8,
      1.35,
    );

    let predictedBookingVolume = 0;
    let rangeMin = 0;
    let rangeMax = 0;

    if (historicalBookings > 0) {
      const dampedSlopeGain =
        sampleShrinkage * ts.slopePerDay * (horizonDays * 0.25);
      const baselineProjection = Math.max(
        0,
        (recencyDailyRate + dampedSlopeGain) * horizonDays * relativeSeasonalMultiplier,
      );
      const committedPlusWeightedPipeline =
        confirmedOnBooks + Math.round(pendingPipeline * empiricalConversionRate);

      predictedBookingVolume = Math.round(
        Math.max(baselineProjection, committedPlusWeightedPipeline),
      );

      const uncertaintySpread =
        ts.stdDev * Math.sqrt(horizonDays) * (horizonDays === 7 ? 0.9 : horizonDays === 14 ? 1.15 : 1.45);
      const minScale = horizonDays === 7 ? 0.72 : horizonDays === 14 ? 0.62 : 0.52;

      rangeMin = Math.max(
        confirmedOnBooks,
        horizonDays === 7 ? 1 : horizonDays === 14 ? 2 : 5,
        Math.floor(Math.min(predictedBookingVolume * minScale, predictedBookingVolume - uncertaintySpread)),
      );
      rangeMax = Math.max(
        predictedBookingVolume + 1,
        Math.ceil(predictedBookingVolume + uncertaintySpread) + pendingPipeline,
      );
    }

    let confidenceLevel: 'low' | 'moderate' | 'high' = 'low';
    if (horizonDays === 7) {
      confidenceLevel =
        dataReadiness.dataCompletenessPercentage >= 75 && historicalBookings >= 60
          ? 'high'
          : 'moderate';
    } else if (horizonDays === 14) {
      confidenceLevel =
        dataReadiness.dataCompletenessPercentage >= 75 && historicalBookings >= 80
          ? 'high'
          : dataReadiness.dataCompletenessPercentage >= 45 && historicalBookings >= 35
            ? 'moderate'
            : 'low';
    } else {
      confidenceLevel =
        dataReadiness.dataCompletenessPercentage >= 75 && daysObserved >= 60
          ? 'moderate'
          : 'low';
    }

    const highLabel =
      topCategories.length > 0
        ? topCategories.map((c) => `${c.categoryName} (${c.demandSharePercent.toFixed(0)}%)`).join(', ')
        : 'no dominant category recorded yet';
    const lowLabel =
      lowUtilCategories.length > 0
        ? lowUtilCategories.map((c) => c.categoryName).join(', ')
        : 'balanced across active fleet';

    const historicalEvidence =
      historicalBookings > 0
        ? `${recencyDailyRate.toFixed(2)}/d velocity (${daysObserved}d) · ${confirmedOnBooks} confirmed, ${pendingPipeline} pending`
        : `0/d velocity · ${pendingPipeline} pending`;

    const mainFactors = [
      `Top: ${highLabel}`,
      `${avgSeasonalIndex.toFixed(2)}× index · ${(weekendDensity * 100).toFixed(0)}% wknd`,
      `${(empiricalConversionRate * 100).toFixed(0)}% conv · idle: ${lowLabel}`,
    ];

    let recommendedHumanAction: string;
    if (horizonDays === 7) {
      recommendedHumanAction =
        pendingPipeline > 0
          ? `Review ${pendingPipeline} pending (${highLabel}).`
          : `Audit readiness (${highLabel}).`;
    } else if (horizonDays === 14) {
      recommendedHumanAction =
        lowUtilCategories.length > 0
          ? `Test −4..−8% on ${lowLabel}.`
          : `Audit unpaid quote drops.`;
    } else {
      recommendedHumanAction =
        confidenceLevel === 'low'
          ? `Maintain base pricing stability (${daysObserved}d sample).`
          : `Lock yields before ${currentSeason.nextPeakWindow}.`;
    }

    return {
      forecastId: `FC-${horizonDays}D`,
      horizonDays,
      periodLabel: `Next ${horizonDays} Days`,
      predictedBookingVolume,
      predictedRange: { min: rangeMin, max: rangeMax },
      historicalEvidence,
      confidenceLevel,
      dataCompleteness: dataReadiness.dataCompletenessPercentage,
      mainFactors,
      recommendedHumanAction,
      trendDirection,
      trendPercent: clampedTrendPct,
      seasonalMultiplier: avgSeasonalIndex,
      confirmedOnBooks,
      pendingPipeline,
    };
  });
}

/**
 * Multi-factor Empirical Bayes Pricing AI Engine.
 * Evaluates EVERY active fleet vehicle across 6 telemetry signals without hardcoded model whitelists.
 */
export function buildSmartPricingRecommendations(
  vehicles: VehicleDbRow[],
  categories: DemandCategoryBreakdownDto[],
  reservations: ReservationDbRow[],
  storedRules: ScopedPricingRuleDto[] = [],
  dismissedRecs: Array<{ recommendationId: string }> = [],
  enrichmentMap: Map<string, VehicleEnrichmentSignals> = new Map(),
  now: Date = new Date(),
): SmartPricingRecommendationDto[] {
  const activeVehicles = vehicles.filter((v) => !v.status || v.status === 'active');
  if (activeVehicles.length === 0) return [];

  const catMap = new Map<string, DemandCategoryBreakdownDto>();
  const catStatsMap = new Map<string, { mean: number; stdDev: number; avgBookings: number }>();
  let totalConfirmedRevenue = 0;
  let totalValidBookings = 0;

  for (const c of categories) {
    catMap.set(c.categoryName, c);
    totalConfirmedRevenue += c.confirmedRevenue;
    totalValidBookings += c.bookingsCount;
  }

  // Compute category price distributions (mean & stdDev) for peer z-score benchmarking
  const pricesByCat = new Map<string, number[]>();
  for (const v of activeVehicles) {
    const arr = pricesByCat.get(v.category_name) || [];
    arr.push(Number(v.daily_price) || 0);
    pricesByCat.set(v.category_name, arr);
  }
  for (const [catName, priceList] of pricesByCat.entries()) {
    const mean = priceList.reduce((a, b) => a + b, 0) / priceList.length;
    const variance =
      priceList.length > 1
        ? priceList.reduce((s, p) => s + (p - mean) ** 2, 0) / priceList.length
        : 0;
    const catObj = catMap.get(catName);
    const avgBookings =
      catObj && catObj.fleetCount > 0 ? catObj.bookingsCount / catObj.fleetCount : 0;
    catStatsMap.set(catName, {
      mean,
      stdDev: Math.sqrt(variance),
      avgBookings,
    });
  }

  // Compute observation span
  let observedDays = 14;
  if (reservations.length > 0) {
    const timestamps = reservations.map((r) => new Date(r.created_at).getTime());
    observedDays = Math.max(
      14,
      Math.ceil((now.getTime() - Math.min(...timestamps)) / MS_PER_DAY),
    );
  }

  // Aggregate per-vehicle reservation telemetry
  interface VehicleResAgg {
    bookingsCount: number;
    confirmedCount: number;
    pendingCount: number;
    lostCount: number;
    priceFrictionLostCount: number;
    confirmedDays: number;
    pendingDays: number;
    forwardWeightedDays30d: number;
    confirmedRevenue: number;
    recencyScore: number;
    leadTimeSum: number;
    leadTimeCount: number;
    rentalDaysSum: number;
  }

  const resAggMap = new Map<string, VehicleResAgg>();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * MS_PER_DAY);

  for (const r of reservations) {
    const agg = resAggMap.get(r.vehicle_id) || {
      bookingsCount: 0,
      confirmedCount: 0,
      pendingCount: 0,
      lostCount: 0,
      priceFrictionLostCount: 0,
      confirmedDays: 0,
      pendingDays: 0,
      forwardWeightedDays30d: 0,
      confirmedRevenue: 0,
      recencyScore: 0,
      leadTimeSum: 0,
      leadTimeCount: 0,
      rentalDaysSum: 0,
    };

    const days = Math.max(1, Number(r.rental_days) || 1);
    const status = (r.status || '').toLowerCase();
    const createdAt = new Date(r.created_at);
    const ageDays = Math.max(0, (now.getTime() - createdAt.getTime()) / MS_PER_DAY);
    const decayWeight = Math.exp(-ageDays / 21);

    if (isCommittedStatus(status)) {
      agg.bookingsCount += 1;
      agg.confirmedCount += 1;
      agg.confirmedDays += days;
      agg.confirmedRevenue += Number(r.total_amount) || 0;
      agg.recencyScore += decayWeight;
      agg.rentalDaysSum += days;
    } else if (isPipelineStatus(status)) {
      agg.bookingsCount += 1;
      agg.pendingCount += 1;
      agg.pendingDays += days;
      agg.recencyScore += 0.55 * decayWeight;
      agg.rentalDaysSum += days;
    } else if (isLostStatus(status)) {
      agg.lostCount += 1;
      if (isPriceFrictionLostStatus(status)) {
        agg.priceFrictionLostCount += 1;
      }
    }

    // Check overlap with upcoming 30-day forward window
    const pickup = new Date(r.pickup_at);
    const ret = new Date(r.return_at);
    if ((isCommittedStatus(status) || isPipelineStatus(status)) && pickup <= thirtyDaysFromNow && ret >= now) {
      const overlapStart = Math.max(now.getTime(), pickup.getTime());
      const overlapEnd = Math.min(thirtyDaysFromNow.getTime(), ret.getTime());
      const overlapDays = Math.max(0, (overlapEnd - overlapStart) / MS_PER_DAY);
      agg.forwardWeightedDays30d += overlapDays * (isCommittedStatus(status) ? 1.0 : 0.45);
    }

    if (Number.isFinite(pickup.getTime()) && pickup.getTime() >= createdAt.getTime()) {
      agg.leadTimeSum += (pickup.getTime() - createdAt.getTime()) / MS_PER_DAY;
      agg.leadTimeCount += 1;
    }

    resAggMap.set(r.vehicle_id, agg);
  }

  const { avgSeasonalIndex } = getHorizonSeasonalityFactor(now, 14);
  // Center seasonality signal around normal calendar band (0.85..1.25 -> modest nudge, extreme peak/trough shifts more)
  const seasonScore = clamp(Math.tanh((avgSeasonalIndex - 0.96) * 2.1), -0.65, 0.85);
  const todayIso = now.toISOString().slice(0, 10);

  // Fleet-relative benchmark occupancy so the AI distinguishes genuine outperformers vs laggards
  const fleetAvgBookings =
    activeVehicles.length > 0 ? totalValidBookings / activeVehicles.length : 1;
  const fleetAvgOcc =
    categories.length > 0
      ? categories.reduce((s, c) => s + ((c.occupancyPercent ?? 0) / 100) * c.fleetCount, 0) /
        Math.max(1, activeVehicles.length)
      : 0.15;
  const benchmarkOcc = clamp(Math.max(0.14, fleetAvgOcc * 1.15), 0.14, 0.42);
  const benchmarkConv = clamp(
    categories.reduce((s, c) => s + (c.conversionRatePercent ?? 55) * c.fleetCount, 0) /
      (Math.max(1, activeVehicles.length) * 100),
    0.35,
    0.75,
  );

  const recommendations: SmartPricingRecommendationDto[] = [];

  for (const v of activeVehicles) {
    const currentPrice = Number(v.daily_price) || 0;
    if (currentPrice <= 0) continue;

    const cat = catMap.get(v.category_name);
    const catStats = catStatsMap.get(v.category_name) || {
      mean: currentPrice,
      stdDev: 0,
      avgBookings: 0,
    };

    const agg = resAggMap.get(v.id) || {
      bookingsCount: 0,
      confirmedCount: 0,
      pendingCount: 0,
      lostCount: 0,
      priceFrictionLostCount: 0,
      confirmedDays: 0,
      pendingDays: 0,
      forwardWeightedDays30d: 0,
      confirmedRevenue: 0,
      recencyScore: 0,
      leadTimeSum: 0,
      leadTimeCount: 0,
      rentalDaysSum: 0,
    };

    const enrich = enrichmentMap.get(v.id) || {
      vehicleId: v.id,
      favoriteCount: 0,
      reviewCount: 0,
      averageRating: null,
      blockedDaysObserved: 0,
      blockedDays30d: 0,
      maintenanceCount: 0,
    };

    const catFleet = cat?.fleetCount || 1;
    const catOcc = clamp((cat?.occupancyPercent ?? 0) / 100, 0, 1);
    const catConvRate = clamp((cat?.conversionRatePercent ?? 55) / 100, 0.15, 0.95);
    const netObservedDays = Math.max(7, observedDays - enrich.blockedDaysObserved);
    const netForward30dDays = Math.max(5, 30 - enrich.blockedDays30d);

    const histOcc = clamp(agg.confirmedDays / netObservedDays, 0, 1);
    const fwdOcc = clamp(agg.forwardWeightedDays30d / netForward30dDays, 0, 1);
    const observationCount = agg.bookingsCount + agg.priceFrictionLostCount;
    const effectiveVehOcc = observationCount > 0 ? 0.55 * histOcc + 0.45 * fwdOcc : catOcc * 0.5;
    // Empirical Bayes shrinkage with category prior k = 3
    const priorWeight = 3;
    const blendedOcc =
      (observationCount * effectiveVehOcc + priorWeight * catOcc) /
      (observationCount + priorWeight);
    const turnoverVsPeer =
      catStats.avgBookings > 0
        ? clamp((agg.bookingsCount - catStats.avgBookings) / Math.max(1, catStats.avgBookings), -1, 1.5)
        : clamp((agg.bookingsCount - fleetAvgBookings) / Math.max(1, fleetAvgBookings), -1, 1.5);

    // 1. Occupancy & Relative Demand Velocity Signal (Weight 30%)
    const occScore = clamp(
      Math.tanh((blendedOcc - benchmarkOcc) * 3.2 + turnoverVsPeer * 0.65 + (agg.recencyScore > 1.2 ? 0.25 : 0)),
      -1,
      1,
    );

    // 2. Conversion & Elasticity Resistance Signal (Weight 22%)
    const bayesianConv =
      (agg.confirmedCount + 2 * catConvRate) /
      (agg.confirmedCount + agg.priceFrictionLostCount + 2);
    const convScore = clamp(Math.tanh((bayesianConv - benchmarkConv) * 3.0), -1, 1);

    // 3. Peer Price Z-Score Interaction Signal (Weight 18%)
    const peerScale = Math.max(150, catStats.stdDev || catStats.mean * 0.25);
    const peerZ = Number(((currentPrice - catStats.mean) / peerScale).toFixed(2));
    let peerScore = 0;
    if (agg.confirmedCount >= 1 && peerZ <= 0.1) {
      // Outperforming / converting vehicle priced at or below category peer equilibrium -> pricing power up
      peerScore = clamp(Math.tanh((-peerZ + 0.25) * 0.75 + turnoverVsPeer * 0.3), 0, 1);
    } else if (agg.confirmedCount <= 1 && agg.priceFrictionLostCount >= 1 && peerZ > 0.15) {
      // Checkout friction / low conversion while priced above category peers -> overpriced drag
      peerScore = clamp(-Math.tanh((peerZ + 0.15) * 0.7), -1, 0);
    } else {
      peerScore = clamp(Math.tanh(-peerZ * 0.22 + turnoverVsPeer * 0.45), -1, 1);
    }

    // 4. Forward Pipeline & Scarcity Signal (Weight 15%)
    const scarcityRatio = enrich.blockedDays30d / 30;
    const hasHighActivityShare = (cat?.demandSharePercent ?? 0) >= 18;
    const categoryForwardBoost = hasHighActivityShare ? 0.22 : -0.05;
    const vehicleForwardLift = clamp(
      agg.pendingCount * 0.35 + fwdOcc * 1.4 + scarcityRatio * 0.8 + (agg.confirmedCount >= 2 ? 0.22 : 0),
      0,
      1.4,
    );
    const pipelineScore = clamp(
      Math.tanh((vehicleForwardLift - 0.28) * 1.9 + categoryForwardBoost),
      -1,
      1,
    );

    // 5. Seasonality Alignment (Weight 10%) -> seasonScore

    // 6. Engagement & Reputation Sentiment (Weight 5%)
    const favLift = enrich.favoriteCount > 0 ? Math.tanh(enrich.favoriteCount * 0.55) : 0;
    const ratingLift =
      enrich.averageRating !== null && enrich.reviewCount > 0
        ? clamp((enrich.averageRating - 4.0) / 1.0, -0.6, 0.8)
        : 0;
    const engagementScore = clamp(0.65 * favLift + 0.35 * ratingLift, -1, 1);

    const signals: PricingSignalContributionDto[] = [
      {
        key: 'occupancy',
        label: 'Demand & Occupancy',
        rawValue: `${(histOcc * 100).toFixed(1)}% hist · ${(fwdOcc * 100).toFixed(0)}% 30D fwd`,
        normalizedScore: Number(occScore.toFixed(2)),
        weightPercent: 30,
        weightedContributionBps: Math.round(occScore * 30 * 10),
        direction: occScore > 0.08 ? 'up' : occScore < -0.08 ? 'down' : 'neutral',
      },
      {
        key: 'conversion',
        label: 'Conversion & Elasticity',
        rawValue: `${(bayesianConv * 100).toFixed(0)}% paid (${agg.confirmedCount}W / ${agg.priceFrictionLostCount}L)`,
        normalizedScore: Number(convScore.toFixed(2)),
        weightPercent: 22,
        weightedContributionBps: Math.round(convScore * 22 * 10),
        direction: convScore > 0.08 ? 'up' : convScore < -0.08 ? 'down' : 'neutral',
      },
      {
        key: 'peer_price',
        label: 'Peer Rate Position',
        rawValue: `${peerZ >= 0 ? '+' : ''}${peerZ.toFixed(2)}σ vs €${Math.round(catStats.mean).toLocaleString()} cat avg`,
        normalizedScore: Number(peerScore.toFixed(2)),
        weightPercent: 18,
        weightedContributionBps: Math.round(peerScore * 18 * 10),
        direction: peerScore > 0.08 ? 'up' : peerScore < -0.08 ? 'down' : 'neutral',
      },
      {
        key: 'pipeline',
        label: 'Forward Pipeline & Scarcity',
        rawValue: `${agg.pendingCount} pending · ${enrich.blockedDays30d}d unavailable`,
        normalizedScore: Number(pipelineScore.toFixed(2)),
        weightPercent: 15,
        weightedContributionBps: Math.round(pipelineScore * 15 * 10),
        direction: pipelineScore > 0.08 ? 'up' : pipelineScore < -0.08 ? 'down' : 'neutral',
      },
      {
        key: 'seasonality',
        label: 'Seasonal & Weekend Curve',
        rawValue: `${avgSeasonalIndex.toFixed(2)}× 14D calendar index`,
        normalizedScore: Number(seasonScore.toFixed(2)),
        weightPercent: 10,
        weightedContributionBps: Math.round(seasonScore * 10 * 10),
        direction: seasonScore > 0.08 ? 'up' : seasonScore < -0.08 ? 'down' : 'neutral',
      },
      {
        key: 'engagement',
        label: 'Wishlist & Review Intent',
        rawValue:
          enrich.averageRating !== null
            ? `${enrich.favoriteCount} saves · ${enrich.averageRating.toFixed(1)}★ (${enrich.reviewCount})`
            : `${enrich.favoriteCount} saves · no reviews`,
        normalizedScore: Number(engagementScore.toFixed(2)),
        weightPercent: 5,
        weightedContributionBps: Math.round(engagementScore * 5 * 10),
        direction: engagementScore > 0.08 ? 'up' : engagementScore < -0.08 ? 'down' : 'neutral',
      },
    ];

    const compositeScore =
      0.3 * occScore +
      0.22 * convScore +
      0.18 * peerScore +
      0.15 * pipelineScore +
      0.1 * seasonScore +
      0.05 * engagementScore;

    const signalStrength = agg.bookingsCount + agg.lostCount + enrich.favoriteCount;
    const maturityFactor = 0.55 + 0.45 * Math.min(1, signalStrength / 6);
    const elasticity = estimateVehicleElasticity(
      v.category_name,
      agg.confirmedCount,
      agg.priceFrictionLostCount,
    );
    let rawShiftPercent = clamp(compositeScore * 16 * maturityFactor, -16, 16);

    // Profit / RevPAM guardrail: don't recommend cutting price on strongly inelastic assets (|ε| < 0.72)
    // unless checkout abandonment severely outweighs confirmed demand.
    if (
      rawShiftPercent < 0 &&
      Math.abs(elasticity) < 0.72 &&
      !(agg.priceFrictionLostCount >= 2 && agg.confirmedCount === 0)
    ) {
      rawShiftPercent = 0;
    }

    let adjustmentType: 'increase' | 'decrease' | 'maintain' = 'maintain';
    let suggestedPriceMin = currentPrice;
    let suggestedPriceMax = currentPrice;
    let suggestedAdjustmentPercent = 0;

    if (Math.abs(rawShiftPercent) >= 2.2) {
      const targetPrice = roundToLuxuryStep(currentPrice * (1 + rawShiftPercent / 100));
      const actualPct = Number((((targetPrice - currentPrice) / currentPrice) * 100).toFixed(1));

      if (Math.abs(actualPct) >= 1.5 && targetPrice !== currentPrice) {
        if (targetPrice > currentPrice) {
          adjustmentType = 'increase';
          suggestedPriceMax = targetPrice;
          suggestedPriceMin = Math.max(
            currentPrice + Math.max(10, Math.round((targetPrice - currentPrice) * 0.45)),
            Math.round(targetPrice * 0.975),
          );
          if (suggestedPriceMin > suggestedPriceMax) suggestedPriceMin = suggestedPriceMax;
        } else {
          adjustmentType = 'decrease';
          suggestedPriceMin = targetPrice;
          suggestedPriceMax = Math.min(
            currentPrice - Math.max(10, Math.round((currentPrice - targetPrice) * 0.45)),
            Math.round(targetPrice * 1.025),
          );
          if (suggestedPriceMax < suggestedPriceMin) suggestedPriceMax = suggestedPriceMin;
        }
        suggestedAdjustmentPercent = actualPct;
      }
    }

    const activeRule = storedRules.find(
      (r) => r.licensePlate.toUpperCase() === v.license_plate.toUpperCase() && r.status === 'active',
    );
    const ruleExpiredWarning = Boolean(
      activeRule?.endDate && activeRule.endDate < todayIso,
    );

    const cleanPlate = v.license_plate.replace(/[^A-Z0-9]/g, '');
    const recId = `REC-${cleanPlate}`;
    const isDismissed = dismissedRecs.some(
      (d) =>
        d.recommendationId === recId ||
        d.recommendationId.startsWith(`${recId}-`),
    );

    let status: 'pending_review' | 'applied' | 'dismissed' = 'pending_review';
    let appliedPrice: number | undefined;
    if (activeRule) {
      status = 'applied';
      appliedPrice = activeRule.approvedDailyPrice;
    } else if (isDismissed) {
      status = 'dismissed';
    }

    // Confidence scoring from unit telemetry volume + category corroboration
    let confidenceLevel: 'low' | 'moderate' | 'high' = 'low';
    if (agg.bookingsCount + agg.lostCount >= 4 && Math.abs(compositeScore) >= 0.22) {
      confidenceLevel = 'high';
    } else if (agg.bookingsCount + agg.lostCount >= 1 || (cat?.bookingsCount || 0) >= 2) {
      confidenceLevel = 'moderate';
    }

    // Elasticity & expected monthly RevPAM delta (elasticity already estimated above)
    const priceDeltaRatio = suggestedAdjustmentPercent / 100;
    const projectedConversionDeltaPercent = Number(
      (elasticity * priceDeltaRatio * 100).toFixed(1),
    );
    const avgDaysPerHire =
      agg.confirmedCount + agg.pendingCount > 0
        ? Math.max(2, agg.rentalDaysSum / (agg.confirmedCount + agg.pendingCount))
        : cat?.averageRentalDays && cat.averageRentalDays > 0
          ? cat.averageRentalDays
          : 3;
    const baselineMonthlyBookings = Math.max(
      0.45,
      (agg.bookingsCount / Math.max(14, observedDays)) * 30,
    );
    const targetPriceForImpact =
      adjustmentType === 'decrease' ? suggestedPriceMin : suggestedPriceMax;
    const currentMonthlyRev = baselineMonthlyBookings * avgDaysPerHire * currentPrice;
    const projectedMonthlyRev =
      baselineMonthlyBookings *
      Math.max(0.25, 1 + projectedConversionDeltaPercent / 100) *
      avgDaysPerHire *
      targetPriceForImpact;
    const projectedMonthlyRevenueDelta = Math.round(projectedMonthlyRev - currentMonthlyRev);
    const threeDayDelta = Math.round((targetPriceForImpact - currentPrice) * 3);

    // Build honest, factual, multi-metric evidence string
    const catSharePct =
      totalValidBookings > 0
        ? Number((((cat?.bookingsCount || 0) / totalValidBookings) * 100).toFixed(1))
        : 0;
    const catRevSharePct =
      totalConfirmedRevenue > 0
        ? Number((((cat?.confirmedRevenue || 0) / totalConfirmedRevenue) * 100).toFixed(1))
        : 0;
    const catTurnoverPct =
      catFleet > 0 ? Number((((cat?.bookingsCount || 0) / catFleet) * 100).toFixed(1)) : 0;
    const catBookingsCount = cat?.bookingsCount || 0;
    const avgLeadTimeDays =
      agg.leadTimeCount > 0 ? Number((agg.leadTimeSum / agg.leadTimeCount).toFixed(1)) : 0;

    const unitDesc = `${agg.confirmedCount}W/${agg.priceFrictionLostCount}L · ${(histOcc * 100).toFixed(0)}% occ`;
    const categoryContext = `${v.category_name}: ${catBookingsCount} booking${catBookingsCount === 1 ? '' : 's'} across ${catFleet} active unit${catFleet === 1 ? '' : 's'} (${catSharePct}% bookings, ${catRevSharePct}% rev, ${catTurnoverPct}% turnover)`;
    const ruleContext = ruleExpiredWarning ? ` · Rule ended ${activeRule?.endDate}` : '';
    const evidence = `${unitDesc} · ${categoryContext}${ruleContext}`;

    let expectedBusinessImpact: string;
    if (adjustmentType === 'increase') {
      expectedBusinessImpact = `+€${Math.abs(threeDayDelta).toLocaleString()}/3d · ${projectedMonthlyRevenueDelta >= 0 ? '+' : '-'}€${Math.abs(projectedMonthlyRevenueDelta).toLocaleString()}/mo (estimate, ε=${elasticity})`;
    } else if (adjustmentType === 'decrease') {
      expectedBusinessImpact = `+${Math.abs(projectedConversionDeltaPercent)}% conv · ${projectedMonthlyRevenueDelta >= 0 ? '+' : ''}€${projectedMonthlyRevenueDelta.toLocaleString()}/mo (estimate, ε=${elasticity})`;
    } else {
      expectedBusinessImpact = `Equilibrium rate · holds conversion (estimate)`;
    }

    const priorityScore = Math.round(
      clamp(
        Math.abs(compositeScore) * 58 +
          Math.min(22, agg.bookingsCount * 4.5 + agg.priceFrictionLostCount * 2.5) +
          (status === 'pending_review' && adjustmentType !== 'maintain' ? 14 : 0) +
          (ruleExpiredWarning ? 18 : 0),
        5,
        99,
      ),
    );

    recommendations.push({
      recommendationId: recId,
      vehicleId: v.id,
      licensePlate: v.license_plate,
      brandId: v.brand_id || null,
      brand: v.brand_name,
      model: v.model_name,
      brandLogoUrl: v.brand_logo_url || null,
      category: v.category_name,
      imageUrl: v.primary_image_url || undefined,
      currentDailyPrice: currentPrice,
      suggestedPriceMin,
      suggestedPriceMax,
      suggestedAdjustmentPercent,
      adjustmentType,
      evidence,
      confidenceLevel,
      expectedBusinessImpact,
      humanApprovalRequired: true,
      status,
      appliedPrice,
      priorityScore,
      estimatedElasticity: elasticity,
      projectedConversionDeltaPercent,
      projectedMonthlyRevenueDelta,
      signals,
      ruleExpiredWarning,
      telemetry: {
        bookingsCount: agg.bookingsCount,
        confirmedCount: agg.confirmedCount,
        pendingCount: agg.pendingCount,
        lostCount: agg.lostCount,
        occupancyPercent: Number((histOcc * 100).toFixed(1)),
        forwardOccupancy30dPercent: Number((fwdOcc * 100).toFixed(1)),
        conversionRatePercent: Number((bayesianConv * 100).toFixed(1)),
        favoriteCount: enrich.favoriteCount,
        reviewCount: enrich.reviewCount,
        averageRating: enrich.averageRating,
        avgLeadTimeDays,
        categoryAvgPrice: Math.round(catStats.mean),
        peerPriceZScore: peerZ,
        unavailabilityDays30d: enrich.blockedDays30d,
      },
    });
  }

  return recommendations.sort((a, b) => {
    // Surface expired rules & high-priority actionable items first
    const expA = a.ruleExpiredWarning ? 1 : 0;
    const expB = b.ruleExpiredWarning ? 1 : 0;
    if (expA !== expB) return expB - expA;
    return (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
  });
}

/** Return dynamic European luxury seasonality benchmarks blended with empirical observation maturity. */
export function buildSeasonalityInsight(
  historicalDaysObserved = 0,
  reservations: ReservationDbRow[] = [],
  now: Date = new Date(),
): SeasonalityInsightDto {
  const profile = getSeasonalityProfileForDate(now);

  // Compute empirical seasonality index when multi-month reservation sample matures (>= 60 days, >= 2 months)
  let empiricalIndex: number | null = null;
  const committed = reservations.filter((r) => isCommittedStatus(r.status) || isPipelineStatus(r.status));
  if (historicalDaysObserved >= 60 && committed.length >= 12) {
    const monthlyCounts = new Map<number, number>();
    for (const r of committed) {
      const m = new Date(r.created_at).getUTCMonth() + 1;
      monthlyCounts.set(m, (monthlyCounts.get(m) || 0) + 1);
    }
    if (monthlyCounts.size >= 2) {
      const avgPerActiveMonth = committed.length / monthlyCounts.size;
      const currentMonthNum = now.getUTCMonth() + 1;
      const currCount = monthlyCounts.get(currentMonthNum) || 0;
      if (avgPerActiveMonth > 0) {
        empiricalIndex = Number(clamp(currCount / avgPerActiveMonth, 0.6, 1.5).toFixed(2));
      }
    }
  }

  const blendWeight = empiricalIndex !== null ? clamp(committed.length / 200, 0, 0.7) : 0;
  const blendedIndex =
    empiricalIndex !== null
      ? Number(((1 - blendWeight) * profile.index + blendWeight * empiricalIndex).toFixed(2))
      : profile.index;

  return {
    currentMonth: profile.monthName,
    seasonPhase: profile.phase,
    seasonalDemandIndex: blendedIndex,
    industryBenchmarkNotice: `${profile.monthName} seasonal baseline: ${profile.index.toFixed(2)}× (Summer peak 1.18–1.35× · Festive 1.22×).`,
    historicalSampleWarning:
      empiricalIndex !== null
        ? `${historicalDaysObserved} calendar days recorded · blended ${blendedIndex.toFixed(2)}× (${profile.index.toFixed(2)}× base / ${empiricalIndex.toFixed(2)}× internal).`
        : `${historicalDaysObserved} calendar day${historicalDaysObserved === 1 ? '' : 's'} recorded · baseline seasonal index.`,
    modeledIndex: profile.index,
    empiricalIndex,
    seasonalitySource: empiricalIndex !== null ? 'blended' : 'industry_baseline',
    nextPeakWindow: profile.nextPeakWindow,
  };
}
