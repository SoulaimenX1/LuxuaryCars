import {
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class PricingDemandOverviewQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'from must be a valid ISO date string (YYYY-MM-DD)',
  })
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'to must be a valid ISO date string (YYYY-MM-DD)',
  })
  to?: string;
}

export interface DataReadinessAssessmentDto {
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

export interface DemandCategoryBreakdownDto {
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

export interface DemandTimelinePointDto {
  date: string;
  bookingsCreated: number;
  activeRentals: number;
  dailyRevenue: number;
}

export interface UpcomingDemandPressureDto {
  horizonDays: number;
  periodLabel: string;
  confirmedBookings: number;
  pendingRequests: number;
  fleetUtilizationProjectedPercent: number;
  highPressureCategories: string[];
  lowPressureCategories: string[];
}

export interface DemandForecastDto {
  forecastId: string;
  horizonDays: 7 | 14 | 30;
  periodLabel: string;
  predictedBookingVolume: number;
  predictedRange: { min: number; max: number };
  historicalEvidence: string;
  confidenceLevel: 'low' | 'moderate' | 'high';
  dataCompleteness: number;
  mainFactors: string[];
  recommendedHumanAction: string;
  trendDirection?: 'accelerating' | 'steady' | 'softening';
  trendPercent?: number;
  seasonalMultiplier?: number;
  confirmedOnBooks?: number;
  pendingPipeline?: number;
}

export interface PricingSignalContributionDto {
  key: string;
  label: string;
  rawValue: string;
  normalizedScore: number;
  weightPercent: number;
  weightedContributionBps: number;
  direction: 'up' | 'down' | 'neutral';
}

export interface VehicleTelemetrySummaryDto {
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

export interface SmartPricingRecommendationDto {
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
  signals?: PricingSignalContributionDto[];
  telemetry?: VehicleTelemetrySummaryDto;
  ruleExpiredWarning?: boolean;
}

export class ApplyPricingRecommendationDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(50)
  @Max(50000)
  approvedPrice!: number;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  adminReason?: string;

  @IsOptional()
  @IsString()
  licensePlate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be in YYYY-MM-DD format',
  })
  startDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must be in YYYY-MM-DD format',
  })
  endDate?: string;
}

export class SimulatePricingRecommendationDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(50)
  @Max(50000)
  simulatedDailyPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(90)
  rentalDays?: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be in YYYY-MM-DD format',
  })
  startDate?: string;

  @IsOptional()
  @IsString()
  licensePlate?: string;
}

export class DismissPricingRecommendationDto {
  @IsOptional()
  @IsString()
  @MaxLength(280)
  reason?: string;
}

export class RollbackPricingRuleDto {
  @IsOptional()
  @IsString()
  @MaxLength(280)
  reason?: string;
}

export interface ScopedPricingRuleDto {
  ruleId: string;
  recommendationId: string;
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

export interface SimulationScenarioDto {
  days: number;
  label: string;
  currentGrossTotal: number;
  simulatedGrossTotal: number;
  difference: number;
  variancePercent: number;
}

export interface SimulationResultDto {
  recommendationId: string;
  vehicleId: string;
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
  scenarios: SimulationScenarioDto[];
  calculatedAt: string;
}

export interface SeasonalityInsightDto {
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

export interface PricingDemandOverviewResponseDto {
  enabled: boolean;
  dataReadiness: DataReadinessAssessmentDto;
  timeline: DemandTimelinePointDto[];
  categories: DemandCategoryBreakdownDto[];
  upcomingPressure: UpcomingDemandPressureDto[];
  forecasts: DemandForecastDto[];
  recommendations: SmartPricingRecommendationDto[];
  seasonality: SeasonalityInsightDto;
  generatedAt: string;
}
