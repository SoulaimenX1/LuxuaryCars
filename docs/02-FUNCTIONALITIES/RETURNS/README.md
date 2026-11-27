# Physical Returns, Damage Assessment, Preparation & Closure

## 1. Simple Functional Explanation

Executes structured vehicle return intake, damage logging with photographic evidence, automated surcharge calculation (`rental_fee_policy`), post-return cleaning preparation holds, and rental closure.

## 2. Actors & Permissions

- **Actors & Access Level:** Staff (Record return, upload return & damage photos, update fee policy); Administrator (All staff powers + read damage policy & release preparation / close rental)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Record physical return & condition rating (/returns/admin/:rentalId/return)
- Upload & inspect return photos and return damage photos
- Manage configurable return fee policy (rental_fee_policy)
- Release completed vehicle cleaning/preparation hold & close finalized rental

## 4. Business Rules

- Vehicle remains blocked for new customers until preparation_cleaning_tasks complete and preparation is explicitly released
- Unknown baseline condition fields are preserved safely without fabricating prior pristine state (returns.e2e-spec.ts)
- Final closure transitions rental -> closed and enables AutoArchive settlement check

## 5. Frontend Pages

- `/admin/returns`

## 6. Backend Components

- `ReturnsModule`
- `ReturnsController`
- `ReturnsService`

## 7. Related API Endpoints (11)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/returns/admin/policy` | `ReturnsController.policy` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **GET** | `/returns/admin/:rentalId/damages` | `ReturnsController.damages` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/returns/admin/damages/:damageId/photo` | `ReturnsController.upload` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/returns/admin/damages/:damageId/photo` | `ReturnsController.photo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PUT** | `/returns/admin/policy` | `ReturnsController.setPolicy` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/returns/admin/:rentalId/return` | `ReturnsController.returnRentalForAgency` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **GET** | `/returns/admin/:rentalId/return-photos` | `ReturnsController.returnPhotos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/returns/admin/:rentalId/return-photos` | `ReturnsController.uploadReturnPhoto` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **GET** | `/returns/admin/return-photos/:photoId` | `ReturnsController.returnPhoto` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF |
| **POST** | `/returns/admin/:rentalId/preparation/release` | `ReturnsController.releaseVehicle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/returns/admin/:rentalId/close` | `ReturnsController.closeRental` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (10)

[`vehicle_returns`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_returns), [`return_inspections`](../../03-DATABASE/DATA_DICTIONARY.md#table-return_inspections), [`return_damages`](../../03-DATABASE/DATA_DICTIONARY.md#table-return_damages), [`return_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-return_events), [`return_evidence`](../../03-DATABASE/DATA_DICTIONARY.md#table-return_evidence), [`vehicle_preparations`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_preparations), [`preparation_cleaning_tasks`](../../03-DATABASE/DATA_DICTIONARY.md#table-preparation_cleaning_tasks), [`preparation_events`](../../03-DATABASE/DATA_DICTIONARY.md#table-preparation_events), [`preparation_evidence`](../../03-DATABASE/DATA_DICTIONARY.md#table-preparation_evidence), [`rental_fee_policy`](../../03-DATABASE/DATA_DICTIONARY.md#table-rental_fee_policy)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg`](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/06_RENTALS_RETURNS_MAINTENANCE_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.svg`](../../04-UML/SEQUENCE/08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/08_RETURN_DAMAGE_AND_DEPOSIT_SETTLEMENT.md))

## 12. Activity Diagram

- **Diagram:** [`02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/02_CHECKIN_RETURN_SETTLEMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`02_RENTAL_DEPOSIT_INVOICE_STATE.svg`](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/02_RENTAL_DEPOSIT_INVOICE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`08_RETURNS_AND_PREPARATION.svg`](../../03-DATABASE/ERD_BY_MODULE/08_RETURNS_AND_PREPARATION.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/08_RETURNS_AND_PREPARATION.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Strict @RequireMfa() enforced on returns GET policy/damages and all mutations; 409 Cannot close rental before return & preparation release.
- **Observed System Behavior Example:** Staff logs minor wheel scrape in return_damages + uploads damage JPEG -> Finance settles security_deposit partially_retained -> Admin releases preparation & closes rental.

## 16. Related Automated Tests

- **Unit:** [`returns/returns.service.spec.ts`](../../../backend/src/returns/returns.service.spec.ts) (4 explicit cases)
- **E2E:** [`test/returns.e2e-spec.ts`](../../../backend/test/returns.e2e-spec.ts) (2 explicit cases)
