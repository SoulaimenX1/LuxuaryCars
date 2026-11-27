# Customer CRM, Driver KYC Profile & Account Moderation

## 1. Simple Functional Explanation

Supports customer self-service KYC driver profile management (address & licence dates) and executive Admin CRM dossiers with reservation history inspection and account suspension/reactivation.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (Own /customer-profiles/me & /profile/me); Administrator (CRM roster, dossier read, suspend/reactivate)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Customer creates/updates driving licence number, issuing country, and expiry dates
- Admin browses CRM roster, views overview/licence/reservation tabs, suspends or reactivates accounts

## 4. Business Rules

- strict_licence_verification & min_licence_years / supercarMinAge / hypercarMinAge enforce booking eligibility
- Customer CRM deep links strictly forbid email PII inside URL query parameters (use customerId UUID only)
- Suspending an account immediately causes JwtAuthGuard to reject requests with 401 Account unavailable

## 5. Frontend Pages

- `/account/profile`
- `/admin/customers`

## 6. Backend Components

- `CustomerProfilesModule`
- `AdminCustomersModule`
- `CustomerProfilesController`
- `CustomerProfilesService`
- `AdminCustomersController`
- `AdminCustomersService`

## 7. Related API Endpoints (7)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/admin/customers` | `AdminCustomersController.findAll` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/admin/customers/:id` | `AdminCustomersController.findById` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/admin/customers/:id/suspend` | `AdminCustomersController.suspend` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/admin/customers/:id/reactivate` | `AdminCustomersController.reactivate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/customer-profiles/me` | `CustomerProfilesController.createMyProfile` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **PATCH** | `/customer-profiles/me` | `CustomerProfilesController.updateMyProfile` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/customer-profiles/me` | `CustomerProfilesController.getMyProfile` | JwtAuthGuard, RolesGuard | CUSTOMER |

## 8. Related PostgreSQL Tables (3)

[`users`](../../03-DATABASE/DATA_DICTIONARY.md#table-users), [`customer_profiles`](../../03-DATABASE/DATA_DICTIONARY.md#table-customer_profiles), [`driver_profiles`](../../03-DATABASE/DATA_DICTIONARY.md#table-driver_profiles)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg`](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`01_REGISTRATION_AND_EMAIL_VERIFICATION.svg`](../../04-UML/SEQUENCE/01_REGISTRATION_AND_EMAIL_VERIFICATION.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/01_REGISTRATION_AND_EMAIL_VERIFICATION.md))

## 12. Activity Diagram

- **Diagram:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md))

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`01_AUTH_AND_USERS.svg`](../../03-DATABASE/ERD_BY_MODULE/01_AUTH_AND_USERS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/01_AUTH_AND_USERS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Non-admin calling /admin/customers; 401 Suspended account rejected mid-session.
- **Observed System Behavior Example:** Admin suspends abusive customer via PATCH /admin/customers/:id/suspend -> users.status transitions active -> suspended.

## 16. Related Automated Tests

- **Unit:** [`admin-customers/admin-customers.service.spec.ts`](../../../backend/src/admin-customers/admin-customers.service.spec.ts) (6 explicit cases)
- **Unit:** [`users/users.profile.spec.ts`](../../../backend/src/users/users.profile.spec.ts) (4 explicit cases)
