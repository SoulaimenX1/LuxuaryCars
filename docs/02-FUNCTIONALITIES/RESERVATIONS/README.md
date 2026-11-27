# Reservations Lifecycle, Admin Review, No-Show & Auto-Archive

## 1. Simple Functional Explanation

Manages end-to-end customer booking creation, admin approval/rejection/editing with price impact preview, calendar unavailability blocks, automatic no-show cancellation, and reservation archiving.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (Create, Read own, Cancel, Generate Check-In PIN); Staff (Read all); Administrator (Full review, edit, archive, delete & block control)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Customer booking creation (POST /reservations), status inspection & self-cancellation
- Admin approval -> awaiting_payment, direct confirmation, rejection (5-500 char reason), editing with preview, and archival/restoration
- Admin CRUD & history audit on vehicle_unavailability intervals
- Background NoShowService (60s) & ReservationAutoArchiveService (30s) reconciliation sweeps

## 4. Business Rules

- Reservation total_amount, VAT, extras, and deposit_amount are recomputed server-side inside transaction
- 13-state reservation_status lifecycle enforced strictly at PostgreSQL enum level
- NoShowService cancels uncollected confirmed bookings after agency deadline + NO_SHOW_GRACE_PERIOD_MINUTES (120m default)
- AutoArchive blocks archiving if deposit is held, rental is active, or return/preparation remains unresolved

## 5. Frontend Pages

- `/vehicles/[id]/reserve`
- `/reservations/new`
- `/reservations/[reservationNumber]`
- `/reservations/[reservationNumber]/confirmation`
- `/account/reservations`
- `/admin/reservations`
- `/admin/history`
- `/admin/availability`

## 6. Backend Components

- `ReservationsModule`
- `ReservationArchiveModule`
- `ReservationsController`
- `ReservationsAdminController`
- `ReservationsService`
- `ReservationsAdminService`
- `NoShowService`
- `ReservationAutoArchiveService`
- `Reservation`

## 7. Related API Endpoints (23)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/reservations/admin/pending` | `ReservationsAdminController.getPendingReservations` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/reservations/admin/all` | `ReservationsAdminController.getAllReservations` | JwtAuthGuard, RolesGuard | ADMIN, STAFF |
| **GET** | `/reservations/admin/unavailability` | `ReservationsAdminController.getUnavailability` | JwtAuthGuard, RolesGuard | ADMIN |
| **GET** | `/reservations/admin/unavailability/history` | `ReservationsAdminController.getUnavailabilityHistory` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/reservations/admin/unavailability` | `ReservationsAdminController.createUnavailability` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/unavailability/:id` | `ReservationsAdminController.updateUnavailability` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/reservations/admin/unavailability/:id` | `ReservationsAdminController.releaseUnavailability` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/reject` | `ReservationsAdminController.rejectReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/approve` | `ReservationsAdminController.approveReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/confirm` | `ReservationsAdminController.confirmReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/cancel-unpaid` | `ReservationsAdminController.cancelUnpaid` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/edit` | `ReservationsAdminController.updateReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/reservations/admin/by-number/:reservationNumber/edit/preview` | `ReservationsAdminController.previewReservationEdit` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/archive` | `ReservationsAdminController.archiveReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/reservations/admin/by-number/:reservationNumber/restore` | `ReservationsAdminController.restoreReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/reservations/admin/archive-preview` | `ReservationsAdminController.previewAutoArchive` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/reservations/admin/archive-reconcile` | `ReservationsAdminController.reconcileAutoArchive` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/reservations/admin/by-number/:reservationNumber` | `ReservationsAdminController.deleteReservation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/reservations` | `ReservationsController.createReservation` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/reservations/me` | `ReservationsController.getMyReservations` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **POST** | `/reservations/me/:reservationNumber/check-in-code` | `ReservationsController.issueMyCheckInCode` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/reservations/by-number/:reservationNumber` | `ReservationsController.getByNumber` | JwtAuthGuard | — |
| **PATCH** | `/reservations/by-number/:reservationNumber/cancel` | `ReservationsController.cancelMyReservation` | JwtAuthGuard, RolesGuard | CUSTOMER |

## 8. Related PostgreSQL Tables (8)

[`reservations`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservations), [`reservation_preferences`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_preferences), [`reservation_service_points`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_service_points), [`reservation_service_point_revisions`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_service_point_revisions), [`reservation_checkin_credentials`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_checkin_credentials), [`reservation_extras`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_extras), [`vehicle_unavailability`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_unavailability), [`vehicle_unavailability_audit`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_unavailability_audit)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg`](../../04-UML/CLASS/04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/04_RESERVATIONS_PRICING_DELIVERY_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`05_RESERVATION_CREATE_APPROVE_REJECT.svg`](../../04-UML/SEQUENCE/05_RESERVATION_CREATE_APPROVE_REJECT.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/05_RESERVATION_CREATE_APPROVE_REJECT.md))

## 12. Activity Diagram

- **Diagram:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`01_RESERVATION_LIFECYCLE_STATE.svg`](../../04-UML/STATE/01_RESERVATION_LIFECYCLE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/01_RESERVATION_LIFECYCLE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`05_RESERVATIONS_AND_PRICING.svg`](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Staff attempting admin-only approve/edit/delete or non-elevated admin mutation; 409 Unavailability / booking date overlap; 400 Invalid rejection length or non-cancellable state.
- **Observed System Behavior Example:** Customer submits booking -> PENDING -> Admin approves -> AWAITING_PAYMENT (24h payment hold deadline) -> Stripe/Agency payment -> CONFIRMED.

## 16. Related Automated Tests

- **Unit:** [`reservations/auto-archive.spec.ts`](../../../backend/src/reservations/auto-archive.spec.ts) (11 explicit cases)
- **Unit:** [`reservations/no-show.service.spec.ts`](../../../backend/src/reservations/no-show.service.spec.ts) (5 explicit cases)
- **Unit:** [`reservations/reservations-admin.service.spec.ts`](../../../backend/src/reservations/reservations-admin.service.spec.ts) (37 explicit cases)
- **Unit:** [`reservations/reservations.service.spec.ts`](../../../backend/src/reservations/reservations.service.spec.ts) (18 explicit cases)
- **E2E:** [`test/stripe-booking-lifecycle.e2e-spec.ts`](../../../backend/test/stripe-booking-lifecycle.e2e-spec.ts) (13 explicit cases)
