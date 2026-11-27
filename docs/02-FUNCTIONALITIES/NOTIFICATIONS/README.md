# Real-Time SSE Inbox, Reminders & AES-256-GCM Email Outbox

## 1. Simple Functional Explanation

Combines public fleet notices, strictly user-scoped Server-Sent Events (SSE) inbox streaming, scheduled pickup/return/licence reminders, and a transactional email outbox encrypting sensitive tokens at rest.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer, Staff & Admin (Own inbox/preferences/SSE stream); Administrator (Outbox overview, manual retry & batch processing)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Connect to GET /notifications/inbox/stream with 25s SSE heartbeat
- Filter inbox by category/unread, toggle preferences, mark read or archived
- 15-minute scheduler scans T-48h/T-24h/T-2h pickups/returns & expiring driver licences
- Admin inspects customer_email_outbox delivery telemetry & retries failed dispatches

## 4. Business Rules

- Inbox queries strictly scope WHERE recipient_id = req.user.id (impossible to subscribe to or read another user's notices)
- Sensitive templates (email_verification, password_reset, check_in_code) encrypt with enc:v1: AES-256-GCM + HKDF before DB insert and redact body to [REDACTED AFTER DELIVERY] once sent
- 3 automated retries (EMAIL_OUTBOX_MAX_ATTEMPTS=3) with backoff delay before marking permanent failure

## 5. Frontend Pages

- `/notifications`
- `/admin/notifications`

## 6. Backend Components

- `NotificationsModule`
- `InboxController`
- `InboxService`
- `NotificationsController`
- `NotificationsService`
- `AdminCommunicationsController`
- `EmailOutboxService`

## 7. Related API Endpoints (13)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/admin/communications/overview` | `AdminCommunicationsController.getOverview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/admin/communications/outbox` | `AdminCommunicationsController.getOutbox` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/admin/communications/outbox/:id/retry` | `AdminCommunicationsController.retryOutbox` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/admin/communications/outbox/process` | `AdminCommunicationsController.triggerWorkerProcess` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **SSE** | `/notifications/inbox/stream` | `InboxController.stream` | JwtAuthGuard | — |
| **GET** | `/notifications/inbox` | `InboxController.list` | JwtAuthGuard | — |
| **GET** | `/notifications/inbox/unread-count` | `InboxController.unreadCount` | JwtAuthGuard | — |
| **GET** | `/notifications/inbox/preferences` | `InboxController.preferences` | JwtAuthGuard | — |
| **PATCH** | `/notifications/inbox/preferences` | `InboxController.updatePreferences` | JwtAuthGuard | — |
| **PATCH** | `/notifications/inbox/read-all` | `InboxController.readAll` | JwtAuthGuard | — |
| **PATCH** | `/notifications/inbox/:id/read` | `InboxController.markRead` | JwtAuthGuard | — |
| **PATCH** | `/notifications/inbox/:id/archive` | `InboxController.archive` | JwtAuthGuard | — |
| **GET** | `/notifications` | `NotificationsController.findPublished` | JwtAuthGuard | — |

## 8. Related PostgreSQL Tables (5)

[`notifications`](../../03-DATABASE/DATA_DICTIONARY.md#table-notifications), [`user_notifications`](../../03-DATABASE/DATA_DICTIONARY.md#table-user_notifications), [`notification_preferences`](../../03-DATABASE/DATA_DICTIONARY.md#table-notification_preferences), [`customer_email_outbox`](../../03-DATABASE/DATA_DICTIONARY.md#table-customer_email_outbox), [`notification_delivery_logs`](../../03-DATABASE/DATA_DICTIONARY.md#table-notification_delivery_logs)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg`](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg`](../../04-UML/SEQUENCE/10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.md))

## 12. Activity Diagram

- **N/A** — Stateless CRUD / event-driven flow covered directly in Sequence Diagram [`10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg`](../../04-UML/SEQUENCE/10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg).

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`11_NOTIFICATIONS_AND_OUTBOX.svg`](../../03-DATABASE/ERD_BY_MODULE/11_NOTIFICATIONS_AND_OUTBOX.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/11_NOTIFICATIONS_AND_OUTBOX.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 401 Missing JWT on SSE stream; Invalid UUID on :id mark read/archive rejected with 400.
- **Observed System Behavior Example:** Registration verification token is stored as enc:v1:... inside customer_email_outbox, delivered to SMTP/Mailpit within 30s, then overwritten with [REDACTED AFTER DELIVERY].

## 16. Related Automated Tests

- **Unit:** [`notifications/email-outbox.service.spec.ts`](../../../backend/src/notifications/email-outbox.service.spec.ts) (11 explicit cases)
- **Unit:** [`notifications/inbox.service.spec.ts`](../../../backend/src/notifications/inbox.service.spec.ts) (6 explicit cases)
- **Unit:** [`notifications/luxuar-email-template.spec.ts`](../../../backend/src/notifications/luxuar-email-template.spec.ts) (5 explicit cases)
