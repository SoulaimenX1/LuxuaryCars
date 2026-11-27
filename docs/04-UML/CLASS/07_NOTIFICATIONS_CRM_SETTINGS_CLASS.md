# Class Diagram — Notifications, CRM, Security Admin, Settings & Premium

AST-verified controllers and services covering SSE notifications, encrypted outbox, customer CRM, audit inspection, platform settings, and loyalty.

- **Rendered SVG Preview:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg`](07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg)
- **Editable Mermaid Source:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.mmd`](07_NOTIFICATIONS_CRM_SETTINGS_CLASS.mmd)

```mermaid
classDiagram
    class InboxController {
        <<SSE + REST Controller>>
        +stream(req)
        +list(req, category, unread, page)
        +unreadCount(req)
        +preferences(req)
        +updatePreferences(req, input)
        +readAll(req)
        +markRead(req, id)
        +archive(req, id)
    }
    class InboxService {
        <<Service + Scheduler>>
        +logger: unknown
        +timer: ReturnType typeof setInterval undefined
        +running: unknown
        +listeners: unknown
        +subscribe(userId, listener)
        -publish(userId, item)
        +list(userId, category, unread, offset)
        +unreadCount(userId)
        +markRead(userId, id)
        +readAll(userId)
        +archive(userId, id)
        +preferences(userId)
        +updatePreferences(userId, values)
        -insert(recipientId, category, priority, title)
        -describeReservation(reservation)
        +reservationEvent(event, reservation)
    }
    class NotificationsController {
        <<Controller>>
        +findPublished()
    }
    class NotificationsService {
        <<Service>>
        +logger: unknown
        +findPublished()
        +createVehicleNotification(input)
        +notifyNewVehicle(params)
    }
    class AdminCommunicationsController {
        <<Controller>>
        +getOverview()
        +getOutbox(status, search, page, limit)
        +retryOutbox(id)
        +triggerWorkerProcess()
    }
    class EmailOutboxService {
        <<Service + Scheduler>>
        +logger: unknown
        +timer: ReturnType typeof setInterval undefined
        +running: unknown
        +schemaEnsured: unknown
        +onModuleInit()
        +onModuleDestroy()
        +startScheduler(intervalMs)
        +stopScheduler()
        +setTransport(transport)
        +getSmtpConfigSnapshot(recipientEmail)
        +computeRetryDelayMs(attemptNumber)
        +sanitizeError(error)
        +shouldProtectContent(templateType, message, htmlMessage)
        +encryptOutboxContent(plaintext, aadContext)
        +decryptOutboxContent(stored, aadContext)
        +ensureSchema()
        +enqueueEmail(input)
        +processOutboxBatch(limit)
    }
    class AdminCustomersController {
        <<Controller>>
        +findAll()
        +findById(id)
        +suspend(id, request)
        +reactivate(id, request)
    }
    class AdminCustomersService {
        <<Service>>
        +findAll()
        +findById(id)
        +suspendCustomer(id, adminId)
        +reactivateCustomer(id, adminId)
        -changeAccountStatus(id, adminId, status)
    }
    class AdminSecurityController {
        <<Controller>>
        +getOverview()
        +getSecurityActivity(category, page, limit)
        +getAuditLogs(action, entityType, search, page)
    }
    class AdminSecurityService {
        <<Service>>
        +logger: unknown
        +getSecurityOverview()
        +getAuditLogs(options)
        +getSecurityActivity(options)
    }
    class SettingsController {
        <<Controller>>
        +getSettings()
        +updateSettings(body, req)
    }
    class SettingsService {
        <<Service>>
        +logger: unknown
        +schemaEnsured: unknown
        +onModuleInit()
        +ensureSchema()
        +getSettings()
        +updateSettings(input, actorId)
    }
    class ProfileController {
        <<Controller>>
        +getMyProfile(request)
        +updateMyProfile(request, dto)
    }
    class CustomerProfilesController {
        <<Controller>>
        +createMyProfile(request, dto)
        +updateMyProfile(request, dto)
        +getMyProfile(request)
    }
    class CustomerProfilesService {
        <<Service>>
        -parseDate(value, fieldName)
        -buildValidatedProfile(dto)
        -isUniqueViolation(error)
        +createProfile(userId, dto)
        +updateProfile(userId, dto)
        +findMyProfile(userId)
    }
    class PremiumController {
        <<Controller>>
        +locations()
        +options()
        +quote(body)
        +reviews(vehicleId)
        +editorialReviews(vehicleId)
        +favorites(req)
        +favorite(req, vehicleId)
        +loyalty(req)
        +reviewable(req)
        +review(req, body)
        +checkin(req, number, body)
    }
    class PremiumAdminController {
        <<Controller>>
        +locations()
        +upsertLocation(body)
        +deleteLocation(id)
        +extras()
        +upsertExtra(body)
        +deleteExtra(id)
        +promotions()
        +upsertPromo(body)
        +deletePromo(code)
    }
    class PremiumService {
        <<Service>>
        +quote(input, executor, lockPromotion)
        +publicLocations()
        +allLocations()
        +manageLocation(dto)
        +deleteLocation(id)
        +publicOptions()
        +toggleFavorite(userId, vehicleId)
        +favorites(userId)
        +reviews(vehicleId)
        +editorialReviews(vehicleId)
        +addReview(userId, input)
        +reviewableReservations(userId)
        +loyalty(userId)
        +checkin(userId, reservationNumber, notes)
    }
    InboxController --> InboxService : SSE & preferences
    NotificationsController --> NotificationsService : announcements
    AdminCommunicationsController --> EmailOutboxService : outbox retries
    InboxService --> EmailOutboxService : reminder dispatch
    AdminCustomersController --> AdminCustomersService : CRM & suspend/reactivate
    AdminSecurityController --> AdminSecurityService : telemetry & audit logs
    SettingsController --> SettingsService : platform_settings
    CustomerProfilesController --> CustomerProfilesService : driver licence KYC
    PremiumController --> PremiumService : favorites, loyalty, reviews
    PremiumAdminController --> PremiumService : extras, locations, promotions
```

