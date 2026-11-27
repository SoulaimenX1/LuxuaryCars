# Real-Time Availability, Calendars & Overlap Prevention

## 1. Simple Functional Explanation

Computes real-time vehicle availability calendars, verifies date intervals against bookings and maintenance windows, and discovers alternative available vehicles.

## 2. Actors & Permissions

- **Actors & Access Level:** Visitor, Customer, Staff, Administrator
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Search fleet available between ?from=YYYY-MM-DD&to=YYYY-MM-DD (/vehicles/available)
- Retrieve monthly vehicle availability calendar (/vehicles/:vehicleId/availability-calendar)
- Run explicit overlap check (/availability/check) and discover alternatives (/availability/alternatives)

## 4. Business Rules

- Availability checks enforce assigned physical showroom opening hours and turnaround buffers
- Exclusion checks combine active reservations, active/overdue rentals, pending preparation holds, and vehicle_unavailability blocks
- PostgreSQL function find_available_vehicles() & GiST EXCLUDE constraint guarantee zero concurrent double booking

## 5. Frontend Pages

- `/vehicles`
- `/vehicles/[id]`
- `/vehicles/[id]/reserve`
- `/admin/availability`

## 6. Backend Components

- `AvailabilityModule`
- `AvailabilityController`
- `AvailabilityCheckController`
- `AvailabilityService`

## 7. Related API Endpoints (4)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/vehicles/:vehicleId/availability-calendar` | `AvailabilityController.calendar` | Public | — |
| **POST** | `/availability/check` | `AvailabilityCheckController.check` | Public | — |
| **POST** | `/availability/alternatives` | `AvailabilityCheckController.alternatives` | Public | — |
| **GET** | `/vehicles/available` | `VehiclesController.getAvailableVehicles` | Public | — |

## 8. Related PostgreSQL Tables (7)

[`vehicles`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicles), [`reservations`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservations), [`rentals`](../../03-DATABASE/DATA_DICTIONARY.md#table-rentals), [`vehicle_unavailability`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_unavailability), [`vehicle_preparations`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_preparations), [`rental_locations`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_locations), [`location_hours`](../../03-DATABASE/DATA_DICTIONARY.md#table-location_hours)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg`](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.md))

## 12. Activity Diagram

- **Diagram:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`03_VEHICLE_AND_MAINTENANCE_STATE.svg`](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`04_AVAILABILITY_AND_MAINTENANCE.svg`](../../03-DATABASE/ERD_BY_MODULE/04_AVAILABILITY_AND_MAINTENANCE.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/04_AVAILABILITY_AND_MAINTENANCE.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 400 Invalid YYYY-MM-DD calendar date (e.g. 2027-02-30) or return <= pickup; 409 Exclusion constraint / conflict detected.
- **Observed System Behavior Example:** Two concurrent booking transactions targeting the exact same vehicle and overlapping timestamps succeed once and fail with PostgreSQL GiST ex_res_no_double_booking -> 409 Conflict.

## 16. Related Automated Tests

- **Unit:** [`availability/realtime-availability.spec.ts`](../../../backend/src/availability/realtime-availability.spec.ts) (7 explicit cases)
- **E2E:** [`test/availability.e2e-spec.ts`](../../../backend/test/availability.e2e-spec.ts) (34 explicit cases)
