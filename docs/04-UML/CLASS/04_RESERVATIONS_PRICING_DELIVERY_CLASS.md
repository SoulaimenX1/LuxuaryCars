# Class Diagram — Reservations, Quotes, Dynamic Pricing & Schedulers

AST-verified booking orchestrators, no-show & auto-archive background services, quote verification, and dynamic pricing.

- **Rendered SVG Preview:** [`04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg`](04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg)
- **Editable Mermaid Source:** [`04_RESERVATIONS_PRICING_DELIVERY_CLASS.mmd`](04_RESERVATIONS_PRICING_DELIVERY_CLASS.mmd)

```mermaid
classDiagram
    class ReservationsController {
        <<Controller>>
        +createReservation(request, dto)
        +getMyReservations(request)
        +issueMyCheckInCode(request, reservationNumber)
        +getByNumber(request, reservationNumber)
        +cancelMyReservation(request, reservationNumber)
    }
    class ReservationsAdminController {
        <<Controller>>
        +getPendingReservations()
        +getAllReservations(request)
        +getUnavailability(month)
        +getUnavailabilityHistory(month)
        +createUnavailability(request, dto)
        +updateUnavailability(id, dto)
        +releaseUnavailability(id, request, dto)
        +rejectReservation(reservationNumber, request, dto)
        +approveReservation(reservationNumber, request)
        +confirmReservation(reservationNumber, request)
        +cancelUnpaid(reservationNumber, request)
        +updateReservation(reservationNumber, dto)
        +previewReservationEdit(reservationNumber, dto)
        +archiveReservation(reservationNumber, request)
        +restoreReservation(reservationNumber, request)
        +previewAutoArchive()
    }
    class ReservationsService {
        <<Service>>
        -parseDate(value, fieldName)
        +createReservation(userId, dto)
        -insertServicePoints(manager, reservationId, params)
        +findMyReservations(userId)
        +issueMyCheckInCode(userId, reservationNumber)
        +cancelMyReservation(userId, reservationNumber)
        +findOneByNumber(userId, reservationNumber, isAdmin)
    }
    class ReservationsAdminService {
        <<Service>>
        +findPendingReservations()
        +findAllReservations(user)
        +getUnavailability(month)
        +createUnavailability(adminId, dto)
        +updateUnavailability(id, dto)
        +releaseUnavailability(id, adminId, reason)
        +getUnavailabilityHistory(month)
        +rejectReservation(reservationNumber, adminId, reason)
        +confirmReservation(reservationNumber, adminId)
        +approveReservation(reservationNumber, adminId)
        +cancelUnpaidReservation(reservationNumber, adminId)
        +updateReservation(reservationNumber, dto)
        +previewReservationEdit(reservationNumber, dto)
        +archiveReservation(reservationNumber, adminId)
        +restoreReservation(reservationNumber, adminId)
        +deleteReservation(reservationNumber)
    }
    class NoShowService {
        <<Scheduler Service>>
        +logger: unknown
        +gracePeriodMinutes: number
        +scanIntervalMs: number
        +timer: ReturnType typeof setInterval undefined
        +scanExpiredReservations()
        +onModuleInit()
        -runScan()
        +startScheduler(intervalMs)
        +stopScheduler()
        -runScheduledTick()
        +onModuleDestroy()
    }
    class ReservationAutoArchiveService {
        <<Scheduler Service>>
        +logger: unknown
        +scanIntervalMs: number
        +timer: ReturnType typeof setInterval undefined
        +activeSweep: Promise ReconciliationSummary undefined
        +onModuleInit()
        +onModuleDestroy()
        +startScheduler(intervalMs)
        +stopScheduler()
        -runScheduledTick()
        +archiveIfEligibleInManager(manager, reservationId, context)
        +getOperationalBlockersInManager(manager, reservationId)
        +tryAutoArchiveReservation(reservationId, context)
    }
    class DeliveryController {
        <<Controller>>
        +quote(req, dto)
    }
    class DeliveryService {
        <<Service>>
        +createQuote(dto, userId)
    }
    class AdminPricingController {
        <<Controller>>
        +getStatus()
        +toggle(body, req)
        +getApprovedRules()
        +applyRule(body, req)
        +rollbackRule(ruleId, body, req)
    }
    class DynamicPricingService {
        <<Service>>
        +logger: unknown
        +runtimeEnabled: boolean null
        +onModuleInit()
        +syncFromDatabase()
        +ensureSettingsRow()
        +isEnabled()
        +getStatus()
        +setEnabled(enabled, actorId)
        +getApprovedPricingRules()
        +saveApprovedPricingRules(rules)
        +applyScopedRule(dto, recommendationId, actorId)
        +rollbackPricingRule(ruleId, reason, actorId)
    }
    ReservationsController --> ReservationsService : customer flows
    ReservationsAdminController --> ReservationsAdminService : admin workflows
    ReservationsAdminController --> ReservationAutoArchiveService : reconcile/preview
    DeliveryController --> DeliveryService : computes quotes
    AdminPricingController --> DynamicPricingService : manages pricing rules
    ReservationsService --> DeliveryService : binds quote/service points
    ReservationsService --> DynamicPricingService : adjusts daily pricing
```

## Source Files

- `ReservationsController` — [backend/src/reservations/reservations.controller.ts](../../../backend/src/reservations/reservations.controller.ts)
- `ReservationsAdminController` — [backend/src/reservations/reservations-admin.controller.ts](../../../backend/src/reservations/reservations-admin.controller.ts)
- `ReservationsService` — [backend/src/reservations/reservations.service.ts](../../../backend/src/reservations/reservations.service.ts)
- `ReservationsAdminService` — [backend/src/reservations/reservations-admin.service.ts](../../../backend/src/reservations/reservations-admin.service.ts)
- `NoShowService` — [backend/src/reservations/no-show.service.ts](../../../backend/src/reservations/no-show.service.ts)
- `ReservationAutoArchiveService` — [backend/src/reservations/reservation-auto-archive.service.ts](../../../backend/src/reservations/reservation-auto-archive.service.ts)
- `DeliveryController` — [backend/src/delivery/delivery.controller.ts](../../../backend/src/delivery/delivery.controller.ts)
- `DeliveryService` — [backend/src/delivery/delivery.service.ts](../../../backend/src/delivery/delivery.service.ts)
- `AdminPricingController` — [backend/src/pricing/admin-pricing.controller.ts](../../../backend/src/pricing/admin-pricing.controller.ts)
- `DynamicPricingService` — [backend/src/pricing/dynamic-pricing.service.ts](../../../backend/src/pricing/dynamic-pricing.service.ts)
