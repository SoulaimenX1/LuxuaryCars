# Luxury Fleet Catalog, Brands, Categories, Models & Media

## 1. Simple Functional Explanation

Provides hierarchical catalog administration and public showcase for vehicle brands (with custom emblems), categories, models, individual physical fleet units, and gallery photography.

## 2. Actors & Permissions

- **Actors & Access Level:** Visitor, Customer (Read); Administrator (Full CRUD with 1800s MFA step-up)
- See [Roles & Permissions Matrix](../../01-SYSTEM/ROLES_AND_PERMISSIONS.md) for complete guard enforcement details.

## 3. Main Operations

- Public showroom listing (/vehicles/catalog) and brand/category/model browsing
- Admin creation and protected deletion (?force=true) of brands, categories, and vehicle models
- Vehicle onboarding by unique normalized uppercase plate and 17-char VIN
- Upload/delete brand logos, primary showcase images, and multi-photo gallery sets

## 4. Business Rules

- Physical units are tracked independently by license_plate and VIN (multiple units can share the same vehicle_model)
- PostgreSQL RESTRICT foreign keys reject deletion of vehicles linked to bookings/reviews with 409 Conflict even when ?force=true is requested
- VIN regex excludes invalid characters I, O, Q

## 5. Frontend Pages

- `/vehicles`
- `/vehicles/[id]`
- `/admin/vehicles`

## 6. Backend Components

- `VehiclesModule`
- `VehiclesController`
- `VehiclesService`
- `Brand`
- `Category`
- `VehicleModel`
- `Vehicle`
- `VehicleImage`

## 7. Related API Endpoints (23)

| Method | Endpoint Path | Controller.Handler | Guards | Roles |
| :---: | :--- | :--- | :--- | :--- |
| **GET** | `/vehicles/brands` | `VehiclesController.getBrands` | Public | — |
| **GET** | `/vehicles/categories` | `VehiclesController.getCategories` | Public | — |
| **GET** | `/vehicles/models` | `VehiclesController.getModels` | Public | — |
| **POST** | `/vehicles/brands` | `VehiclesController.createBrand` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicles/categories` | `VehiclesController.createCategory` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicles/models` | `VehiclesController.createModel` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/brands/:id` | `VehiclesController.deleteBrand` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicles/brands/:id/logo` | `VehiclesController.uploadBrandLogo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/brands/:id/logo` | `VehiclesController.deleteBrandLogo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/categories/:id` | `VehiclesController.deleteCategory` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/models/:id` | `VehiclesController.deleteModel` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/vehicles/catalog` | `VehiclesController.getPublicCatalog` | Public | — |
| **GET** | `/vehicles/media/:vehicleId` | `VehiclesController.publicMedia` | Public | — |
| **POST** | `/vehicles/by-plate/:licensePlate/gallery` | `VehiclesController.galleryPhotoUpload` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **GET** | `/vehicles/available` | `VehiclesController.getAvailableVehicles` | Public | — |
| **GET** | `/vehicles` | `VehiclesController.getVehicles` | JwtAuthGuard, RolesGuard | ADMIN |
| **POST** | `/vehicles` | `VehiclesController.createVehicle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/vehicles/by-plate/:licensePlate` | `VehiclesController.updateVehicle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **POST** | `/vehicles/by-plate/:licensePlate/image` | `VehiclesController.uploadVehicleImage` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/by-plate/:licensePlate/image` | `VehiclesController.deleteVehicleImages` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/media/:mediaId` | `VehiclesController.deleteGalleryMedia` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **PATCH** | `/vehicles/media/:mediaId/primary` | `VehiclesController.setPrimaryPhoto` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |
| **DELETE** | `/vehicles/by-plate/:licensePlate` | `VehiclesController.deleteVehicle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN |

## 8. Related PostgreSQL Tables (5)

[`brands`](../../03-DATABASE/DATA_DICTIONARY.md#table-brands), [`categories`](../../03-DATABASE/DATA_DICTIONARY.md#table-categories), [`vehicle_models`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_models), [`vehicles`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicles), [`vehicle_images`](../../03-DATABASE/DATA_DICTIONARY.md#table-vehicle_images)

## 9. Use Case Diagram

- **Diagram:** [`03_STAFF_AND_ADMIN_USE_CASE.svg`](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.svg) ([Markdown & Mermaid](../../04-UML/USE_CASE/03_STAFF_AND_ADMIN_USE_CASE.md))

## 10. Class Diagram

- **Diagram:** [`03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg`](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg) ([Markdown & Mermaid](../../04-UML/CLASS/03_FLEET_AVAILABILITY_LOCATIONS_CLASS.md))

## 11. Sequence Diagram

- **Diagram:** [`04_AVAILABILITY_CHECK_AND_QUOTE.svg`](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.svg) ([Markdown & Mermaid](../../04-UML/SEQUENCE/04_AVAILABILITY_CHECK_AND_QUOTE.md))

## 12. Activity Diagram

- **Diagram:** [`01_BOOKING_TO_PAYMENT_ACTIVITY.svg`](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.svg) ([Markdown & Mermaid](../../04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md))

## 13. State Diagram

- **Diagram:** [`03_VEHICLE_AND_MAINTENANCE_STATE.svg`](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.svg) ([Markdown & Mermaid](../../04-UML/STATE/03_VEHICLE_AND_MAINTENANCE_STATE.md))

## 14. Database ERD for This Functionality

- **Module ERD:** [`03_VEHICLES_AND_BRANDS.svg`](../../03-DATABASE/ERD_BY_MODULE/03_VEHICLES_AND_BRANDS.svg) ([Markdown & Mermaid](../../03-DATABASE/ERD_BY_MODULE/03_VEHICLES_AND_BRANDS.md))

## 15. Error Cases, Security Restrictions & Real Example

- **Errors & Security:** 409 Duplicate license plate / brand or FK RESTRICT violation; 400 Invalid VIN / oversized multipart upload (>5MB logo or >8MB gallery photo); 403 ADMIN_MFA_STEP_UP_REQUIRED on admin writes.
- **Observed System Behavior Example:** GET /vehicles/catalog returns 53 active showroom units with resolved DB imageUrl links served from /vehicles/*.png.

## 16. Related Automated Tests

- **Unit:** [`vehicles/brand-logos.spec.ts`](../../../backend/src/vehicles/brand-logos.spec.ts) (8 explicit cases)
- **Unit:** [`vehicles/vehicle-media.spec.ts`](../../../backend/src/vehicles/vehicle-media.spec.ts) (3 explicit cases)
