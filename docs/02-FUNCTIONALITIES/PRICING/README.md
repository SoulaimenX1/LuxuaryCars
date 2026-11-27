# Dynamic Pricing, Delivery Rules & Tamper-Proof Quotes

## 1. Simple Functional Explanation

Computes authoritative server-side rental & delivery quotes (`delivery_quotes`), manages global dynamic pricing toggles, and governs seasonal/demand adjustment rules with simulation and rollback.

## 2. Actors & Permissions

- **Actors & Access Level:** Customer (Quote calculation); Administrator (Toggle dynamic pricing, apply & rollback pricing rules)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Generate persisted short-lived quote (POST /booking/quotes)
- Toggle dynamic_pricing_enabled master switch in platform_settings
- Inspect active pricing rules, simulate demand adjustment impact, apply rule, or rollback rule

## 4. Business Rules

- Browser never dictates daily tariff or discount amounts; every booking revalidates pricing server-side
- Dynamic pricing changes and rollbacks are logged in immutable audit_logs
- Runtime scoped rules store inside platform_settings alongside prepared optional migration 1792705000000-PricingRulesTable.ts

## 5. Frontend Pages

- `/vehicles/[id]/reserve`
- `/admin/pricing`

## 6. Backend Components

- `DeliveryModule`
- `PricingModule`
- `DeliveryController`
- `DeliveryService`
- `AdminPricingController`
- `DynamicPricingService`

## 7. Related API Endpoints (6)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **POST** | `/booking/quotes` | `DeliveryController.quote` | JwtAuthGuard, RolesGuard | CUSTOMER |
| **GET** | `/admin/pricing/status` | `AdminPricingController.getStatus` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/admin/pricing/toggle` | `AdminPricingController.toggle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/admin/pricing/rules` | `AdminPricingController.getApprovedRules` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/admin/pricing/rules/apply` | `AdminPricingController.applyRule` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/admin/pricing/rules/:id/rollback` | `AdminPricingController.rollbackRule` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (5)

[`delivery_quotes`](../../03-DATABASE/DATA_DICTIONARY.md#table-delivery_quotes), [`delivery_pricing_rules`](../../03-DATABASE/DATA_DICTIONARY.md#table-delivery_pricing_rules), [`platform_settings`](../../03-DATABASE/DATA_DICTIONARY.md#table-platform_settings), [`premium_extras`](../../03-DATABASE/DATA_DICTIONARY.md#table-premium_extras), [`premium_promotions`](../../03-DATABASE/DATA_DICTIONARY.md#table-premium_promotions)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg`](../../04-UML/CLASS/04_RESERVATIONS_PRICING_DELIVERY_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/04_RESERVATIONS_PRICING_DELIVERY_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.md))

## 12. Activity Diagram

- **Diagram:** [`03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg`](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/03_ADMIN_ZERO_TRUST_AND_PRICING_ACTIVITY.md))

## 13. State Diagram

- **N/A** — Domain entities persist event/configuration rows without multi-stage enum state transitions.

## 14. Database ERD for This Functionality

- **Module ERD:** [`05_RESERVATIONS_AND_PRICING.svg`](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/05_RESERVATIONS_AND_PRICING.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 403 Non-elevated admin mutation on pricing toggle/rules; 400 Invalid promo code or malformed date range.
- **Observed System Behavior Example:** POST /api/booking/quotes resolves vehicle rate, VAT (vat_rate_percentage), extras, and deposit into a timed delivery_quotes row.

## 16. Related Automated Tests

- **Unit:** [`dashboard/pricing-demand-intelligence.spec.ts`](../../../backend/src/dashboard/pricing-demand-intelligence.spec.ts) (7 explicit cases)
- **Unit:** [`delivery/delivery.queries.spec.ts`](../../../backend/src/delivery/delivery.queries.spec.ts) (11 explicit cases)
- **Unit:** [`pricing/admin-pricing.spec.ts`](../../../backend/src/pricing/admin-pricing.spec.ts) (16 explicit cases)
- **Unit:** [`pricing/dynamic-pricing.service.spec.ts`](../../../backend/src/pricing/dynamic-pricing.service.spec.ts) (20 explicit cases)
- **Unit:** [`pricing/pricing-access-security.spec.ts`](../../../backend/src/pricing/pricing-access-security.spec.ts) (4 explicit cases)
