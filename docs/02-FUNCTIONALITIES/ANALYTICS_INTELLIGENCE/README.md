# Executive Dashboard, Predictive Demand & Operations Risk Monitor

## 1. Simple Functional Explanation

Powers executive KPIs (`/dashboard/admin`), predictive analytics telemetry, pricing-demand recommendations with dry-run simulation, and operations-risk triage actions (`send-reminder`, `flag-review`, `resolve`, `cancel-expired`).

## 2. Actors & Permissions

- **Actors & Access Level:** Administrator (Reads non-mutating intelligence; MFA step-up required for operations actions & pricing rule apply/dismiss/rollback)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Read fleet, revenue, customer, and reservation KPI summary (/dashboard/admin)
- Query predictive intelligence & simulate pricing recommendations
- Execute risk remediation actions on stalled/expired/flagged reservations

## 4. Business Rules

- Predictive analytics endpoints check ENABLE_PREDICTIVE_ANALYTICS / platform_settings toggle before exposing predictive outputs
- Simulated pricing adjustments execute read-only previews before mutating rates

## 5. Frontend Pages

- `/admin`
- `/admin/pricing`
- `/admin/analytics`
- `/admin/maintenance`

## 6. Backend Components

- `DashboardModule`
- `DashboardController`
- `DashboardService`
- `DashboardIntelligenceService`
- `PricingDemandIntelligenceService`
- `OperationsRiskMonitorService`

## 7. Related API Endpoints (13)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/dashboard/admin` | `DashboardController.getAdminDashboard` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/dashboard/admin/intelligence` | `DashboardController.getAdminIntelligence` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/dashboard/admin/pricing-demand/overview` | `DashboardController.getPricingDemandOverview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/apply` | `DashboardController.applyPricingRecommendation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/simulate` | `DashboardController.simulatePricingRecommendation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/dismiss` | `DashboardController.dismissPricingRecommendation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/dashboard/admin/pricing-demand/rules` | `DashboardController.getApprovedPricingRules` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/pricing-demand/rules/:id/rollback` | `DashboardController.rollbackPricingRule` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/dashboard/admin/operations-risk/overview` | `DashboardController.getOperationsRiskOverview` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/dashboard/admin/operations-risk/actions/send-reminder` | `DashboardController.sendOperationsReminder` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/operations-risk/actions/flag-review` | `DashboardController.flagOperationsRiskForReview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/operations-risk/actions/resolve` | `DashboardController.resolveOperationsRisk` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/dashboard/admin/operations-risk/actions/cancel-expired` | `DashboardController.cancelExpiredReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (6)

[`reservations`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservations), [`rentals`](../../03-DATABASE/DATA_DICTIONARY.md#table-rentals), [`payments`](../../03-DATABASE/DATA_DICTIONARY.md#table-payments), [`vehicles`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicles), [`platform_settings`](../../03-DATABASE/DATA_DICTIONARY.md#table-platform_settings), [`audit_logs`](../../03-DATABASE/DATA_DICTIONARY.md#table-audit_logs)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg`](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg`](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/03_PRIVILEGED_ADMIN_ZERO_TRUST_OPERATION.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`05_RESERVATIONS_AND_PRICING.svg`](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Customer/Staff calling executive dashboard endpoints or un-elevated admin running operations actions.
- **Observed System Behavior Example:** GET /admin/analytics cleanly redirects users to /admin/pricing#insights while /dashboard/admin supplies dashboard overview cards.

## 16. Related Automated Tests

- **Unit:** [`dashboard/dashboard-intelligence.spec.ts`](../../../backend/src/dashboard/dashboard-intelligence.spec.ts) (7 explicit cases)
- **Unit:** [`dashboard/operations-risk-monitor.spec.ts`](../../../backend/src/dashboard/operations-risk-monitor.spec.ts) (15 explicit cases)
- **Unit:** [`dashboard/predictive-analytics-security.spec.ts`](../../../backend/src/dashboard/predictive-analytics-security.spec.ts) (12 explicit cases)
- **Unit:** [`dashboard/pricing-demand-intelligence.spec.ts`](../../../backend/src/dashboard/pricing-demand-intelligence.spec.ts) (7 explicit cases)
