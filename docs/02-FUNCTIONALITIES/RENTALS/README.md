# Active Rentals, Check-In Verification & Extensions

## 1. Simple Functional Explanation

Manages physical handover of vehicles upon customer arrival using hashed one-time check-in PINs, initial odometer/fuel inspection, photographic check-in evidence, active rental tracking, and admin-approved extensions.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (View own active/past rentals); Staff (Start rental, upload/view check-in photos); Administrator (All staff powers + extend rental durations)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Start rental with hashed PIN verification (/rentals/admin/start)
- Upload and view check-in evidence photos (/rentals/admin/:rentalId/check-in-photos)
- Monitor active and overdue stays (/admin/rentals)
- Extend active rental return date with conflict check (/rentals/admin/:rentalId/extend)

## 4. Business Rules

- PostgreSQL trigger trg_inspection_mileage prevents recording decreasing odometer mileage
- Active & overdue rentals hold vehicle availability continuously even past originally planned return_at
- Check-in credentials in reservation_checkin_credentials are single-use hashed secrets

## 5. Frontend Pages

- `/account/rentals`
- `/admin/rentals`

## 6. Backend Components

- `RentalsModule`
- `RentalsController`
- `RentalsCustomerController`
- `RentalsService`

## 7. Related API Endpoints (7)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/rentals/me` | `RentalsCustomerController.findMine` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/rentals/admin` | `RentalsController.findAll` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/rentals/admin/:rentalId/extend` | `RentalsController.extendRental` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/rentals/admin/start` | `RentalsController.startRental` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/rentals/admin/:rentalId/check-in-photos` | `RentalsController.uploadCheckInPhoto` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **GET** | `/rentals/admin/:rentalId/check-in-photos` | `RentalsController.findCheckInPhotos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **GET** | `/rentals/admin/check-in-photos/:photoId` | `RentalsController.checkInPhoto` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |

## 8. Related PostgreSQL Tables (8)

[`rentals`](../../03-DATABASE/DATA_DICTIONARY.md#table-rentals), [`rental_extensions`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_extensions), [`rental_extension_requests`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_extension_requests), [`rental_extension_request_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_extension_request_events), [`inspections`](../../03-DATABASE/DATA_DICTIONARY.md#table-inspections), [`inspection_photos`](../../03-DATABASE/DATA_DICTIONARY.md#table-inspection_photos), [`inspection_damages`](../../03-DATABASE/DATA_DICTIONARY.md#table-inspection_damages), [`reservation_checkin_credentials`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_checkin_credentials)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg`](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.svg`](../../04-UML/SEQUENCE/07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/07_PICKUP_HANDOVER_AND_RENTAL_MANAGEMENT.md))

## 12. Activity Diagram

- **Diagram:** [`02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`02_RENTAL_DEPOSIT_INVOICE_STATE.svg`](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`07_RENTALS_AND_EXTENSIONS.svg`](../../03-DATABASE/ERD_BY_MODULE/07_RENTALS_AND_EXTENSIONS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/07_RENTALS_AND_EXTENSIONS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 400 Invalid check-in PIN or decreasing mileage; 403 Staff attempting admin-only extend; 409 Overlapping booking prevents extension.
- **Observed System Behavior Example:** Staff submits PIN + start mileage -> rentals row inserted (status=active), reservation moves to active_rental, handover inspection locked by trg_inspections_mileage.

## 16. Related Automated Tests

- **Unit:** [`rentals/rentals.service.spec.ts`](../../../backend/src/rentals/rentals.service.spec.ts) (38 explicit cases)
