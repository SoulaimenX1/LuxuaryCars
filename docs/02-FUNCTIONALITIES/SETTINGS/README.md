# Platform Settings & System Health Probes

## 1. Simple Functional Explanation

Stores runtime configuration parameters in `platform_settings` (14 seeded keys initialized via `OnModuleInit`) alongside public application liveness `/health`.

## 2. Actors & Permissions

- **Actors & Access Level:** Visitor/Monitor (/health); Administrator (Read settings; Fresh <=120s Step-Up required to mutate)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Read platform configuration (/admin/settings)
- Update configuration keys under @RequireFreshStepUp({ maxAgeSeconds: 120 })
- Expose / and /health JSON liveness status

## 4. Business Rules

- 14 default keys: payment_hold_window_hours (24), vat_rate_percentage (20), supercar_min_age (25), hypercar_min_age (28), min_licence_years (2), deposit_hold_days (7), showroom_opens_at (08:00), showroom_closes_at (20:00), support_phone, support_email, base_currency (EUR), strict_licence_verification (true), dynamic_pricing_enabled (false), predictive_analytics_enabled (false)
- Showroom opening/closing hours validate HH:MM regex strictly

## 5. Frontend Pages

- `/admin/settings`

## 6. Backend Components

- `SettingsModule`
- `AppController`
- `AppService`
- `SettingsController`
- `SettingsService`
- `PlatformSetting`

## 7. Related API Endpoints (4)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/` | `AppController.getHello` | Public | — |
| **GET** | `/health` | `AppController.getHealth` | Public | — |
| **GET** | `/admin/settings` | `SettingsController.getSettings` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/admin/settings` | `SettingsController.updateSettings` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (2)

[`platform_settings`](../../03-DATABASE/DATA_DICTIONARY.md#table-platform_settings), [`typeorm_migrations`](../../03-DATABASE/DATA_DICTIONARY.md#table-typeorm_migrations)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg`](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg`](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`04_ADMIN_SECURITY_SESSION_STATE.svg`](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/04_ADMIN_SECURITY_SESSION_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`12_PLATFORM_SETTINGS_AND_MIGRATIONS.svg`](../../03-DATABASE/ERD_BY_MODULE/12_PLATFORM_SETTINGS_AND_MIGRATIONS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/12_PLATFORM_SETTINGS_AND_MIGRATIONS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 FRESH_PASSKEY_REQUIRED if elevation > 120s old; 403 ADMIN_MFA_STEP_UP_REQUIRED in read-only admin state (live verified).
- **Observed System Behavior Example:** Live verification confirmed GET /api/admin/settings returns 200 in ADMIN_READ_ONLY while PATCH returns 403 ADMIN_MFA_STEP_UP_REQUIRED.

## 16. Related Automated Tests

- **Unit:** [`app.controller.spec.ts`](../../../backend/src/app.controller.spec.ts) (1 explicit cases)
- **Unit:** [`settings/settings.service.spec.ts`](../../../backend/src/settings/settings.service.spec.ts) (5 explicit cases)
- **E2E:** [`test/app.e2e-spec.ts`](../../../backend/test/app.e2e-spec.ts) (1 explicit cases)
