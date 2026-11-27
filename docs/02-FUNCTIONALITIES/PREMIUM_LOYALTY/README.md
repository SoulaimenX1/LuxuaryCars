# Premium Concierge Extras, Promotions, Favorites, Loyalty & Reviews

## 1. Simple Functional Explanation

Provides luxury concierge add-ons (`premium_extras`), promo code redemptions, customer wishlist favorites, loyalty tier telemetry, online pre-check-in submission, and verified post-rental + editorial reviews.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (Favorites, loyalty, reviewable bookings, reviews, pre-check-in); Administrator (Manage extras, premium locations & promotion codes under MFA)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Toggle starred favorite vehicles & query earned loyalty status
- Inspect eligible completed reservations and submit optional customer reviews
- Admin CRUD for extras, premium locations, and promotional discount codes

## 4. Business Rules

- Customer reviews require completed/eligible stay verification and are always optional/skippable in UI (verified via Playwright)
- All GET/POST/DELETE operations under /premium/admin/** enforce explicit @RequireMfa() annotation

## 5. Frontend Pages

- `/account/premium`
- `/vehicles/[id]`
- `/vehicles/[id]/reserve`

## 6. Backend Components

- `PremiumModule`
- `PremiumController`
- `PremiumAdminController`
- `PremiumService`

## 7. Related API Endpoints (20)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/premium/admin/locations` | `PremiumAdminController.locations` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/premium/admin/locations` | `PremiumAdminController.upsertLocation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/premium/admin/locations/:id` | `PremiumAdminController.deleteLocation` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/premium/admin/extras` | `PremiumAdminController.extras` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/premium/admin/extras` | `PremiumAdminController.upsertExtra` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/premium/admin/extras/:id` | `PremiumAdminController.deleteExtra` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/premium/admin/promotions` | `PremiumAdminController.promotions` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/premium/admin/promotions` | `PremiumAdminController.upsertPromo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/premium/admin/promotions/:code` | `PremiumAdminController.deletePromo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/premium/locations` | `PremiumController.locations` | Public | — |
| **GET** | `/premium/options` | `PremiumController.options` | Public | — |
| **POST** | `/premium/quote` | `PremiumController.quote` | Public | — |
| **GET** | `/premium/reviews/:vehicleId` | `PremiumController.reviews` | Public | — |
| **GET** | `/premium/editorial-reviews/:vehicleId` | `PremiumController.editorialReviews` | Public | — |
| **GET** | `/premium/me/favorites` | `PremiumController.favorites` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **POST** | `/premium/me/favorites/:vehicleId` | `PremiumController.favorite` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/premium/me/loyalty` | `PremiumController.loyalty` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/premium/me/reviewable` | `PremiumController.reviewable` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **POST** | `/premium/me/reviews` | `PremiumController.review` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **POST** | `/premium/me/checkin/:number` | `PremiumController.checkin` | JwtAuthGuard, RolesGuard | CUSTOMER |

## 8. Related PostgreSQL Tables (6)

[`premium_extras`](../../03-DATABASE/DATA_DICTIONARY.md#table-premium_extras), [`premium_promotions`](../../03-DATABASE/DATA_DICTIONARY.md#table-premium_promotions), [`reservation_extras`](../../03-DATABASE/DATA_DICTIONARY.md#table-reservation_extras), [`favorite_vehicles`](../../03-DATABASE/DATA_DICTIONARY.md#table-favorite_vehicles), [`vehicle_reviews`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_reviews), [`vehicle_editorial_reviews`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_editorial_reviews)

## 9. Use Case Diagram

- **Diagram:** [`02_VISITOR_AND_CUSTOMER_USE_CASE.svg`](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/02_VISITOR_AND_CUSTOMER_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg`](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/07_NOTIFICATIONS_CRM_SETTINGS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.md))

## 12. Activity Diagram

- **N/A** — Stateless CRUD / event-driven flow covered directly in Sequence Diagram [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg).

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`03_VEHICLES_AND_BRANDS.svg`](../../03-DATABASE/ERD_BY_MODULE/03_VEHICLES_AND_BRANDS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/03_VEHICLES_AND_BRANDS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Strict @RequireMfa() even on GET /premium/admin/*; 403 Non-customer calling /premium/me/*.
- **Observed System Behavior Example:** Customer skips optional post-drive review dialog smoothly without blocking /account navigation.

## 16. Related Automated Tests

- **Unit:** [`premium/premium-delivery.spec.ts`](../../../backend/src/premium/premium-delivery.spec.ts) (2 explicit cases)
- **Unit:** [`premium/premium.locations.spec.ts`](../../../backend/src/premium/premium.locations.spec.ts) (5 explicit cases)
- **Unit:** [`premium/premium.service.spec.ts`](../../../backend/src/premium/premium.service.spec.ts) (20 explicit cases)
