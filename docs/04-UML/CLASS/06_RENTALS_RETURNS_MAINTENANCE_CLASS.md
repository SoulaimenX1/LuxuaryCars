# Class Diagram — Rentals, Returns, Maintenance & Executive Intelligence

Real AST class graph covering rental check-ins, return settlements, cleaning preparation release, and predictive maintenance/pricing dashboards.

- **Rendered SVG Preview:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg`](06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg)
- **Editable Mermaid Source:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.mmd`](06_RENTALS_RETURNS_MAINTENANCE_CLASS.mmd)

```mermaid
classDiagram
    class RentalsController {
        <<Controller>>
        +findAll(request)
        +extendRental(rentalId, dto, request)
        +startRental(dto, request)
        +uploadCheckInPhoto(rentalId, file, request)
        +findCheckInPhotos(rentalId, request)
        +checkInPhoto(photoId, request, response)
    }
    class RentalsCustomerController {
        <<Controller>>
        +findMine(request)
    }
    class RentalsService {
        <<Service>>
        +findAll(user)
        +findMyRentals(customerId)
        +extendRental(adminId, rentalId, dto)
        +startRental(adminId, dto)
        +uploadCheckInPhoto(staffId, rentalId, file)
        +findCheckInPhotos(staffId, rentalId)
        +checkInPhoto(staffId, photoId)
    }
    class ReturnsController {
        <<Controller>>
        +policy()
        +damages(id, req)
        +upload(id, file)
        +photo(id, res)
        +setPolicy(dto)
        +returnRentalForAgency(id, body, req)
        +returnPhotos(id, req)
        +uploadReturnPhoto(id, file, req)
        +returnPhoto(id, req, res)
        +releaseVehicle(id, body, req)
        +closeRental(id, req)
    }
    class ReturnsService {
        <<Service>>
        +getPolicy()
        +updatePolicy(input)
        -requireAgencyAccess(db, actorId, rentalId, lock)
        +registerReturn(actorId, rentalId, input)
        +damages(rentalId, actorId)
        +uploadDamagePhoto(damageId, file)
        +damagePhoto(damageId)
        -returnAccess(actorId, rentalId)
        +returnPhotos(actorId, rentalId)
        +uploadReturnPhoto(actorId, rentalId, file)
        +returnPhoto(actorId, photoId)
        +releaseVehicle(adminId, rentalId, input)
    }
    class DashboardController {
        <<Controller>>
        +getAdminDashboard()
        +getAdminIntelligence(query)
        +getFleetMaintenanceOverview()
        +recordMaintenanceActivity(dto, req)
        +getPricingDemandOverview(query)
        +applyPricingRecommendation(recommendationId, licensePlate, dto, req)
        +simulatePricingRecommendation(recommendationId, dto)
        +dismissPricingRecommendation(recommendationId, dto, req)
        +getApprovedPricingRules()
        +rollbackPricingRule(ruleId, dto, req)
        +getOperationsRiskOverview(query)
        +sendOperationsReminder(dto, req)
        +flagOperationsRiskForReview(dto, req)
        +resolveOperationsRisk(dto, req)
        +cancelExpiredReservation(dto, req)
    }
    class DashboardService {
        <<Service>>
        -buildStatistics(rows)
        +getSummary()
    }
    class DashboardIntelligenceService {
        <<Service>>
        +cache: unknown
        +cacheTtlMs: unknown
        +clearCache()
        +classifyPaymentRecord(p)
        +resolveDateWindow(query)
        +getExecutiveReport(query)
        -buildComparison(current, previous)
        -buildTimeSeries(params)
    }
    class FleetMaintenanceIntelligenceService {
        <<Service>>
        +getFleetMaintenanceOverview(referenceNow)
        +recordMaintenanceActivity(dto, actorId)
        +evaluateVehicleHealth(params)
        -queryVehiclesWithRevenue()
        -queryUnavailabilityHistory()
        -queryPreparationMaintenanceOrders()
    }
    class PricingDemandIntelligenceService {
        <<Service>>
        +logger: unknown
        -checkIsEnabled()
        -getStoredRules()
        -saveStoredRules(rules)
        -getDismissedRecommendations()
        -saveDismissedRecommendations(items)
        +getApprovedPricingRules()
        +getPricingDemandOverview(query)
        +simulateRecommendation(recommendationId, dto)
    }
    class OperationsRiskMonitorService {
        <<Service>>
        +logger: unknown
        +SINGLE_SHOWROOM_CODE: unknown
        +SINGLE_SHOWROOM_NAME: unknown
        +getOperationsRiskOverview(query)
        -toSafeIso(dateVal)
        -detectPaymentDeadlineRisks()
        -detectPaymentDiscrepancyRisks()
        -detectReturnRisks()
        -detectAvailabilityConflicts()
        -detectVehicleReadinessRisks()
        -detectRecordInconsistencies()
    }
    RentalsController --> RentalsService : handover check-in & extensions
    RentalsCustomerController --> RentalsService : customer active rentals
    ReturnsController --> ReturnsService : physical return, damages & release
    DashboardController --> DashboardService : KPI summary
    DashboardController --> DashboardIntelligenceService : executive analytics
    DashboardController --> FleetMaintenanceIntelligenceService : predictive maintenance
    DashboardController --> PricingDemandIntelligenceService : recommendations
    DashboardController --> OperationsRiskMonitorService : risk actions
```

## Source Files

- `RentalsController` — [backend/src/rentals/rentals.controller.ts](../../../backend/src/rentals/rentals.controller.ts)
- `RentalsCustomerController` — [backend/src/rentals/rentals-customer.controller.ts](../../../backend/src/rentals/rentals-customer.controller.ts)
- `RentalsService` — [backend/src/rentals/rentals.service.ts](../../../backend/src/rentals/rentals.service.ts)
- `ReturnsController` — [backend/src/returns/returns.controller.ts](../../../backend/src/returns/returns.controller.ts)
- `ReturnsService` — [backend/src/returns/returns.service.ts](../../../backend/src/returns/returns.service.ts)
- `DashboardController` — [backend/src/dashboard/dashboard.controller.ts](../../../backend/src/dashboard/dashboard.controller.ts)
- `DashboardService` — [backend/src/dashboard/dashboard.service.ts](../../../backend/src/dashboard/dashboard.service.ts)
- `DashboardIntelligenceService` — [backend/src/dashboard/dashboard-intelligence.service.ts](../../../backend/src/dashboard/dashboard-intelligence.service.ts)
- `FleetMaintenanceIntelligenceService` — [backend/src/dashboard/fleet-maintenance-intelligence.service.ts](../../../backend/src/dashboard/fleet-maintenance-intelligence.service.ts)
- `PricingDemandIntelligenceService` — [backend/src/dashboard/pricing-demand-intelligence.service.ts](../../../backend/src/dashboard/pricing-demand-intelligence.service.ts)
- `OperationsRiskMonitorService` — [backend/src/dashboard/operations-risk-monitor.service.ts](../../../backend/src/dashboard/operations-risk-monitor.service.ts)
