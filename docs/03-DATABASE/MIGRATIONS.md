# Migrations & Schema Provisioning History

TypeORM runs strictly with `synchronize: false` and `migrationsRun: false`. All incremental schema changes live in `backend/src/database/migrations/` (25 TypeScript files) while 27 executed entries are recorded in `typeorm_migrations`.

## Applied Entries in PostgreSQL `typeorm_migrations` (27)

| # | DB Timestamp | Executed Migration Class Name |
| :---: | :--- | :--- |
| 1 | `1790856000000` | `InitialSchema1790856000000` |
| 2 | `1790856000023` | `NotificationManagement1790856000023` |
| 3 | `1790856000022` | `DocumentManagement1790856000022` |
| 4 | `1790856000013` | `ReservationNoShow1790856000013` |
| 5 | `1790856000014` | `AgencyCheckIn1790856000014` |
| 6 | `1790856000015` | `SecureAgencyCheckIn1790856000015` |
| 7 | `1792704000000` | `ReservationFinancialLedger1792704000000` |
| 8 | `1792704600000` | `ProfessionalVehicleReturns1792704600000` |
| 9 | `1790856000001` | `EditionAndNotifications1790856000001` |
| 10 | `1790856000002` | `RentalExtensions1790856000002` |
| 11 | `1790856000003` | `PremiumExperience1790856000003` |
| 12 | `1790856000004` | `ReturnFeePolicy1790856000004` |
| 13 | `1790856000005` | `LocationsAnd3D1790856000005` |
| 14 | `1790856000006` | `NotificationInbox1790856000006` |
| 15 | `1790856000007` | `LegacyVehicleMediaCompatibility1790856000007` |
| 16 | `1790856000008` | `EditorialReviews1790856000008` |
| 17 | `1790856000009` | `ReviewsFromReservations1790856000009` |
| 18 | `1790856000010` | `BookingAvailability1790856000010` |
| 19 | `1790856000011` | `ReviewServiceSection1790856000011` |
| 20 | `1790856000012` | `DeliveryLogistics1790856000012` |
| 21 | `1792705000000` | `PricingRulesTable1792705000000` |
| 22 | `1792705100000` | `AddBrandLogoUrl1792705100000` |
| 23 | `1792705200000` | `AdminZeroTrustMfa1792705200000` |
| 24 | `1792705300000` | `AdminSessionStatesAndEnrollment1792705300000` |
| 25 | `1792705400000` | `ExtendAdminVerificationTtl1792705400000` |
| 26 | `1792705500000` | `DatabaseHardeningAndFkIndexes1792705500000` |
| 27 | `1792705600000` | `CleanUnusedViewsDemoTablesAndDuplicateIndexes1792705600000` |

## Migration Source Files on Disk (`backend/src/database/migrations/`, 25 files)

> **Historical note:** `NotificationManagement1790856000023` and `DocumentManagement1790856000022` exist in the live `typeorm_migrations` history table from earlier baseline provisioning, while active migration sources comprise the 25 files below. Also note `PricingRulesTable1792705000000` defines an optional future `pricing_rules` table while runtime scoped rules currently persist in `platform_settings`.

1. `backend/src/database/migrations/1790856000000-InitialSchema.ts`
2. `backend/src/database/migrations/1790856000001-EditionAndNotifications.ts`
3. `backend/src/database/migrations/1790856000002-RentalExtensions.ts`
4. `backend/src/database/migrations/1790856000003-PremiumExperience.ts`
5. `backend/src/database/migrations/1790856000004-ReturnFeePolicy.ts`
6. `backend/src/database/migrations/1790856000005-LocationsAnd3D.ts`
7. `backend/src/database/migrations/1790856000006-NotificationInbox.ts`
8. `backend/src/database/migrations/1790856000007-LegacyVehicleMediaCompatibility.ts`
9. `backend/src/database/migrations/1790856000008-EditorialReviews.ts`
10. `backend/src/database/migrations/1790856000009-ReviewsFromReservations.ts`
11. `backend/src/database/migrations/1790856000010-BookingAvailability.ts`
12. `backend/src/database/migrations/1790856000011-ReviewServiceSection.ts`
13. `backend/src/database/migrations/1790856000012-DeliveryLogistics.ts`
14. `backend/src/database/migrations/1790856000013-ReservationNoShow.ts`
15. `backend/src/database/migrations/1790856000014-AgencyCheckIn.ts`
16. `backend/src/database/migrations/1790856000015-SecureAgencyCheckIn.ts`
17. `backend/src/database/migrations/1792704000000-ReservationFinancialLedger.ts`
18. `backend/src/database/migrations/1792704600000-ProfessionalVehicleReturns.ts`
19. `backend/src/database/migrations/1792705000000-PricingRulesTable.ts`
20. `backend/src/database/migrations/1792705100000-AddBrandLogoUrl.ts`
21. `backend/src/database/migrations/1792705200000-AdminZeroTrustMfa.ts`
22. `backend/src/database/migrations/1792705300000-AdminSessionStatesAndEnrollment.ts`
23. `backend/src/database/migrations/1792705400000-ExtendAdminVerificationTtl.ts`
24. `backend/src/database/migrations/1792705500000-DatabaseHardeningAndFkIndexes.ts`
25. `backend/src/database/migrations/1792705600000-CleanUnusedViewsDemoTablesAndDuplicateIndexes.ts`

## Legacy Baseline SQL Artifacts (`backend/database/`)

Verified from scratch in `backend/test/maintenance-audit.e2e-spec.ts`: `backend/database/schema.sql` plus **35** historical numbered patches:

`002-editions-and-notifications.sql`, `003-vehicle-videos.sql`, `004-rental-extensions.sql`, `005-premium-experience.sql`, `006-return-policy.sql`, `007-locations-and-models.sql`, `008-private-notifications.sql`, `009-vehicle-inactive-status.sql`, `010-vehicle-value.sql`, `011-reservation-archive.sql`, `012-rental-locations-seed.sql`, `013-remove-tunisia-locations.sql`, `014-editorial-reviews.sql`, `015-reviews-from-reservations.sql`, `016-booking-availability.sql`, `017-hungary-only-locations-and-demo-data.sql`, `018-maintenance-release-audit.sql`, `019-review-service-section.sql`, `020-demo-review-flow.sql`, `021-demo-review-dali.sql`, `022-vehicle-delivery-logistics.sql`, `023-reservation-no-show.sql`, `024-agency-check-in.sql`, `025-secure-agency-check-in.sql`, `026-reservation-financial-ledger.sql`, `027-professional-vehicle-returns.sql`, `028-transactional-email-outbox.sql`, `028b-booking-enums.sql`, `029-booking-workflow-rebuild.sql`, `030-rental-lifecycle-unreturned-closure.sql`, `031-manual-vehicle-maintenance.sql`, `032-admin-zero-trust-mfa.sql`, `033-admin-session-states-and-enrollment.sql`, `034-extend-admin-verification-ttl.sql`, `035-brand-logo-url-and-pricing-rules.sql`
