/**
 * Centralized Domain Types for Dynamic Pricing & Predictive Analytics
 * Eliminates duplicate interface definitions across admin interfaces.
 */

export interface PricingStatusResponse {
  enabled: boolean;
  source: 'database' | 'environment_fallback';
  updatedAt?: string;
  updatedBy?: string | null;
  activeRules: {
    seasonalPeak: boolean;
    weekendPrime: boolean;
    categoryTiers: number;
    durationPrivilege: number;
    demandTelemetryGated: boolean;
  };
}

export interface ScopedPricingRule {
  ruleId: string;
  recommendationId?: string;
  vehicleId: string;
  licensePlate: string;
  brandId?: string | null;
  brand: string;
  model: string;
  brandLogoUrl?: string | null;
  category: string;
  imageUrl?: string;
  originalDailyPrice: number;
  approvedDailyPrice: number;
  variancePercent: number;
  startDate?: string;
  endDate?: string;
  adminReason: string;
  approvedBy?: string;
  appliedAt: string;
  status: 'active' | 'rolled_back' | 'expired';
  rolledBackAt?: string;
  rolledBackBy?: string;
  rollbackReason?: string;
}

export interface DataReadiness {
  status: 'sparse' | 'moderate' | 'sufficient';
  dataCompletenessPercentage: number;
  historicalBookingsCount: number;
  historicalDaysObserved: number;
  availableFleetCount: number;
  activeLocationsCount: number;
  hasSearchLogs: boolean;
  hasMultiYearHistory: boolean;
  missingDataFactors: string[];
  readinessNotes: string;
}

export interface Forecast {
  forecastId: string;
  horizonDays: 7 | 14 | 30;
  periodLabel: string;
  predictedBookingVolume: number;
  predictedRange: { min: number; max: number };
  historicalEvidence: string;
  confidenceLevel: 'low' | 'moderate' | 'high';
  dataCompleteness?: number;
  mainFactors?: string[];
  recommendedHumanAction: string;
  trendDirection?: 'accelerating' | 'steady' | 'softening';
  trendPercent?: number;
  seasonalMultiplier?: number;
  confirmedOnBooks?: number;
  pendingPipeline?: number;
}

export interface CategoryBreakdown {
  categoryId: string;
  categoryName: string;
  fleetCount: number;
  bookingsCount: number;
  demandSharePercent: number;
  avgDailyPrice: number;
  confirmedRevenue: number;
  utilizationScore: number;
  occupancyPercent?: number;
  turnoverRatio?: number;
  confirmedBookingsCount?: number;
  lostBookingsCount?: number;
  conversionRatePercent?: number;
  averageLeadTimeDays?: number;
  averageRentalDays?: number;
  priceElasticity?: number;
  minDailyPrice?: number;
  maxDailyPrice?: number;
}

export interface PricingSignalContribution {
  key: string;
  label: string;
  rawValue: string;
  normalizedScore: number;
  weightPercent: number;
  weightedContributionBps: number;
  direction: 'up' | 'down' | 'neutral';
}

export interface VehicleTelemetrySummary {
  bookingsCount: number;
  confirmedCount: number;
  pendingCount: number;
  lostCount: number;
  occupancyPercent: number;
  forwardOccupancy30dPercent: number;
  conversionRatePercent: number;
  favoriteCount: number;
  reviewCount: number;
  averageRating: number | null;
  avgLeadTimeDays: number;
  categoryAvgPrice: number;
  peerPriceZScore: number;
  unavailabilityDays30d: number;
}

export interface Recommendation {
  recommendationId: string;
  vehicleId: string;
  licensePlate: string;
  brandId?: string | null;
  brand: string;
  model: string;
  brandLogoUrl?: string | null;
  category: string;
  imageUrl?: string;
  currentDailyPrice: number;
  suggestedPriceMin: number;
  suggestedPriceMax: number;
  suggestedAdjustmentPercent: number;
  adjustmentType: 'increase' | 'decrease' | 'maintain';
  evidence: string;
  confidenceLevel: 'low' | 'moderate' | 'high';
  expectedBusinessImpact: string;
  humanApprovalRequired: boolean;
  status: 'pending_review' | 'applied' | 'dismissed';
  appliedPrice?: number;
  priorityScore?: number;
  estimatedElasticity?: number;
  projectedConversionDeltaPercent?: number;
  projectedMonthlyRevenueDelta?: number;
  signals?: PricingSignalContribution[];
  telemetry?: VehicleTelemetrySummary;
  ruleExpiredWarning?: boolean;
}

export interface SeasonalityInsight {
  currentMonth: string;
  seasonPhase: string;
  seasonalDemandIndex: number;
  industryBenchmarkNotice: string;
  historicalSampleWarning: string;
  modeledIndex?: number;
  empiricalIndex?: number | null;
  seasonalitySource?: 'industry_baseline' | 'blended';
  nextPeakWindow?: string;
}

export interface AnalyticsData {
  enabled: boolean;
  dataReadiness: DataReadiness;
  forecasts: Forecast[];
  categories: CategoryBreakdown[];
  recommendations: Recommendation[];
  seasonality: SeasonalityInsight;
  generatedAt: string;
}

export interface SimulationResult {
  recommendationId: string;
  licensePlate: string;
  brand: string;
  model: string;
  category: string;
  currentDailyPrice: number;
  simulatedDailyPrice: number;
  variancePercent: number;
  rentalDays: number;
  currentGrossTotal: number;
  simulatedGrossTotal: number;
  varianceTotal: number;
  dynamicPricingActive: boolean;
  estimatedElasticity?: number;
  projectedDemandDeltaPercent?: number;
  projectedMonthlyRevenueCurrent?: number;
  projectedMonthlyRevenueSimulated?: number;
  projectedMonthlyRevenueDelta?: number;
  simulationStartDate?: string;
  breakdown: {
    baseDailyRate: number;
    effectiveDailyRate: number;
    durationDiscountAmount: number;
    taxesAmount: number;
    adjustments: Array<{ code: string; label: string; percentage: number; amount: number }>;
  };
  scenarios: Array<{
    days: number;
    label: string;
    currentGrossTotal: number;
    simulatedGrossTotal: number;
    difference: number;
    variancePercent: number;
  }>;
}
