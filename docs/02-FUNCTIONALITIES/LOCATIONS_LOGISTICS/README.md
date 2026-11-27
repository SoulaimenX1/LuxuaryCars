# Rental Showrooms, Agency Bindings & Fleet Movements

## 1. Simple Functional Explanation

Manages physical showroom agencies (`rental_locations`), binds vehicles to their active agency (`GET /vehicles/:vehicleId/agency`), records physical vehicle location events, and coordinates transfer logistics.

## 2. Actors & Permissions

- **Actors & Access Level:** Visitor & Customer (View assigned agency); Administrator (Assign vehicles to locations, move vehicles, set home showroom)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Resolve single active assigned agency per vehicle (/vehicles/:vehicleId/agency)
- List vehicles per location and bind fleet units to showrooms (/locations/admin/**)
- Record manual vehicle movement ledger entries & reassign home_location_id (/vehicle-movements/admin/**)

## 4. Business Rules

- When a vehicle lacks an explicit physical assignment, availability quotes fall back safely to DEFAULT_RENTAL_AGENCY_CODE (BUD-SHOWROOM)
- Customer reservations cannot override assigned physical showroom with mismatched locations (availability.e2e-spec.ts)

## 5. Frontend Pages

- `/vehicles/[id]`
- `/admin/vehicles`
- `/admin/availability`

## 6. Backend Components

- `LocationsModule`
- `VehicleMovementsModule`
- `LocationsController`
- `LocationsAdminController`
- `LocationsService`
- `VehicleMovementsAdminController`
- `VehicleMovementsService`

## 7. Related API Endpoints (8)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/vehicles/:vehicleId/agency` | `LocationsController.agencyForVehicle` | Public | — |
| **GET** | `/locations/admin/vehicles` | `LocationsAdminController.vehicles` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/locations/admin/:locationId/vehicles` | `LocationsAdminController.assigned` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/locations/admin/:locationId/vehicles` | `LocationsAdminController.assign` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/vehicle-movements/admin/current` | `VehicleMovementsAdminController.current` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/vehicle-movements/admin` | `VehicleMovementsAdminController.list` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicle-movements/admin` | `VehicleMovementsAdminController.create` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/vehicle-movements/admin/vehicles/:id/home` | `VehicleMovementsAdminController.setHome` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (12)

[`rental_locations`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_locations), [`location_hours`](../../03-DATABASE/DATA_DICTIONARY.md#table-location_hours), [`vehicle_rental_locations`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_rental_locations), [`vehicle_location_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_location_events), [`agency_staff_assignments`](../../03-DATABASE/DATA_DICTIONARY.md#table-agency_staff_assignments), [`driver_shifts`](../../03-DATABASE/DATA_DICTIONARY.md#table-driver_shifts), [`service_zones`](../../03-DATABASE/DATA_DICTIONARY.md#table-service_zones), [`transport_missions`](../../03-DATABASE/DATA_DICTIONARY.md#table-transport_missions), [`relocation_requests`](../../03-DATABASE/DATA_DICTIONARY.md#table-relocation_requests), [`customer_handovers`](../../03-DATABASE/DATA_DICTIONARY.md#table-customer_handovers), [`collection_requests`](../../03-DATABASE/DATA_DICTIONARY.md#table-collection_requests), [`operational_delays`](../../03-DATABASE/DATA_DICTIONARY.md#table-operational_delays)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg`](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.md))

## 12. Activity Diagram

- **N/A** — Stateless CRUD / event-driven flow covered directly in Sequence Diagram [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg).

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`10_LOCATIONS_AND_LOGISTICS.svg`](../../03-DATABASE/ERD_BY_MODULE/10_LOCATIONS_AND_LOGISTICS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/10_LOCATIONS_AND_LOGISTICS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 400 Mismatched pickup/dropoff location relative to assigned physical vehicle agency.
- **Observed System Behavior Example:** Admin moves vehicle via POST /vehicle-movements/admin -> inserts vehicle_location_events + updates vehicle home_location_id atomically.

## 16. Related Automated Tests

- **Unit:** [`vehicle-movements/vehicle-location.spec.ts`](../../../backend/src/vehicle-movements/vehicle-location.spec.ts) (5 explicit cases)
- **Unit:** [`zones/zones.queries.spec.ts`](../../../backend/src/zones/zones.queries.spec.ts) (22 explicit cases)
