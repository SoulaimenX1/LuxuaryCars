# Fleet Maintenance Windows & Predictive Maintenance Intelligence

## 1. Simple Functional Explanation

Combines physical workshop maintenance lifecycles (`/vehicles/:id/maintenance/*`), incident tracking tables, and executive predictive maintenance alerting (`/dashboard/admin/maintenance/*`).

## 2. Actors & Permissions

- **Actors & Access Level:** Administrator (MFA step-up on start, finish, and record creation)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Inspect fleet-wide maintenance overview & affected upcoming reservations
- Start maintenance window (transitioning vehicle -> maintenance) & finish maintenance (-> active)
- Create predictive maintenance interventions from dashboard analytics

## 4. Business Rules

- Prevent duplicate maintenance log creation on idempotent conflicts (maintenance-audit.e2e-spec.ts)
- Vehicles in maintenance status are excluded from public available searches
- Starting maintenance surfaces impacted future reservations with deep links for proactive reassignment

## 5. Frontend Pages

- `/admin/maintenance`
- `/admin/vehicles`

## 6. Backend Components

- `VehiclesController`
- `VehiclesService`
- `DashboardController`
- `FleetMaintenanceIntelligenceService`

## 7. Related API Endpoints (6)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/dashboard/admin/maintenance/overview` | `DashboardController.getFleetMaintenanceOverview` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/dashboard/admin/maintenance/records` | `DashboardController.recordMaintenanceActivity` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/vehicles/maintenance/overview` | `VehiclesController.getMaintenanceOverview` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/vehicles/:id/maintenance` | `VehiclesController.getVehicleMaintenance` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/vehicles/:id/maintenance/start` | `VehiclesController.startVehicleMaintenance` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicles/:id/maintenance/finish` | `VehiclesController.finishVehicleMaintenance` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (8)

[`vehicle_maintenance_logs`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_maintenance_logs), [`vehicle_unavailability`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_unavailability), [`vehicle_unavailability_audit`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_unavailability_audit), [`incidents`](../../03-DATABASE/DATA_DICTIONARY.md#table-incidents), [`incident_damages`](../../03-DATABASE/DATA_DICTIONARY.md#table-incident_damages), [`incident_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-incident_events), [`incident_evidence`](../../03-DATABASE/DATA_DICTIONARY.md#table-incident_evidence), [`incident_vehicle_actions`](../../03-DATABASE/DATA_DICTIONARY.md#table-incident_vehicle_actions)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg`](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`09_MAINTENANCE_OPERATIONS.svg`](../../04-UML/SEQUENCE/09_MAINTENANCE_OPERATIONS.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/09_MAINTENANCE_OPERATIONS.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`03_VEHICLE_AND_MAINTENANCE_STATE.svg`](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`04_AVAILABILITY_AND_MAINTENANCE.svg`](../../03-DATABASE/ERD_BY_MODULE/04_AVAILABILITY_AND_MAINTENANCE.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/04_AVAILABILITY_AND_MAINTENANCE.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Non-elevated admin mutation; 409 Conflicting maintenance transition.
- **Observed System Behavior Example:** Admin opens /admin/maintenance?tab=active, clicks Vehicle Details or affected reservation links directly without losing URL query context.

## 16. Related Automated Tests

- **Unit:** [`dashboard/fleet-maintenance-intelligence.spec.ts`](../../../backend/src/dashboard/fleet-maintenance-intelligence.spec.ts) (8 explicit cases)
- **Unit:** [`vehicles/vehicle-maintenance.spec.ts`](../../../backend/src/vehicles/vehicle-maintenance.spec.ts) (6 explicit cases)
- **E2E:** [`test/maintenance-audit.e2e-spec.ts`](../../../backend/test/maintenance-audit.e2e-spec.ts) (6 explicit cases)