## Source Files

- `InboxController` — [backend/src/notifications/inbox.controller.ts](../../../backend/src/notifications/inbox.controller.ts)
- `InboxService` — [backend/src/notifications/inbox.service.ts](../../../backend/src/notifications/inbox.service.ts)
- `NotificationsController` — [backend/src/notifications/notifications.controller.ts](../../../backend/src/notifications/notifications.controller.ts)
- `NotificationsService` — [backend/src/notifications/notifications.service.ts](../../../backend/src/notifications/notifications.service.ts)
- `AdminCommunicationsController` — [backend/src/notifications/admin-communications.controller.ts](../../../backend/src/notifications/admin-communications.controller.ts)
- `EmailOutboxService` — [backend/src/notifications/email-outbox.service.ts](../../../backend/src/notifications/email-outbox.service.ts)
- `AdminCustomersController` — [backend/src/admin-customers/admin-customers.controller.ts](../../../backend/src/admin-customers/admin-customers.controller.ts)
- `AdminCustomersService` — [backend/src/admin-customers/admin-customers.service.ts](../../../backend/src/admin-customers/admin-customers.service.ts)
- `AdminSecurityController` — [backend/src/admin-security/admin-security.controller.ts](../../../backend/src/admin-security/admin-security.controller.ts)
- `AdminSecurityService` — [backend/src/admin-security/admin-security.service.ts](../../../backend/src/admin-security/admin-security.service.ts)
- `SettingsController` — [backend/src/settings/settings.controller.ts](../../../backend/src/settings/settings.controller.ts)
- `SettingsService` — [backend/src/settings/settings.service.ts](../../../backend/src/settings/settings.service.ts)
- `ProfileController` — [backend/src/profile/profile.controller.ts](../../../backend/src/profile/profile.controller.ts)
- `CustomerProfilesController` — [backend/src/customer-profiles/customer-profiles.controller.ts](../../../backend/src/customer-profiles/customer-profiles.controller.ts)
- `CustomerProfilesService` — [backend/src/customer-profiles/customer-profiles.service.ts](../../../backend/src/customer-profiles/customer-profiles.service.ts)
- `PremiumController` — [backend/src/premium/premium.controller.ts](../../../backend/src/premium/premium.controller.ts)
- `PremiumAdminController` — [backend/src/premium/premium-admin.controller.ts](../../../backend/src/premium/premium-admin.controller.ts)
- `PremiumService` — [backend/src/premium/premium.service.ts](../../../backend/src/premium/premium.service.ts)
